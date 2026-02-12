import { LoadedCollection } from "../types.js";

export function getSavedResponses(col: LoadedCollection, itemPath: string) {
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

  return (item.raw.response ?? []).map((resp) => ({
    name: resp.name ?? "Unnamed Response",
    status: resp.status ?? "",
    code: resp.code ?? 0,
    headers: (resp.header ?? []).map((h) => ({
      key: h.key,
      value: h.value,
    })),
    body: resp.body ?? null,
  }));
}
