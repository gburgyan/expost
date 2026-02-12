import { describe, it, expect, beforeAll } from "vitest";
import { loadCollection } from "../src/loader.js";
import { CollectionStore } from "../src/collection-store.js";
import { getScripts, searchScripts } from "../src/query/scripts.js";
import { join } from "node:path";

const FIXTURES = join(import.meta.dirname, "fixtures");

describe("scripts", () => {
  let store: CollectionStore;

  beforeAll(async () => {
    store = new CollectionStore();
    store.add(await loadCollection(join(FIXTURES, "nested-collection.json")));
  });

  describe("getScripts", () => {
    it("returns full inheritance chain for a deeply nested request", () => {
      const col = store.require("nested-test-id");
      const result = getScripts(col, "API/V1/Get Items");

      // prerequest: collection + API folder + request = 3
      expect(result.prerequest_scripts).toHaveLength(3);
      // Verify order: collection first
      expect((result.prerequest_scripts as any[])[0].source).toBe("collection");
      expect((result.prerequest_scripts as any[])[1].source).toBe("folder: API");
      expect((result.prerequest_scripts as any[])[2].source).toBe("request: Get Items");

      // test: collection + V1 folder + request = 3
      expect(result.test_scripts).toHaveLength(3);
      expect((result.test_scripts as any[])[0].source).toBe("collection");
      expect((result.test_scripts as any[])[1].source).toBe("folder: V1");
      expect((result.test_scripts as any[])[2].source).toBe("request: Get Items");
    });

    it("filters by event type", () => {
      const col = store.require("nested-test-id");
      const result = getScripts(col, "API/V1/Get Items", "prerequest");
      expect(result.prerequest_scripts).toBeDefined();
      expect(result.test_scripts).toBeUndefined();
    });

    it("omits levels without scripts", () => {
      const col = store.require("nested-test-id");
      const result = getScripts(col, "API/V2/Get Items");
      // This request has no scripts of its own, and V2 has no scripts
      // prerequest: collection only (API has prerequest)
      expect((result.prerequest_scripts as any[]).length).toBe(2); // collection + API
      // test: collection only
      expect((result.test_scripts as any[]).length).toBe(1); // collection
    });

    it("throws on non-existent path", () => {
      const col = store.require("nested-test-id");
      expect(() => getScripts(col, "Nonexistent")).toThrow("Item not found");
    });
  });

  describe("searchScripts", () => {
    it("searches by substring", () => {
      const collections = store.getAll();
      const result = searchScripts(collections, "collectionVariables.set");
      expect(result.matches.length).toBeGreaterThan(0);
      expect(result.matches.every((m) => m.line_content.includes("collectionVariables.set"))).toBe(true);
    });

    it("searches by regex", () => {
      const collections = store.getAll();
      const result = searchScripts(collections, "pm\\.\\w+\\.set\\(", true);
      expect(result.matches.length).toBeGreaterThan(0);
    });

    it("filters by event type", () => {
      const collections = store.getAll();
      const result = searchScripts(collections, "pm.", false, "test");
      expect(result.matches.every((m) => m.event_type === "test")).toBe(true);
    });

    it("caps results at 200", () => {
      // With our small fixtures we won't hit 200, but the truncated flag should be false
      const collections = store.getAll();
      const result = searchScripts(collections, "//");
      expect(result.truncated).toBe(false);
    });
  });
});
