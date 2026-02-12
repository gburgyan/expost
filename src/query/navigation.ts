import { CollectionStore } from "../collection-store.js";
import {
  LoadedCollection,
  PostmanUrl,
  PostmanDescription,
} from "../types.js";

export function normalizeDescription(desc: string | PostmanDescription | undefined): string | null {
  if (!desc) return null;
  if (typeof desc === "string") return desc;
  return desc.content ?? null;
}

export function normalizeUrl(url: string | PostmanUrl | undefined): string {
  if (!url) return "";
  if (typeof url === "string") return url;
  return url.raw ?? "";
}

export function normalizeUrlObject(url: string | PostmanUrl | undefined): PostmanUrl {
  if (!url) return {};
  if (typeof url === "string") {
    return { raw: url };
  }
  return url;
}

export function listCollections(store: CollectionStore) {
  return store.getAll().map((col) => ({
    collection_id: col.collectionId,
    name: col.raw.info.name,
    description: normalizeDescription(col.raw.info.description),
    file_path: col.filePath,
    top_level_item_count: col.raw.item.length,
    total_request_count: col.requestPaths.length,
    total_folder_count: col.folderPaths.length,
    has_collection_scripts: (col.scriptsBySource.get("collection")?.length ?? 0) > 0,
    variable_count: col.raw.variable?.length ?? 0,
  }));
}

export function getCollectionInfo(col: LoadedCollection) {
  const collScripts = col.scriptsBySource.get("collection") ?? [];
  return {
    collection_id: col.collectionId,
    name: col.raw.info.name,
    description: normalizeDescription(col.raw.info.description),
    schema_version: col.raw.info.schema,
    auth: col.raw.auth ?? null,
    variables: (col.raw.variable ?? []).map((v) => ({
      key: v.key,
      value: v.value ?? "",
      type: v.type ?? "string",
      description: normalizeDescription(v.description),
    })),
    has_prerequest_script: collScripts.some((s) => s.eventType === "prerequest"),
    has_test_script: collScripts.some((s) => s.eventType === "test"),
  };
}

export function listItems(
  col: LoadedCollection,
  folderPath?: string,
  recursive?: boolean
) {
  let childPaths: string[];

  if (!folderPath) {
    // Root level: items that have no parent
    childPaths = [];
    for (const [path, item] of col.itemsByPath) {
      const chain = col.parentChain.get(path);
      if (chain && chain.length === 0) {
        childPaths.push(path);
      }
    }
  } else {
    const folder = col.itemsByPath.get(folderPath);
    if (!folder) {
      throw new Error(
        `Item not found: ${folderPath} in collection ${col.raw.info.name}. Use list_items to browse the collection.`
      );
    }
    if (folder.type !== "folder") {
      throw new Error(
        `${folderPath} is a request, not a folder. Use get_request to view it.`
      );
    }
    childPaths = folder.children ?? [];
  }

  if (recursive) {
    // Expand to all descendants
    const allPaths: string[] = [];
    const expand = (paths: string[]) => {
      for (const p of paths) {
        allPaths.push(p);
        const item = col.itemsByPath.get(p);
        if (item?.type === "folder" && item.children) {
          expand(item.children);
        }
      }
    };
    expand(childPaths);
    childPaths = allPaths;
  }

  return childPaths.map((path) => {
    const item = col.itemsByPath.get(path)!;
    const raw = item.raw;
    const isRequest = item.type === "request";

    return {
      name: item.name,
      item_path: item.itemPath,
      type: item.type,
      method: isRequest ? raw.request?.method ?? null : null,
      url_summary: isRequest ? normalizeUrl(raw.request?.url) : null,
      has_scripts: (raw.event ?? []).some(
        (e) => e.script?.exec && e.script.exec.length > 0 && e.script.exec.join("").trim().length > 0
      ),
      child_count: item.type === "folder" ? (item.children?.length ?? 0) : null,
      description: normalizeDescription(raw.description),
    };
  });
}

export function getRequest(col: LoadedCollection, itemPath: string) {
  const item = col.itemsByPath.get(itemPath);
  if (!item) {
    throw new Error(
      `Item not found: ${itemPath} in collection ${col.raw.info.name}. Use list_items to browse the collection.`
    );
  }
  if (item.type !== "request") {
    throw new Error(
      `${itemPath} is a folder, not a request. Use list_items to browse its contents.`
    );
  }

  const raw = item.raw;
  const req = raw.request!;
  const urlObj = normalizeUrlObject(req.url);
  const scripts = col.scriptsBySource.get(itemPath) ?? [];

  return {
    name: item.name,
    item_path: item.itemPath,
    method: req.method,
    url: {
      raw: urlObj.raw ?? "",
      host: urlObj.host ?? [],
      path: urlObj.path ?? [],
      query: (urlObj.query ?? []).map((q) => ({
        key: q.key,
        value: q.value ?? "",
        disabled: q.disabled ?? false,
      })),
      variable: (urlObj.variable ?? []).map((v) => ({
        key: v.key,
        value: v.value ?? "",
      })),
    },
    headers: (req.header ?? []).map((h) => ({
      key: h.key,
      value: h.value,
      disabled: h.disabled ?? false,
    })),
    body: req.body ?? null,
    auth: req.auth ?? null,
    description: normalizeDescription(req.description ?? raw.description),
    has_prerequest_script: scripts.some((s) => s.eventType === "prerequest"),
    has_test_script: scripts.some((s) => s.eventType === "test"),
    saved_response_count: raw.response?.length ?? 0,
  };
}
