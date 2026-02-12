import { LoadedCollection, IndexedScript } from "../types.js";

export function getScripts(
  col: LoadedCollection,
  itemPath: string,
  eventType?: "prerequest" | "test" | "both"
) {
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

  const filter = eventType ?? "both";
  const ancestors = col.parentChain.get(itemPath) ?? [];

  // Build ordered chain: collection → ancestors → request
  const sources: Array<{ label: string; path: string | null }> = [
    { label: "collection", path: null },
  ];
  for (const ancestorPath of ancestors) {
    const ancestor = col.itemsByPath.get(ancestorPath)!;
    sources.push({ label: `folder: ${ancestor.name}`, path: ancestorPath });
  }
  sources.push({ label: `request: ${item.name}`, path: itemPath });

  const prerequestScripts: Array<{ source: string; source_path: string | null; script_body: string }> = [];
  const testScripts: Array<{ source: string; source_path: string | null; script_body: string }> = [];

  for (const src of sources) {
    const key = src.path ?? "collection";
    const scripts = col.scriptsBySource.get(key) ?? [];

    for (const script of scripts) {
      const entry = {
        source: src.label,
        source_path: src.path,
        script_body: script.body,
      };

      if (script.eventType === "prerequest" && (filter === "both" || filter === "prerequest")) {
        prerequestScripts.push(entry);
      }
      if (script.eventType === "test" && (filter === "both" || filter === "test")) {
        testScripts.push(entry);
      }
    }
  }

  const result: Record<string, unknown> = { item_path: itemPath };
  if (filter === "both" || filter === "prerequest") {
    result.prerequest_scripts = prerequestScripts;
  }
  if (filter === "both" || filter === "test") {
    result.test_scripts = testScripts;
  }
  return result;
}

const MAX_SEARCH_MATCHES = 200;

export function searchScripts(
  collections: LoadedCollection[],
  pattern: string,
  isRegex?: boolean,
  eventType?: "prerequest" | "test" | "both"
) {
  const filter = eventType ?? "both";
  let matcher: (line: string) => boolean;

  if (isRegex) {
    const re = new RegExp(pattern);
    matcher = (line) => re.test(line);
  } else {
    const lower = pattern.toLowerCase();
    matcher = (line) => line.toLowerCase().includes(lower);
  }

  const matches: Array<{
    collection_id: string;
    collection_name: string;
    source: string;
    source_path: string | null;
    event_type: string;
    line_number: number;
    line_content: string;
  }> = [];

  let truncated = false;

  for (const col of collections) {
    for (const script of col.scripts) {
      if (filter !== "both" && script.eventType !== filter) continue;

      for (let i = 0; i < script.lines.length; i++) {
        if (matcher(script.lines[i])) {
          if (matches.length >= MAX_SEARCH_MATCHES) {
            truncated = true;
            break;
          }
          matches.push({
            collection_id: col.collectionId,
            collection_name: col.raw.info.name,
            source: script.source,
            source_path: script.sourcePath,
            event_type: script.eventType,
            line_number: i + 1,
            line_content: script.lines[i].trim(),
          });
        }
      }
      if (truncated) break;
    }
    if (truncated) break;
  }

  return { matches, truncated };
}
