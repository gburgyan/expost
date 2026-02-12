# Postman Collection Navigator MCP Server — Specification

## Overview

An MCP server that provides **read-only, structured access** to one or more Postman Collection v2.1 JSON files. Its purpose is to let AI agents navigate, search, and understand large, complex Postman collections without needing to parse raw JSON themselves. The server handles the gnarly parts — deeply nested folder hierarchies, script inheritance chains, and cross-request variable dependencies — so the AI can focus on reasoning about the API workflows.

**This server does not modify collections.** It is a harvesting and inspection tool.

## Core Concepts

### Collections Are Loaded by File Path

The server accepts one or more Postman Collection v2.1 JSON files. Each loaded collection is assigned a stable `collection_id` derived from the collection's `info._postmanId` field if present, otherwise from the filename. All tools that operate on collection contents require a `collection_id` parameter to disambiguate which collection is being queried.

### Postman Collection v2.1 Schema Primer

For implementors unfamiliar with the format:

```
Collection
├── info                    # name, schema version, _postmanId
├── variable[]              # collection-level variables ({key, value, type})
├── auth                    # collection-level auth config
├── event[]                 # collection-level pre-request and test scripts
└── item[]                  # top-level items (folders or requests)
    ├── Folder (has .item[])
    │   ├── name
    │   ├── event[]         # folder-level scripts
    │   ├── auth            # folder-level auth (overrides parent)
    │   └── item[]          # nested folders or requests
    └── Request (has .request)
        ├── name
        ├── event[]         # request-level scripts
        ├── request         # {method, url, header[], body, auth}
        └── response[]      # saved example responses
```

**An item is a Folder if it has an `item` array. An item is a Request if it has a `request` object.** Some exports may have both (a folder with a default request); treat these as folders.

### Script Inheritance Model

Postman executes scripts in a specific order based on the folder hierarchy. For a request located at `Collection > Folder A > Folder B > Request`:

**Pre-request script execution order:**
1. Collection-level pre-request script
2. Folder A pre-request script
3. Folder B pre-request script
4. Request-level pre-request script

**Test (post-response) script execution order:**
1. Collection-level test script
2. Folder A test script
3. Folder B test script
4. Request-level test script

This inheritance chain is critical context for understanding what actually runs when a request executes. Many of the tools below must account for this.

### Item Paths

Every folder and request in a collection has a unique **item path** — a `/`-separated string of item names from the collection root to the item. For example: `"User Management/Authentication/Login"`. These paths are used as identifiers in tool inputs and outputs. If duplicate names exist at the same level, append ` [n]` (e.g., `"Payments/Refund [2]"`).

### Variable Scope in Postman Scripts

Scripts can set variables at different scopes using the Postman sandbox API:

| Setter | Scope | Persistence |
|---|---|---|
| `pm.collectionVariables.set(key, value)` | Collection | Persists across requests in a run |
| `pm.environment.set(key, value)` | Environment | Persists across requests in a run |
| `pm.globals.set(key, value)` | Global | Persists across requests in a run |
| `pm.variables.set(key, value)` | Local | Current request only |

Scripts may also **read** variables via `.get(key)`, `pm.variables.get(key)`, or `{{variable_name}}` template syntax in URLs/headers/bodies (though template syntax is in the request definition, not in scripts).

---

## MCP Tools

### 1. `list_collections`

List all currently loaded collections.

**Parameters:** None

**Returns:** Array of objects:
```json
[
  {
    "collection_id": "string",
    "name": "string",
    "description": "string | null",
    "file_path": "string",
    "top_level_item_count": "number",
    "total_request_count": "number",
    "total_folder_count": "number",
    "has_collection_scripts": "boolean",
    "variable_count": "number"
  }
]
```

---

### 2. `load_collection`

Load an additional Postman Collection JSON file at runtime.

**Parameters:**
| Name | Type | Required | Description |
|---|---|---|---|
| `file_path` | string | yes | Absolute path to a Postman Collection v2.1 JSON file |

**Returns:** The same object shape as a single entry from `list_collections`, confirming the load. Returns an error if the file is not valid Postman Collection v2.1 JSON.

---

### 3. `get_collection_info`

Get detailed metadata about a loaded collection, including its collection-level variables and auth configuration.

**Parameters:**
| Name | Type | Required | Description |
|---|---|---|---|
| `collection_id` | string | yes | ID of the collection |

**Returns:**
```json
{
  "collection_id": "string",
  "name": "string",
  "description": "string | null",
  "schema_version": "string",
  "auth": "object | null",
  "variables": [
    { "key": "string", "value": "string", "type": "string", "description": "string | null" }
  ],
  "has_prerequest_script": "boolean",
  "has_test_script": "boolean"
}
```

---

### 4. `list_items`

List the contents of a folder (or the collection root). This is the primary navigation tool.

**Parameters:**
| Name | Type | Required | Description |
|---|---|---|---|
| `collection_id` | string | yes | ID of the collection |
| `folder_path` | string | no | Item path to a folder. Omit or empty string for collection root. |
| `recursive` | boolean | no | If true, list all descendants (not just immediate children). Default: false. |

**Returns:** Array of objects:
```json
[
  {
    "name": "string",
    "item_path": "string",
    "type": "folder | request",
    "method": "string | null",
    "url_summary": "string | null",
    "has_scripts": "boolean",
    "child_count": "number | null",
    "description": "string | null"
  }
]
```

- `method` and `url_summary` are populated only for requests. `url_summary` is the raw URL string with variables left as `{{var}}` templates — do not resolve them.
- `child_count` is populated only for folders (number of direct children).
- When `recursive` is true, return a flat list with full `item_path` values so the hierarchy is apparent from the paths.

---

### 5. `get_request`

Get the full details of a single request.

**Parameters:**
| Name | Type | Required | Description |
|---|---|---|---|
| `collection_id` | string | yes | ID of the collection |
| `item_path` | string | yes | Full item path to the request |

**Returns:**
```json
{
  "name": "string",
  "item_path": "string",
  "method": "string",
  "url": {
    "raw": "string",
    "host": ["string"],
    "path": ["string"],
    "query": [{ "key": "string", "value": "string", "disabled": "boolean" }],
    "variable": [{ "key": "string", "value": "string" }]
  },
  "headers": [{ "key": "string", "value": "string", "disabled": "boolean" }],
  "body": "object | null",
  "auth": "object | null",
  "description": "string | null",
  "has_prerequest_script": "boolean",
  "has_test_script": "boolean",
  "saved_response_count": "number"
}
```

- Return the `body` object as-is from the collection JSON (it can be `raw`, `formdata`, `urlencoded`, `graphql`, etc.).
- `auth` should reflect only the request-level auth. Use `get_effective_auth` (below) for resolved auth.

---

### 6. `get_scripts`

**This is a critical tool.** Return all scripts that execute for a given request, in execution order, with their source location annotated. This resolves the full inheritance chain.

**Parameters:**
| Name | Type | Required | Description |
|---|---|---|---|
| `collection_id` | string | yes | ID of the collection |
| `item_path` | string | yes | Full item path to the request |
| `event_type` | string | no | `"prerequest"`, `"test"`, or `"both"` (default: `"both"`) |

**Returns:**
```json
{
  "item_path": "string",
  "prerequest_scripts": [
    {
      "source": "string",
      "source_path": "string | null",
      "script_body": "string"
    }
  ],
  "test_scripts": [
    {
      "source": "string",
      "source_path": "string | null",
      "script_body": "string"
    }
  ]
}
```

- `source` is a human-readable label: `"collection"`, `"folder: <name>"`, or `"request: <name>"`.
- `source_path` is the item path to the source item (`null` for collection-level).
- Scripts are returned **in execution order** (collection → outermost folder → ... → innermost folder → request).
- If a level has no script for that event type, omit it from the array (do not include empty entries).
- `script_body` is the joined content of the `event[].script.exec` array (lines joined with `\n`).

---

### 7. `search_requests`

Search for requests across one or all collections.

**Parameters:**
| Name | Type | Required | Description |
|---|---|---|---|
| `collection_id` | string | no | Limit search to this collection. Omit to search all. |
| `method` | string | no | Filter by HTTP method (GET, POST, PUT, DELETE, PATCH, etc.) |
| `url_pattern` | string | no | Substring or glob match against the raw URL string |
| `name_pattern` | string | no | Substring or glob match against the request name |
| `folder_path` | string | no | Limit search to descendants of this folder |

At least one of `method`, `url_pattern`, or `name_pattern` must be provided.

**Returns:** Array of objects (same shape as `list_items` entries, but only requests), each including `collection_id` and `collection_name` when searching across all collections.

---

### 8. `find_variable_setters`

Scan all scripts across one or all collections to find which scripts **set** a given variable. This is essential for understanding request chaining — e.g., "where does `{{authToken}}` get its value?"

**Parameters:**
| Name | Type | Required | Description |
|---|---|---|---|
| `collection_id` | string | no | Limit search to this collection. Omit to search all. |
| `variable_name` | string | yes | The variable name to search for |
| `scope` | string | no | Filter by scope: `"collection"`, `"environment"`, `"global"`, `"local"`, or `"any"` (default: `"any"`) |

**Implementation notes:**

Scan script bodies for patterns including but not limited to:
- `pm.collectionVariables.set("variable_name"` / `pm.collectionVariables.set('variable_name'`
- `pm.environment.set("variable_name"` / `pm.environment.set('variable_name'`
- `pm.globals.set("variable_name"` / `pm.globals.set('variable_name'`
- `pm.variables.set("variable_name"` / `pm.variables.set('variable_name'`

Also detect **dynamic key** patterns where the variable name is constructed at runtime, e.g.:
- `pm.environment.set(someVar, ...)` — flag these as `"dynamic_key": true`
- Template literal usage: `` pm.environment.set(`prefix_${x}`, ...) `` — flag these as `"dynamic_key": true`

**Returns:**
```json
{
  "variable_name": "string",
  "setters": [
    {
      "collection_id": "string",
      "collection_name": "string",
      "source": "string",
      "source_path": "string | null",
      "event_type": "prerequest | test",
      "scope": "collection | environment | global | local",
      "line_number": "number",
      "line_content": "string",
      "dynamic_key": "boolean"
    }
  ]
}
```

- `line_content` is the actual line of code containing the setter call (trimmed).
- `line_number` is relative to the script body (1-indexed).

---

### 9. `find_variable_getters`

Scan scripts and request definitions to find where a variable is **read**. Complements `find_variable_setters` for full dependency tracing.

**Parameters:**
| Name | Type | Required | Description |
|---|---|---|---|
| `collection_id` | string | no | Limit search to this collection. Omit to search all. |
| `variable_name` | string | yes | The variable name to search for |

**Implementation notes:**

Search for the variable in:
- Script bodies: `pm.collectionVariables.get("name")`, `pm.environment.get("name")`, `pm.globals.get("name")`, `pm.variables.get("name")`
- Request URLs, headers, and body content: `{{variable_name}}` template syntax
- Note: Check raw URL strings, header values, body raw content, form-data values, and urlencoded values.

**Returns:**
```json
{
  "variable_name": "string",
  "usages": [
    {
      "collection_id": "string",
      "collection_name": "string",
      "item_path": "string",
      "location": "prerequest_script | test_script | url | header | body | query_param",
      "line_content": "string | null",
      "line_number": "number | null"
    }
  ]
}
```

- For template usages in request definitions, `line_content` is the field value containing the template, `line_number` is null.

---

### 10. `get_variable_chain`

A convenience tool that combines setter and getter analysis to show the full lifecycle of a variable: where it's set, where it's used, and in what order requests would need to run. This is the "explain the chaining" tool.

**Parameters:**
| Name | Type | Required | Description |
|---|---|---|---|
| `collection_id` | string | no | Limit to this collection. Omit to search all. |
| `variable_name` | string | yes | The variable name to trace |

**Returns:**
```json
{
  "variable_name": "string",
  "initial_value": "string | null",
  "initial_value_source": "collection_variable | null",
  "setters": [ "...same as find_variable_setters results..." ],
  "getters": [ "...same as find_variable_getters results..." ]
}
```

- `initial_value` is the value from the collection's `variable[]` array, if it exists there.

---

### 11. `get_effective_auth`

Resolve the effective authentication configuration for a request by walking up the folder hierarchy. Postman uses an inheritance model: a request uses its own auth if defined, otherwise its parent folder's, and so on up to the collection.

**Parameters:**
| Name | Type | Required | Description |
|---|---|---|---|
| `collection_id` | string | yes | ID of the collection |
| `item_path` | string | yes | Full item path to the request |

**Returns:**
```json
{
  "item_path": "string",
  "auth": "object | null",
  "auth_source": "string",
  "auth_source_path": "string | null"
}
```

- `auth_source` indicates where the auth config was inherited from: `"request"`, `"folder: <name>"`, or `"collection"`.
- If no auth is configured at any level, `auth` is null and `auth_source` is `"none"`.

---

### 12. `get_saved_responses`

Retrieve saved example responses for a request. These can be useful for understanding expected response shapes.

**Parameters:**
| Name | Type | Required | Description |
|---|---|---|---|
| `collection_id` | string | yes | ID of the collection |
| `item_path` | string | yes | Full item path to the request |

**Returns:** Array of objects:
```json
[
  {
    "name": "string",
    "status": "string",
    "code": "number",
    "headers": [{ "key": "string", "value": "string" }],
    "body": "string | null"
  }
]
```

---

### 13. `search_scripts`

Full-text search across all script bodies. Useful for finding arbitrary patterns — not just variable access, but helper function definitions, specific API calls within scripts, `require` statements, etc.

**Parameters:**
| Name | Type | Required | Description |
|---|---|---|---|
| `collection_id` | string | no | Limit to this collection. Omit to search all. |
| `pattern` | string | yes | Substring or regex pattern to search for |
| `is_regex` | boolean | no | If true, treat `pattern` as a regex. Default: false. |
| `event_type` | string | no | `"prerequest"`, `"test"`, or `"both"` (default: `"both"`) |

**Returns:**
```json
{
  "matches": [
    {
      "collection_id": "string",
      "collection_name": "string",
      "source": "string",
      "source_path": "string | null",
      "event_type": "prerequest | test",
      "line_number": "number",
      "line_content": "string"
    }
  ]
}
```

---

### 14. `unload_collection`

Remove a loaded collection from the server.

**Parameters:**
| Name | Type | Required | Description |
|---|---|---|---|
| `collection_id` | string | yes | ID of the collection to unload |

**Returns:** Confirmation message.

---

## Server Configuration

### Startup

The server should accept collection file paths as command-line arguments for pre-loading at startup:

```bash
postman-collection-mcp /path/to/collection1.json /path/to/collection2.json
```

Additional collections can be loaded at runtime via `load_collection`.

### MCP Transport

Support **stdio** transport. This is the most widely compatible option for local MCP servers (Claude Code, Claude Desktop, Cursor, VS Code, etc.).

### MCP Configuration Example

```json
{
  "mcpServers": {
    "postman-navigator": {
      "command": "node",
      "args": [
        "/path/to/postman-collection-mcp/build/index.js",
        "/path/to/collection1.json",
        "/path/to/collection2.json"
      ]
    }
  }
}
```

---

## Implementation Notes

### Parsing and Indexing

On load, the server should build an in-memory index of each collection:

1. **Parse** the JSON and validate it has `info.schema` matching `https://schema.getpostman.com/json/collection/v2.1.0/collection.json` (or accept v2.0 with a warning — the structures are very similar).
2. **Walk the item tree** recursively to build:
   - A map of `item_path → item node` for fast lookups.
   - A list of all request items with their full paths.
   - A parent chain map so any item can quickly walk up to collection root (needed for `get_scripts` and `get_effective_auth`).
3. **Extract and index all scripts** — store each script body with its source path, event type, and parent chain. Build a simple full-text index (even just line-by-line storage) to support `search_scripts` and `find_variable_setters`/`find_variable_getters`.

### Script Body Extraction

Postman stores scripts as arrays of strings in `event[].script.exec`. Join these with `\n` to reconstitute the script body. Some older collections may use `event[].script.src` for external script references — if encountered, include a note that the script is an external reference and provide the `src` value.

### Handling Duplicate Item Names

Postman allows duplicate names at the same folder level. When building item paths, detect duplicates and append ` [n]` (1-indexed, starting from the second occurrence) to disambiguate:
- First occurrence: `"Auth/Login"`
- Second occurrence: `"Auth/Login [2]"`

### Error Handling

- If a `collection_id` is not found, return a clear error: `"Collection not found: <id>. Use list_collections to see loaded collections."`
- If an `item_path` is not found, return: `"Item not found: <path> in collection <name>. Use list_items to browse the collection."`
- If a file fails to parse, return the parse error with context.

### Performance Considerations

- Collections can be multi-megabyte JSON files with hundreds or thousands of requests. Index once on load, serve from memory.
- `search_scripts` with regex should compile the regex once and scan. Consider capping results (e.g., 200 matches) with a `truncated` flag.
- `find_variable_setters` and `find_variable_getters` should ideally use the pre-built index rather than re-scanning on every call.

---

## Non-Goals (Explicit)

These are explicitly out of scope:

- **Modifying collections** — no write operations, no saving back to JSON.
- **Executing requests** — this server does not make HTTP calls. Use Newman or the Postman runner for that.
- **Resolving variable values** — the server reports variable definitions and setter/getter locations, but does not attempt to compute runtime values. That is the AI's job.
- **Environment file support** — this server only loads collection JSON files, not Postman environment files. Environment variables referenced in collections are reported as template references (`{{var}}`), not resolved.
- **Postman Cloud API integration** — this is strictly a local file parser. Use the official Postman MCP Server for cloud integration.
