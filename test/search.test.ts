import { describe, it, expect, beforeAll } from "vitest";
import { loadCollection } from "../src/loader.js";
import { CollectionStore } from "../src/collection-store.js";
import { searchRequests } from "../src/query/search.js";
import { join } from "node:path";

const FIXTURES = join(import.meta.dirname, "fixtures");

describe("searchRequests", () => {
  let store: CollectionStore;

  beforeAll(async () => {
    store = new CollectionStore();
    store.add(await loadCollection(join(FIXTURES, "simple-collection.json")));
    store.add(await loadCollection(join(FIXTURES, "nested-collection.json")));
  });

  it("filters by method", () => {
    const results = searchRequests(store.getAll(), { method: "POST" });
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((r) => r.method === "POST")).toBe(true);
  });

  it("filters by URL substring", () => {
    const results = searchRequests(store.getAll(), { url_pattern: "health" });
    expect(results.length).toBe(2); // one in each collection
    expect(results.every((r) => r.url_summary?.includes("health"))).toBe(true);
  });

  it("filters by name pattern", () => {
    const results = searchRequests(store.getAll(), { name_pattern: "Login" });
    expect(results.length).toBe(2); // two Login endpoints in nested
  });

  it("filters by folder_path", () => {
    const nested = [store.require("nested-test-id")];
    const results = searchRequests(nested, { method: "GET", folder_path: "API/V1" });
    expect(results.length).toBe(1);
    expect(results[0].item_path).toBe("API/V1/Get Items");
  });

  it("supports glob patterns", () => {
    const results = searchRequests(store.getAll(), { url_pattern: "*/v1/*" });
    expect(results.length).toBeGreaterThan(0);
  });

  it("combines filters", () => {
    const results = searchRequests(store.getAll(), {
      method: "POST",
      name_pattern: "Create*",
    });
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((r) => r.method === "POST")).toBe(true);
  });
});
