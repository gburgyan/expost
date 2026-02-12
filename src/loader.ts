import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { PostmanCollection, LoadedCollection } from "./types.js";
import { indexCollection } from "./indexer.js";

const VALID_SCHEMAS = [
  "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
  "https://schema.getpostman.com/json/collection/v2.0.0/collection.json",
];

export async function loadCollection(filePath: string): Promise<LoadedCollection> {
  const content = await readFile(filePath, "utf-8");
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (e) {
    throw new Error(`Failed to parse JSON from ${filePath}: ${(e as Error).message}`);
  }

  const raw = parsed as PostmanCollection;

  // Validate basic structure
  if (!raw.info || !raw.info.name) {
    throw new Error(`Invalid Postman collection: missing info.name in ${filePath}`);
  }
  if (!raw.info.schema) {
    throw new Error(`Invalid Postman collection: missing info.schema in ${filePath}`);
  }
  if (!VALID_SCHEMAS.includes(raw.info.schema)) {
    console.error(
      `Warning: Unrecognized schema "${raw.info.schema}" in ${filePath}. Attempting to parse anyway.`
    );
  }
  if (!Array.isArray(raw.item)) {
    throw new Error(`Invalid Postman collection: missing item array in ${filePath}`);
  }

  // Derive collection_id
  const collectionId =
    raw.info._postman_id ?? basename(filePath, ".json").replace(/\.postman_collection$/, "");

  const index = indexCollection(raw);

  return {
    collectionId,
    filePath,
    raw,
    ...index,
  };
}
