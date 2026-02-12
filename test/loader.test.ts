import { describe, it, expect } from "vitest";
import { loadCollection } from "../src/loader.js";
import { join } from "node:path";

const FIXTURES = join(import.meta.dirname, "fixtures");

describe("loadCollection", () => {
  it("loads a simple collection", async () => {
    const col = await loadCollection(join(FIXTURES, "simple-collection.json"));
    expect(col.collectionId).toBe("simple-test-id");
    expect(col.raw.info.name).toBe("Simple Test Collection");
    expect(col.filePath).toContain("simple-collection.json");
  });

  it("uses _postman_id as collection ID", async () => {
    const col = await loadCollection(join(FIXTURES, "simple-collection.json"));
    expect(col.collectionId).toBe("simple-test-id");
  });

  it("indexes requests and folders", async () => {
    const col = await loadCollection(join(FIXTURES, "simple-collection.json"));
    expect(col.folderPaths).toContain("Users");
    expect(col.requestPaths).toContain("Users/Get User");
    expect(col.requestPaths).toContain("Users/Create User");
    expect(col.requestPaths).toContain("Health Check");
  });

  it("loads a nested collection", async () => {
    const col = await loadCollection(join(FIXTURES, "nested-collection.json"));
    expect(col.collectionId).toBe("nested-test-id");
    expect(col.folderPaths.length).toBeGreaterThan(0);
    expect(col.requestPaths.length).toBeGreaterThan(0);
  });

  it("throws on invalid JSON", async () => {
    await expect(loadCollection("/nonexistent/file.json")).rejects.toThrow();
  });

  it("handles description as object", async () => {
    const col = await loadCollection(join(FIXTURES, "nested-collection.json"));
    expect(col.raw.info.description).toEqual({
      content: "A deeply nested collection for testing inheritance",
      type: "text/markdown",
    });
  });
});
