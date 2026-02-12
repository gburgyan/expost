#!/usr/bin/env node

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CollectionStore } from "./collection-store.js";
import { loadCollection } from "./loader.js";
import { createServer } from "./server.js";

async function main() {
  const args = process.argv.slice(2);
  const store = new CollectionStore();

  // Pre-load collections from CLI arguments
  for (const filePath of args) {
    try {
      const col = await loadCollection(filePath);
      store.add(col);
      console.error(`Loaded collection: ${col.raw.info.name} (${col.collectionId})`);
    } catch (e) {
      console.error(`Failed to load ${filePath}: ${(e as Error).message}`);
      process.exit(1);
    }
  }

  const server = createServer(store);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("expost MCP server running on stdio");
}

main().catch((e) => {
  console.error("Fatal error:", e);
  process.exit(1);
});
