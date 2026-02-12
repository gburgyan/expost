import { describe, it, expect } from "vitest";
import { loadCollection } from "../src/loader.js";
import { join } from "node:path";

const FIXTURES = join(import.meta.dirname, "fixtures");

describe("indexer", () => {
  it("builds correct item paths for nested items", async () => {
    const col = await loadCollection(join(FIXTURES, "nested-collection.json"));
    expect(col.itemsByPath.has("API")).toBe(true);
    expect(col.itemsByPath.has("API/V1")).toBe(true);
    expect(col.itemsByPath.has("API/V1/Get Items")).toBe(true);
    expect(col.itemsByPath.has("API/V1/Create Item")).toBe(true);
    expect(col.itemsByPath.has("API/V2")).toBe(true);
    expect(col.itemsByPath.has("API/V2/Get Items")).toBe(true);
    expect(col.itemsByPath.has("Auth")).toBe(true);
    expect(col.itemsByPath.has("Health")).toBe(true);
  });

  it("handles duplicate names with [n] suffix", async () => {
    const col = await loadCollection(join(FIXTURES, "nested-collection.json"));
    expect(col.itemsByPath.has("Auth/Login")).toBe(true);
    expect(col.itemsByPath.has("Auth/Login [2]")).toBe(true);
  });

  it("classifies folders and requests correctly", async () => {
    const col = await loadCollection(join(FIXTURES, "nested-collection.json"));
    expect(col.itemsByPath.get("API")!.type).toBe("folder");
    expect(col.itemsByPath.get("API/V1")!.type).toBe("folder");
    expect(col.itemsByPath.get("API/V1/Get Items")!.type).toBe("request");
    expect(col.itemsByPath.get("Health")!.type).toBe("request");
  });

  it("builds parent chains", async () => {
    const col = await loadCollection(join(FIXTURES, "nested-collection.json"));
    // Top-level items have empty parent chain
    expect(col.parentChain.get("API")).toEqual([]);
    // Nested items have ancestors
    expect(col.parentChain.get("API/V1")).toEqual(["API"]);
    expect(col.parentChain.get("API/V1/Get Items")).toEqual(["API", "API/V1"]);
  });

  it("tracks folder children", async () => {
    const col = await loadCollection(join(FIXTURES, "nested-collection.json"));
    const api = col.itemsByPath.get("API")!;
    expect(api.children).toContain("API/V1");
    expect(api.children).toContain("API/V2");
  });

  it("extracts collection-level scripts", async () => {
    const col = await loadCollection(join(FIXTURES, "nested-collection.json"));
    const collScripts = col.scriptsBySource.get("collection");
    expect(collScripts).toBeDefined();
    expect(collScripts!.length).toBe(2);
    expect(collScripts!.some(s => s.eventType === "prerequest")).toBe(true);
    expect(collScripts!.some(s => s.eventType === "test")).toBe(true);
  });

  it("extracts item-level scripts", async () => {
    const col = await loadCollection(join(FIXTURES, "nested-collection.json"));
    const reqScripts = col.scriptsBySource.get("API/V1/Get Items");
    expect(reqScripts).toBeDefined();
    expect(reqScripts!.length).toBe(2);
  });

  it("collects all scripts in flat array", async () => {
    const col = await loadCollection(join(FIXTURES, "nested-collection.json"));
    // collection(2) + API folder(1) + V1 folder(1) + Get Items(2) + Create Item(1) + Login(1) + Login[2](1) = 9
    expect(col.scripts.length).toBe(9);
  });

  it("handles URL as string", async () => {
    const col = await loadCollection(join(FIXTURES, "simple-collection.json"));
    const healthReq = col.itemsByPath.get("Health Check")!;
    expect(healthReq.raw.request!.url).toBe("{{baseUrl}}/health");
  });

  it("handles URL as object", async () => {
    const col = await loadCollection(join(FIXTURES, "simple-collection.json"));
    const getUser = col.itemsByPath.get("Users/Get User")!;
    const url = getUser.raw.request!.url;
    expect(typeof url).toBe("object");
  });
});
