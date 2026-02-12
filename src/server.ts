import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { CollectionStore } from "./collection-store.js";
import { loadCollection } from "./loader.js";
import {
  listCollections,
  getCollectionInfo,
  listItems,
  getRequest,
} from "./query/navigation.js";
import { getSavedResponses } from "./query/responses.js";
import { getScripts, searchScripts } from "./query/scripts.js";
import { getEffectiveAuth } from "./query/auth.js";
import { searchRequests } from "./query/search.js";
import {
  findVariableSetters,
  findVariableGetters,
  getVariableChain,
} from "./query/variables.js";

function jsonContent(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

function errorContent(message: string) {
  return {
    content: [{ type: "text" as const, text: message }],
    isError: true,
  };
}

export function createServer(store: CollectionStore): McpServer {
  const server = new McpServer({
    name: "expost",
    version: "1.0.0",
  });

  // ── 1. list_collections ──
  server.tool(
    "list_collections",
    "List all currently loaded Postman collections",
    {},
    async () => jsonContent(listCollections(store))
  );

  // ── 2. load_collection ──
  server.tool(
    "load_collection",
    "Load an additional Postman Collection JSON file at runtime",
    { file_path: z.string().describe("Absolute path to a Postman Collection v2.1 JSON file") },
    async ({ file_path }) => {
      try {
        const col = await loadCollection(file_path);
        store.add(col);
        return jsonContent(listCollections(store).find((c) => c.collection_id === col.collectionId));
      } catch (e) {
        return errorContent((e as Error).message);
      }
    }
  );

  // ── 3. get_collection_info ──
  server.tool(
    "get_collection_info",
    "Get detailed metadata about a loaded collection including variables and auth",
    { collection_id: z.string().describe("ID of the collection") },
    async ({ collection_id }) => {
      try {
        return jsonContent(getCollectionInfo(store.require(collection_id)));
      } catch (e) {
        return errorContent((e as Error).message);
      }
    }
  );

  // ── 4. list_items ──
  server.tool(
    "list_items",
    "List the contents of a folder (or the collection root). Primary navigation tool.",
    {
      collection_id: z.string().describe("ID of the collection"),
      folder_path: z.string().optional().describe("Item path to a folder. Omit for collection root."),
      recursive: z.boolean().optional().describe("If true, list all descendants. Default: false."),
    },
    async ({ collection_id, folder_path, recursive }) => {
      try {
        return jsonContent(
          listItems(store.require(collection_id), folder_path || undefined, recursive)
        );
      } catch (e) {
        return errorContent((e as Error).message);
      }
    }
  );

  // ── 5. get_request ──
  server.tool(
    "get_request",
    "Get the full details of a single request",
    {
      collection_id: z.string().describe("ID of the collection"),
      item_path: z.string().describe("Full item path to the request"),
    },
    async ({ collection_id, item_path }) => {
      try {
        return jsonContent(getRequest(store.require(collection_id), item_path));
      } catch (e) {
        return errorContent((e as Error).message);
      }
    }
  );

  // ── 6. get_saved_responses ──
  server.tool(
    "get_saved_responses",
    "Retrieve saved example responses for a request",
    {
      collection_id: z.string().describe("ID of the collection"),
      item_path: z.string().describe("Full item path to the request"),
    },
    async ({ collection_id, item_path }) => {
      try {
        return jsonContent(getSavedResponses(store.require(collection_id), item_path));
      } catch (e) {
        return errorContent((e as Error).message);
      }
    }
  );

  // ── 7. unload_collection ──
  server.tool(
    "unload_collection",
    "Remove a loaded collection from the server",
    { collection_id: z.string().describe("ID of the collection to unload") },
    async ({ collection_id }) => {
      if (store.remove(collection_id)) {
        return jsonContent({ message: `Collection ${collection_id} unloaded successfully.` });
      }
      return errorContent(`Collection not found: ${collection_id}. Use list_collections to see loaded collections.`);
    }
  );

  // ── 8. get_scripts ──
  server.tool(
    "get_scripts",
    "Return all scripts that execute for a given request, in execution order, with source location",
    {
      collection_id: z.string().describe("ID of the collection"),
      item_path: z.string().describe("Full item path to the request"),
      event_type: z.enum(["prerequest", "test", "both"]).optional().describe("Filter by event type. Default: both"),
    },
    async ({ collection_id, item_path, event_type }) => {
      try {
        return jsonContent(getScripts(store.require(collection_id), item_path, event_type));
      } catch (e) {
        return errorContent((e as Error).message);
      }
    }
  );

  // ── 9. search_scripts ──
  server.tool(
    "search_scripts",
    "Full-text search across all script bodies",
    {
      collection_id: z.string().optional().describe("Limit to this collection. Omit to search all."),
      pattern: z.string().describe("Substring or regex pattern to search for"),
      is_regex: z.boolean().optional().describe("If true, treat pattern as regex. Default: false"),
      event_type: z.enum(["prerequest", "test", "both"]).optional().describe("Filter by event type. Default: both"),
    },
    async ({ collection_id, pattern, is_regex, event_type }) => {
      try {
        const collections = collection_id
          ? [store.require(collection_id)]
          : store.getAll();
        return jsonContent(searchScripts(collections, pattern, is_regex, event_type));
      } catch (e) {
        return errorContent((e as Error).message);
      }
    }
  );

  // ── 10. get_effective_auth ──
  server.tool(
    "get_effective_auth",
    "Resolve the effective auth for a request by walking up the folder hierarchy",
    {
      collection_id: z.string().describe("ID of the collection"),
      item_path: z.string().describe("Full item path to the request"),
    },
    async ({ collection_id, item_path }) => {
      try {
        return jsonContent(getEffectiveAuth(store.require(collection_id), item_path));
      } catch (e) {
        return errorContent((e as Error).message);
      }
    }
  );

  // ── 11. search_requests ──
  server.tool(
    "search_requests",
    "Search for requests by method, URL pattern, name pattern, or folder",
    {
      collection_id: z.string().optional().describe("Limit search to this collection. Omit to search all."),
      method: z.string().optional().describe("Filter by HTTP method (GET, POST, etc.)"),
      url_pattern: z.string().optional().describe("Substring or glob match against the raw URL"),
      name_pattern: z.string().optional().describe("Substring or glob match against the request name"),
      folder_path: z.string().optional().describe("Limit search to descendants of this folder"),
    },
    async ({ collection_id, method, url_pattern, name_pattern, folder_path }) => {
      try {
        if (!method && !url_pattern && !name_pattern) {
          return errorContent("At least one of method, url_pattern, or name_pattern must be provided.");
        }
        const collections = collection_id
          ? [store.require(collection_id)]
          : store.getAll();
        return jsonContent(
          searchRequests(collections, { method, url_pattern, name_pattern, folder_path })
        );
      } catch (e) {
        return errorContent((e as Error).message);
      }
    }
  );

  // ── 12. find_variable_setters ──
  server.tool(
    "find_variable_setters",
    "Find which scripts set a given variable",
    {
      collection_id: z.string().optional().describe("Limit search to this collection. Omit to search all."),
      variable_name: z.string().describe("The variable name to search for"),
      scope: z.enum(["collection", "environment", "global", "local", "any"]).optional()
        .describe("Filter by scope. Default: any"),
    },
    async ({ collection_id, variable_name, scope }) => {
      try {
        const collections = collection_id
          ? [store.require(collection_id)]
          : store.getAll();
        return jsonContent(findVariableSetters(collections, variable_name, scope));
      } catch (e) {
        return errorContent((e as Error).message);
      }
    }
  );

  // ── 13. find_variable_getters ──
  server.tool(
    "find_variable_getters",
    "Find where a variable is read in scripts and request definitions",
    {
      collection_id: z.string().optional().describe("Limit search to this collection. Omit to search all."),
      variable_name: z.string().describe("The variable name to search for"),
    },
    async ({ collection_id, variable_name }) => {
      try {
        const collections = collection_id
          ? [store.require(collection_id)]
          : store.getAll();
        return jsonContent(findVariableGetters(collections, variable_name));
      } catch (e) {
        return errorContent((e as Error).message);
      }
    }
  );

  // ── 14. get_variable_chain ──
  server.tool(
    "get_variable_chain",
    "Show the full lifecycle of a variable: where it is set, where it is used, and its initial value",
    {
      collection_id: z.string().optional().describe("Limit to this collection. Omit to search all."),
      variable_name: z.string().describe("The variable name to trace"),
    },
    async ({ collection_id, variable_name }) => {
      try {
        const collections = collection_id
          ? [store.require(collection_id)]
          : store.getAll();
        return jsonContent(getVariableChain(collections, variable_name));
      } catch (e) {
        return errorContent((e as Error).message);
      }
    }
  );

  return server;
}
