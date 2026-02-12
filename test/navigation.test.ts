import { describe, it, expect, beforeAll } from "vitest";
import { loadCollection } from "../src/loader.js";
import { CollectionStore } from "../src/collection-store.js";
import {
  listCollections,
  getCollectionInfo,
  listItems,
  getRequest,
} from "../src/query/navigation.js";
import { getSavedResponses } from "../src/query/responses.js";
import { join } from "node:path";

const FIXTURES = join(import.meta.dirname, "fixtures");

describe("navigation", () => {
  let store: CollectionStore;

  beforeAll(async () => {
    store = new CollectionStore();
    store.add(await loadCollection(join(FIXTURES, "simple-collection.json")));
    store.add(await loadCollection(join(FIXTURES, "nested-collection.json")));
  });

  describe("listCollections", () => {
    it("returns all loaded collections", () => {
      const result = listCollections(store);
      expect(result).toHaveLength(2);
      expect(result.map((c) => c.collection_id)).toContain("simple-test-id");
      expect(result.map((c) => c.collection_id)).toContain("nested-test-id");
    });

    it("includes correct counts", () => {
      const simple = listCollections(store).find((c) => c.collection_id === "simple-test-id")!;
      expect(simple.total_request_count).toBe(3);
      expect(simple.total_folder_count).toBe(1);
      expect(simple.top_level_item_count).toBe(2);
      expect(simple.variable_count).toBe(2);
      expect(simple.has_collection_scripts).toBe(true);
    });
  });

  describe("getCollectionInfo", () => {
    it("returns collection metadata", () => {
      const col = store.require("simple-test-id");
      const info = getCollectionInfo(col);
      expect(info.name).toBe("Simple Test Collection");
      expect(info.variables).toHaveLength(2);
      expect(info.auth?.type).toBe("bearer");
      expect(info.has_prerequest_script).toBe(true);
      expect(info.has_test_script).toBe(true);
    });
  });

  describe("listItems", () => {
    it("lists root items", () => {
      const col = store.require("simple-test-id");
      const items = listItems(col);
      expect(items).toHaveLength(2); // Users folder + Health Check request
      expect(items[0].name).toBe("Users");
      expect(items[0].type).toBe("folder");
      expect(items[0].child_count).toBe(2);
      expect(items[1].name).toBe("Health Check");
      expect(items[1].type).toBe("request");
      expect(items[1].method).toBe("GET");
    });

    it("lists folder contents", () => {
      const col = store.require("simple-test-id");
      const items = listItems(col, "Users");
      expect(items).toHaveLength(2);
      expect(items[0].name).toBe("Get User");
      expect(items[1].name).toBe("Create User");
    });

    it("lists recursively", () => {
      const col = store.require("nested-test-id");
      const items = listItems(col, undefined, true);
      // Should include all items
      expect(items.length).toBeGreaterThan(3);
      // Check deep items are included
      expect(items.some((i) => i.item_path === "API/V1/Get Items")).toBe(true);
    });

    it("throws on non-existent folder", () => {
      const col = store.require("simple-test-id");
      expect(() => listItems(col, "NonExistent")).toThrow("Item not found");
    });

    it("throws when listing a request as folder", () => {
      const col = store.require("simple-test-id");
      expect(() => listItems(col, "Health Check")).toThrow("is a request");
    });
  });

  describe("getRequest", () => {
    it("returns full request details with URL object", () => {
      const col = store.require("simple-test-id");
      const req = getRequest(col, "Users/Get User");
      expect(req.method).toBe("GET");
      expect(req.url.raw).toBe("{{baseUrl}}/users/{{userId}}");
      expect(req.headers).toHaveLength(1);
      expect(req.saved_response_count).toBe(1);
    });

    it("returns full request details with URL string", () => {
      const col = store.require("simple-test-id");
      const req = getRequest(col, "Health Check");
      expect(req.method).toBe("GET");
      expect(req.url.raw).toBe("{{baseUrl}}/health");
    });

    it("includes body for POST requests", () => {
      const col = store.require("simple-test-id");
      const req = getRequest(col, "Users/Create User");
      expect(req.method).toBe("POST");
      expect(req.body).not.toBeNull();
      expect(req.body?.mode).toBe("raw");
    });

    it("detects scripts", () => {
      const col = store.require("simple-test-id");
      const req = getRequest(col, "Users/Create User");
      expect(req.has_test_script).toBe(true);
      expect(req.has_prerequest_script).toBe(false);
    });

    it("throws on non-existent path", () => {
      const col = store.require("simple-test-id");
      expect(() => getRequest(col, "Nonexistent")).toThrow("Item not found");
    });

    it("throws when getting a folder as request", () => {
      const col = store.require("simple-test-id");
      expect(() => getRequest(col, "Users")).toThrow("is a folder");
    });
  });

  describe("getSavedResponses", () => {
    it("returns saved responses", () => {
      const col = store.require("simple-test-id");
      const responses = getSavedResponses(col, "Users/Get User");
      expect(responses).toHaveLength(1);
      expect(responses[0].name).toBe("Success");
      expect(responses[0].code).toBe(200);
      expect(responses[0].body).toContain("John");
    });

    it("returns empty array when no responses", () => {
      const col = store.require("simple-test-id");
      const responses = getSavedResponses(col, "Health Check");
      expect(responses).toHaveLength(0);
    });
  });
});
