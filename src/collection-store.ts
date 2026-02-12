import { LoadedCollection } from "./types.js";

export class CollectionStore {
  private collections = new Map<string, LoadedCollection>();

  add(collection: LoadedCollection): void {
    if (this.collections.has(collection.collectionId)) {
      throw new Error(
        `Collection ID "${collection.collectionId}" is already loaded. Unload it first or use a different file.`
      );
    }
    this.collections.set(collection.collectionId, collection);
  }

  get(collectionId: string): LoadedCollection | undefined {
    return this.collections.get(collectionId);
  }

  require(collectionId: string): LoadedCollection {
    const c = this.collections.get(collectionId);
    if (!c) {
      throw new Error(
        `Collection not found: ${collectionId}. Use list_collections to see loaded collections.`
      );
    }
    return c;
  }

  remove(collectionId: string): boolean {
    return this.collections.delete(collectionId);
  }

  getAll(): LoadedCollection[] {
    return Array.from(this.collections.values());
  }

  has(collectionId: string): boolean {
    return this.collections.has(collectionId);
  }
}
