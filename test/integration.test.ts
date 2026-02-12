import { describe, it, expect, beforeAll } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CollectionStore } from "../src/collection-store.js";
import { loadCollection } from "../src/loader.js";
import { createServer } from "../src/server.js";
import { join } from "node:path";

const FIXTURES = join(import.meta.dirname, "fixtures");

describe("integration", () => {
  let client: Client;

  beforeAll(async () => {
    const store = new CollectionStore();
    store.add(await loadCollection(join(FIXTURES, "simple-collection.json")));
    store.add(await loadCollection(join(FIXTURES, "nested-collection.json")));

    const server = createServer(store);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    await server.connect(serverTransport);
    client = new Client({ name: "test-client", version: "1.0.0" });
    await client.connect(clientTransport);
  });

  async function callTool(name: string, args: Record<string, unknown> = {}) {
    const result = await client.callTool({ name, arguments: args });
    const text = (result.content as Array<{ type: string; text: string }>)[0].text;
    return JSON.parse(text);
  }

  it("list_collections returns both collections", async () => {
    const data = await callTool("list_collections");
    expect(data).toHaveLength(2);
    expect(data.map((c: any) => c.collection_id)).toContain("simple-test-id");
    expect(data.map((c: any) => c.collection_id)).toContain("nested-test-id");
  });

  it("get_collection_info returns metadata", async () => {
    const data = await callTool("get_collection_info", { collection_id: "simple-test-id" });
    expect(data.name).toBe("Simple Test Collection");
    expect(data.variables).toHaveLength(2);
  });

  it("list_items navigates folder hierarchy", async () => {
    // Root level
    const root = await callTool("list_items", { collection_id: "nested-test-id" });
    expect(root.some((i: any) => i.name === "API" && i.type === "folder")).toBe(true);

    // Drill into API/V1
    const v1 = await callTool("list_items", {
      collection_id: "nested-test-id",
      folder_path: "API/V1",
    });
    expect(v1).toHaveLength(2);
    expect(v1[0].name).toBe("Get Items");
    expect(v1[0].method).toBe("GET");
  });

  it("list_items recursive returns all descendants", async () => {
    const all = await callTool("list_items", {
      collection_id: "nested-test-id",
      recursive: true,
    });
    expect(all.length).toBeGreaterThan(5);
  });

  it("get_request returns full request details", async () => {
    const req = await callTool("get_request", {
      collection_id: "nested-test-id",
      item_path: "API/V1/Get Items",
    });
    expect(req.method).toBe("GET");
    expect(req.url.raw).toContain("items");
    expect(req.url.query).toHaveLength(2);
    expect(req.has_prerequest_script).toBe(true);
    expect(req.has_test_script).toBe(true);
  });

  it("get_saved_responses returns example responses", async () => {
    const responses = await callTool("get_saved_responses", {
      collection_id: "nested-test-id",
      item_path: "API/V1/Get Items",
    });
    expect(responses).toHaveLength(2);
    expect(responses[0].code).toBe(200);
  });

  it("get_scripts returns inheritance chain", async () => {
    const scripts = await callTool("get_scripts", {
      collection_id: "nested-test-id",
      item_path: "API/V1/Get Items",
    });
    expect(scripts.prerequest_scripts.length).toBe(3);
    expect(scripts.prerequest_scripts[0].source).toBe("collection");
    expect(scripts.test_scripts.length).toBe(3);
  });

  it("search_scripts finds patterns", async () => {
    const result = await callTool("search_scripts", {
      pattern: "collectionVariables.set",
    });
    expect(result.matches.length).toBeGreaterThan(0);
  });

  it("get_effective_auth resolves inheritance", async () => {
    const auth = await callTool("get_effective_auth", {
      collection_id: "nested-test-id",
      item_path: "API/V1/Get Items",
    });
    expect(auth.auth.type).toBe("bearer");
    expect(auth.auth_source).toBe("folder: API");
  });

  it("search_requests finds by method", async () => {
    const results = await callTool("search_requests", { method: "POST" });
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((r: any) => r.method === "POST")).toBe(true);
  });

  it("find_variable_setters finds setters", async () => {
    const result = await callTool("find_variable_setters", {
      variable_name: "bearerToken",
    });
    expect(result.setters.length).toBeGreaterThan(0);
  });

  it("find_variable_getters finds template usages", async () => {
    const result = await callTool("find_variable_getters", {
      variable_name: "baseUrl",
    });
    expect(result.usages.length).toBeGreaterThan(0);
  });

  it("get_variable_chain shows full lifecycle", async () => {
    const result = await callTool("get_variable_chain", {
      variable_name: "baseUrl",
    });
    expect(result.initial_value).toBe("https://api.example.com");
    expect(result.getters.length).toBeGreaterThan(0);
  });

  it("load_collection and unload_collection work", async () => {
    // Load the simple collection under a new path (duplicate ID will fail, so we test unload first)
    const before = await callTool("list_collections");
    expect(before).toHaveLength(2);

    // Unload one
    const unloadResult = await client.callTool({
      name: "unload_collection",
      arguments: { collection_id: "simple-test-id" },
    });
    const unloadText = (unloadResult.content as Array<{ type: string; text: string }>)[0].text;
    expect(unloadText).toContain("unloaded");

    const after = await callTool("list_collections");
    expect(after).toHaveLength(1);

    // Reload
    const loadResult = await callTool("load_collection", {
      file_path: join(FIXTURES, "simple-collection.json"),
    });
    expect(loadResult.collection_id).toBe("simple-test-id");

    const final = await callTool("list_collections");
    expect(final).toHaveLength(2);
  });

  it("returns errors for invalid collection_id", async () => {
    const result = await client.callTool({
      name: "get_collection_info",
      arguments: { collection_id: "nonexistent" },
    });
    expect(result.isError).toBe(true);
    const text = (result.content as Array<{ type: string; text: string }>)[0].text;
    expect(text).toContain("Collection not found");
  });

  it("returns errors for invalid item_path", async () => {
    const result = await client.callTool({
      name: "get_request",
      arguments: { collection_id: "nested-test-id", item_path: "Nonexistent" },
    });
    expect(result.isError).toBe(true);
    const text = (result.content as Array<{ type: string; text: string }>)[0].text;
    expect(text).toContain("Item not found");
  });
});
