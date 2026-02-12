// ── Postman Collection v2.1 Raw Types ──

export interface PostmanCollection {
  info: PostmanInfo;
  item: PostmanItem[];
  variable?: PostmanVariable[];
  auth?: PostmanAuth;
  event?: PostmanEvent[];
}

export interface PostmanInfo {
  name: string;
  _postman_id?: string;
  description?: string | PostmanDescription;
  schema: string;
}

export interface PostmanDescription {
  content: string;
  type?: string;
}

export interface PostmanVariable {
  key: string;
  value?: string;
  type?: string;
  description?: string | PostmanDescription;
  disabled?: boolean;
}

export interface PostmanAuth {
  type: string;
  [key: string]: unknown;
}

export interface PostmanEvent {
  listen: string; // "prerequest" | "test"
  script: PostmanScript;
}

export interface PostmanScript {
  id?: string;
  type?: string;
  exec?: string[];
  src?: string;
}

export interface PostmanItem {
  name: string;
  item?: PostmanItem[];       // present if folder
  request?: PostmanRequest;   // present if request
  response?: PostmanResponse[];
  event?: PostmanEvent[];
  auth?: PostmanAuth;
  description?: string | PostmanDescription;
  variable?: PostmanVariable[];
}

export interface PostmanRequest {
  method: string;
  url: string | PostmanUrl;
  header?: PostmanHeader[];
  body?: PostmanBody;
  auth?: PostmanAuth;
  description?: string | PostmanDescription;
}

export interface PostmanUrl {
  raw?: string;
  protocol?: string;
  host?: string[];
  path?: string[];
  query?: PostmanQueryParam[];
  variable?: PostmanUrlVariable[];
}

export interface PostmanQueryParam {
  key: string;
  value?: string;
  disabled?: boolean;
  description?: string | PostmanDescription;
}

export interface PostmanUrlVariable {
  key: string;
  value?: string;
  description?: string | PostmanDescription;
}

export interface PostmanHeader {
  key: string;
  value: string;
  disabled?: boolean;
  description?: string | PostmanDescription;
}

export interface PostmanBody {
  mode?: string;
  raw?: string;
  urlencoded?: PostmanUrlEncodedParam[];
  formdata?: PostmanFormDataParam[];
  graphql?: { query?: string; variables?: string };
  options?: unknown;
}

export interface PostmanUrlEncodedParam {
  key: string;
  value?: string;
  disabled?: boolean;
  description?: string | PostmanDescription;
}

export interface PostmanFormDataParam {
  key: string;
  value?: string;
  type?: string;
  src?: string;
  disabled?: boolean;
  description?: string | PostmanDescription;
}

export interface PostmanResponse {
  name?: string;
  status?: string;
  code?: number;
  header?: PostmanHeader[] | null;
  body?: string;
  originalRequest?: PostmanRequest;
  _postman_previewlanguage?: string;
}

// ── Internal Index Types ──

export interface LoadedCollection {
  collectionId: string;
  filePath: string;
  raw: PostmanCollection;
  itemsByPath: Map<string, IndexedItem>;
  requestPaths: string[];
  folderPaths: string[];
  parentChain: Map<string, string[]>;
  scripts: IndexedScript[];
  scriptsBySource: Map<string, IndexedScript[]>;
}

export interface IndexedItem {
  name: string;
  itemPath: string;
  type: "folder" | "request";
  raw: PostmanItem;
  children?: string[];      // item paths of direct children (folders only)
}

export interface IndexedScript {
  source: string;            // "collection", "folder: <name>", "request: <name>"
  sourcePath: string | null; // item path, null for collection-level
  eventType: "prerequest" | "test";
  body: string;              // joined exec lines
  lines: string[];           // pre-split lines for searching
}
