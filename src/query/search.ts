import { LoadedCollection } from "../types.js";
import { normalizeUrl, normalizeDescription } from "./navigation.js";
import { globMatch } from "../util/glob-match.js";

export interface SearchFilters {
  method?: string;
  url_pattern?: string;
  name_pattern?: string;
  folder_path?: string;
}

export function searchRequests(collections: LoadedCollection[], filters: SearchFilters) {
  const results: Array<{
    collection_id: string;
    collection_name: string;
    name: string;
    item_path: string;
    type: "request";
    method: string | null;
    url_summary: string | null;
    has_scripts: boolean;
    child_count: null;
    description: string | null;
  }> = [];

  for (const col of collections) {
    for (const reqPath of col.requestPaths) {
      const item = col.itemsByPath.get(reqPath)!;
      const raw = item.raw;
      const req = raw.request!;

      // Folder filter
      if (filters.folder_path && !reqPath.startsWith(filters.folder_path + "/")) {
        continue;
      }

      // Method filter
      if (filters.method && req.method.toUpperCase() !== filters.method.toUpperCase()) {
        continue;
      }

      // URL pattern filter
      const rawUrl = normalizeUrl(req.url);
      if (filters.url_pattern && !globMatch(filters.url_pattern, rawUrl)) {
        continue;
      }

      // Name pattern filter
      if (filters.name_pattern && !globMatch(filters.name_pattern, item.name)) {
        continue;
      }

      results.push({
        collection_id: col.collectionId,
        collection_name: col.raw.info.name,
        name: item.name,
        item_path: item.itemPath,
        type: "request",
        method: req.method ?? null,
        url_summary: rawUrl || null,
        has_scripts: (raw.event ?? []).some(
          (e) => e.script?.exec && e.script.exec.length > 0 && e.script.exec.join("").trim().length > 0
        ),
        child_count: null,
        description: normalizeDescription(raw.description),
      });
    }
  }

  return results;
}
