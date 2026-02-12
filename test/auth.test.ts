import { describe, it, expect, beforeAll } from "vitest";
import { loadCollection } from "../src/loader.js";
import { getEffectiveAuth } from "../src/query/auth.js";
import { join } from "node:path";

const FIXTURES = join(import.meta.dirname, "fixtures");

describe("getEffectiveAuth", () => {
  let nestedCol: Awaited<ReturnType<typeof loadCollection>>;
  let simpleCol: Awaited<ReturnType<typeof loadCollection>>;

  beforeAll(async () => {
    nestedCol = await loadCollection(join(FIXTURES, "nested-collection.json"));
    simpleCol = await loadCollection(join(FIXTURES, "simple-collection.json"));
  });

  it("inherits from parent folder", () => {
    // API/V1/Get Items → API folder has bearer auth
    const result = getEffectiveAuth(nestedCol, "API/V1/Get Items");
    expect(result.auth?.type).toBe("bearer");
    expect(result.auth_source).toBe("folder: API");
  });

  it("respects noauth on request", () => {
    // Auth/Login has noauth on request level
    const result = getEffectiveAuth(nestedCol, "Auth/Login");
    expect(result.auth).toBeNull();
    expect(result.auth_source).toContain("noauth");
  });

  it("respects noauth on folder", () => {
    // API/V2 folder has noauth, so API/V2/Get Items should get noauth
    const result = getEffectiveAuth(nestedCol, "API/V2/Get Items");
    expect(result.auth).toBeNull();
    expect(result.auth_source).toContain("noauth");
  });

  it("falls through to collection auth", () => {
    // Health has no auth at any level → falls to collection
    const result = getEffectiveAuth(nestedCol, "Health");
    expect(result.auth?.type).toBe("apikey");
    expect(result.auth_source).toBe("collection");
  });

  it("gets collection-level auth for simple collection", () => {
    const result = getEffectiveAuth(simpleCol, "Users/Get User");
    expect(result.auth?.type).toBe("bearer");
    expect(result.auth_source).toBe("collection");
  });

  it("throws on non-existent path", () => {
    expect(() => getEffectiveAuth(nestedCol, "Nonexistent")).toThrow("Item not found");
  });
});
