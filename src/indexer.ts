import {
  PostmanCollection,
  PostmanItem,
  PostmanEvent,
  IndexedItem,
  IndexedScript,
  LoadedCollection,
} from "./types.js";

export interface IndexResult {
  itemsByPath: Map<string, IndexedItem>;
  requestPaths: string[];
  folderPaths: string[];
  parentChain: Map<string, string[]>;
  scripts: IndexedScript[];
  scriptsBySource: Map<string, IndexedScript[]>;
}

export function indexCollection(raw: PostmanCollection): IndexResult {
  const itemsByPath = new Map<string, IndexedItem>();
  const requestPaths: string[] = [];
  const folderPaths: string[] = [];
  const parentChain = new Map<string, string[]>();
  const scripts: IndexedScript[] = [];
  const scriptsBySource = new Map<string, IndexedScript[]>();

  // Extract collection-level scripts
  const collectionScripts = extractScripts(
    raw.event,
    "collection",
    null
  );
  for (const s of collectionScripts) {
    scripts.push(s);
    const key = "collection";
    if (!scriptsBySource.has(key)) scriptsBySource.set(key, []);
    scriptsBySource.get(key)!.push(s);
  }

  // Walk the item tree
  walkItems(raw.item ?? [], "", [], {
    itemsByPath,
    requestPaths,
    folderPaths,
    parentChain,
    scripts,
    scriptsBySource,
  });

  return { itemsByPath, requestPaths, folderPaths, parentChain, scripts, scriptsBySource };
}

function walkItems(
  items: PostmanItem[],
  parentPath: string,
  ancestors: string[],
  ctx: IndexResult
): void {
  // First pass: count names at this level for duplicate detection
  const nameCounts = new Map<string, number>();
  for (const item of items) {
    nameCounts.set(item.name, (nameCounts.get(item.name) ?? 0) + 1);
  }

  // Second pass: track occurrence index for duplicates
  const nameOccurrence = new Map<string, number>();

  for (const item of items) {
    const occurrence = (nameOccurrence.get(item.name) ?? 0) + 1;
    nameOccurrence.set(item.name, occurrence);

    // Build the display name with duplicate suffix
    let displayName = item.name;
    if (nameCounts.get(item.name)! > 1 && occurrence > 1) {
      displayName = `${item.name} [${occurrence}]`;
    }

    const itemPath = parentPath ? `${parentPath}/${displayName}` : displayName;

    // Determine type: has item[] -> folder (even if also has request)
    const isFolder = Array.isArray(item.item);
    const type: "folder" | "request" = isFolder ? "folder" : "request";

    const indexed: IndexedItem = {
      name: displayName,
      itemPath,
      type,
      raw: item,
    };

    if (isFolder) {
      indexed.children = [];
    }

    ctx.itemsByPath.set(itemPath, indexed);
    ctx.parentChain.set(itemPath, [...ancestors]);

    if (type === "folder") {
      ctx.folderPaths.push(itemPath);
    } else {
      ctx.requestPaths.push(itemPath);
    }

    // Register as child of parent
    if (parentPath) {
      const parent = ctx.itemsByPath.get(parentPath);
      if (parent?.children) {
        parent.children.push(itemPath);
      }
    }

    // Extract scripts
    const sourceLabel = type === "folder" ? `folder: ${displayName}` : `request: ${displayName}`;
    const itemScripts = extractScripts(item.event, sourceLabel, itemPath);
    for (const s of itemScripts) {
      ctx.scripts.push(s);
      if (!ctx.scriptsBySource.has(itemPath)) ctx.scriptsBySource.set(itemPath, []);
      ctx.scriptsBySource.get(itemPath)!.push(s);
    }

    // Recurse into children
    if (isFolder && item.item) {
      walkItems(item.item, itemPath, [...ancestors, itemPath], ctx);
    }
  }
}

function extractScripts(
  events: PostmanEvent[] | undefined,
  source: string,
  sourcePath: string | null
): IndexedScript[] {
  if (!events) return [];

  const result: IndexedScript[] = [];
  for (const event of events) {
    const eventType = event.listen as "prerequest" | "test";
    if (eventType !== "prerequest" && eventType !== "test") continue;

    if (event.script?.exec && event.script.exec.length > 0) {
      // Filter out empty script arrays (all empty strings)
      const body = event.script.exec.join("\n");
      if (body.trim().length === 0) continue;

      result.push({
        source,
        sourcePath,
        eventType,
        body,
        lines: event.script.exec,
      });
    } else if (event.script?.src) {
      // External script reference
      result.push({
        source,
        sourcePath,
        eventType,
        body: `// External script reference: ${event.script.src}`,
        lines: [`// External script reference: ${event.script.src}`],
      });
    }
  }
  return result;
}
