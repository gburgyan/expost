import { LoadedCollection } from "../types.js";

export function getEffectiveAuth(col: LoadedCollection, itemPath: string) {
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

  // Check request-level auth
  const reqAuth = item.raw.request?.auth;
  if (reqAuth) {
    if (reqAuth.type === "noauth") {
      return {
        item_path: itemPath,
        auth: null,
        auth_source: "request (noauth)",
        auth_source_path: itemPath,
      };
    }
    return {
      item_path: itemPath,
      auth: reqAuth,
      auth_source: "request",
      auth_source_path: itemPath,
    };
  }

  // Walk up ancestors (innermost folder first, then outward)
  const ancestors = col.parentChain.get(itemPath) ?? [];
  for (let i = ancestors.length - 1; i >= 0; i--) {
    const ancestorPath = ancestors[i];
    const ancestor = col.itemsByPath.get(ancestorPath)!;
    const folderAuth = ancestor.raw.auth;
    if (folderAuth) {
      if (folderAuth.type === "noauth") {
        return {
          item_path: itemPath,
          auth: null,
          auth_source: `folder: ${ancestor.name} (noauth)`,
          auth_source_path: ancestorPath,
        };
      }
      return {
        item_path: itemPath,
        auth: folderAuth,
        auth_source: `folder: ${ancestor.name}`,
        auth_source_path: ancestorPath,
      };
    }
  }

  // Check collection-level auth
  if (col.raw.auth) {
    if (col.raw.auth.type === "noauth") {
      return {
        item_path: itemPath,
        auth: null,
        auth_source: "collection (noauth)",
        auth_source_path: null,
      };
    }
    return {
      item_path: itemPath,
      auth: col.raw.auth,
      auth_source: "collection",
      auth_source_path: null,
    };
  }

  return {
    item_path: itemPath,
    auth: null,
    auth_source: "none",
    auth_source_path: null,
  };
}
