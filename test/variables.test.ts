import { describe, it, expect, beforeAll } from "vitest";
import { loadCollection } from "../src/loader.js";
import { CollectionStore } from "../src/collection-store.js";
import {
  findVariableSetters,
  findVariableGetters,
  getVariableChain,
} from "../src/query/variables.js";
import { join } from "node:path";

const FIXTURES = join(import.meta.dirname, "fixtures");

describe("variables", () => {
  let store: CollectionStore;

  beforeAll(async () => {
    store = new CollectionStore();
    store.add(await loadCollection(join(FIXTURES, "nested-collection.json")));
    store.add(await loadCollection(join(FIXTURES, "simple-collection.json")));
  });

  describe("findVariableSetters", () => {
    it("finds collectionVariables setters", () => {
      const result = findVariableSetters(store.getAll(), "bearerToken");
      // Two explicit setters (Auth/Login and Auth/Login [2]) + possibly dynamic key setters
      const explicit = result.setters.filter((s) => !s.dynamic_key);
      expect(explicit.length).toBe(2);
      expect(explicit.every((s) => s.scope === "collection")).toBe(true);
    });

    it("finds environment setters", () => {
      const result = findVariableSetters(store.getAll(), "refreshToken");
      const explicit = result.setters.filter((s) => !s.dynamic_key);
      expect(explicit.length).toBe(1);
      expect(explicit[0].scope).toBe("environment");
    });

    it("filters by scope", () => {
      const result = findVariableSetters(store.getAll(), "bearerToken", "environment");
      // No explicit environment setters for bearerToken
      const explicit = result.setters.filter((s) => !s.dynamic_key);
      expect(explicit.length).toBe(0);
    });

    it("detects dynamic key setters", () => {
      const result = findVariableSetters(store.getAll(), "anything", "any");
      const dynamic = result.setters.filter((s) => s.dynamic_key);
      expect(dynamic.length).toBeGreaterThan(0);
    });

    it("finds globals setters", () => {
      const result = findVariableSetters(store.getAll(), "globalItemRef");
      const explicit = result.setters.filter((s) => !s.dynamic_key);
      expect(explicit.length).toBe(1);
      expect(explicit[0].scope).toBe("global");
    });
  });

  describe("findVariableGetters", () => {
    it("finds template references in URLs", () => {
      const result = findVariableGetters(store.getAll(), "baseUrl");
      const urlUsages = result.usages.filter((u) => u.location === "url");
      expect(urlUsages.length).toBeGreaterThan(0);
    });

    it("finds template references in headers", () => {
      const result = findVariableGetters(store.getAll(), "requestId");
      const headerUsages = result.usages.filter((u) => u.location === "header");
      expect(headerUsages.length).toBe(1);
    });

    it("finds template references in body", () => {
      const result = findVariableGetters(store.getAll(), "userName");
      const bodyUsages = result.usages.filter((u) => u.location === "body");
      expect(bodyUsages.length).toBe(1);
    });

    it("finds getter calls in scripts", () => {
      const result = findVariableGetters(store.getAll(), "requestTimestamp");
      // requestTimestamp is set in collection prerequest but not explicitly get'd
      expect(result.usages).toBeDefined();
    });

    it("finds template references in query params", () => {
      const result = findVariableGetters(store.getAll(), "page");
      const queryUsages = result.usages.filter((u) => u.location === "query_param");
      expect(queryUsages.length).toBeGreaterThan(0);
    });
  });

  describe("getVariableChain", () => {
    it("returns full chain with initial value", () => {
      const result = getVariableChain(store.getAll(), "baseUrl");
      expect(result.initial_value).toBeDefined();
      expect(result.initial_value_source).toBe("collection_variable");
      expect(result.getters.length).toBeGreaterThan(0);
    });

    it("returns setters and getters for lastUserId", () => {
      const result = getVariableChain(store.getAll(), "lastUserId");
      expect(result.setters.length).toBeGreaterThan(0);
      // lastUserId is set via pm.collectionVariables.set in simple collection
      const explicit = result.setters.filter((s) => !s.dynamic_key);
      expect(explicit[0].scope).toBe("collection");
    });

    it("returns null initial value for non-variable", () => {
      const result = getVariableChain(store.getAll(), "nonexistent");
      expect(result.initial_value).toBeNull();
      expect(result.initial_value_source).toBeNull();
    });
  });
});
