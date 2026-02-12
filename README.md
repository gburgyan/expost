# expost — Postman Collection Navigator MCP Server

**EXtract from POSTman** — An MCP server that provides read-only, structured access to Postman Collection v2.1 JSON files. It lets AI agents navigate, search, and understand large, complex Postman collections without parsing raw JSON themselves. The server handles deeply nested folder hierarchies, script inheritance chains, and cross-request variable dependencies so the AI can focus on reasoning about API workflows.

## Installation

```bash
npm install
npm run build
```

## MCP Configuration

### Claude Code

Add to your Claude Code MCP settings:

```json
{
  "mcpServers": {
    "postman-navigator": {
      "command": "node",
      "args": [
        "/path/to/expost/build/index.js",
        "/path/to/collection1.json",
        "/path/to/collection2.json"
      ]
    }
  }
}
```

### Claude Desktop

Add to `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "postman-navigator": {
      "command": "node",
      "args": [
        "/path/to/expost/build/index.js",
        "/path/to/collection.json"
      ]
    }
  }
}
```

### Cursor

Add to your Cursor MCP settings (`.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "postman-navigator": {
      "command": "node",
      "args": [
        "/path/to/expost/build/index.js",
        "/path/to/collection.json"
      ]
    }
  }
}
```

## Available Tools

| Tool | Description | Key Parameters |
|---|---|---|
| `list_collections` | List all loaded collections | — |
| `load_collection` | Load a collection at runtime | `file_path` |
| `get_collection_info` | Collection metadata, variables, auth | `collection_id` |
| `list_items` | Browse folder contents (primary navigation) | `collection_id`, `folder_path?`, `recursive?` |
| `get_request` | Full request details | `collection_id`, `item_path` |
| `get_saved_responses` | Example responses for a request | `collection_id`, `item_path` |
| `get_scripts` | Scripts in execution order with inheritance | `collection_id`, `item_path`, `event_type?` |
| `search_scripts` | Full-text/regex search across all scripts | `pattern`, `is_regex?`, `collection_id?` |
| `get_effective_auth` | Resolved auth (walks inheritance chain) | `collection_id`, `item_path` |
| `search_requests` | Find requests by method/URL/name/folder | `method?`, `url_pattern?`, `name_pattern?` |
| `find_variable_setters` | Find where a variable is set in scripts | `variable_name`, `scope?` |
| `find_variable_getters` | Find where a variable is read | `variable_name` |
| `get_variable_chain` | Full variable lifecycle (set + get + initial) | `variable_name` |
| `unload_collection` | Remove a collection from memory | `collection_id` |

## Example Workflows

### Trace a variable chain

> "Where does `{{authToken}}` come from and where is it used?"

The agent calls `get_variable_chain` with `variable_name: "authToken"` to see:
- **Initial value**: from the collection's variable definitions
- **Setters**: which scripts call `pm.collectionVariables.set("authToken", ...)` (typically in a Login test script)
- **Getters**: which requests reference `{{authToken}}` in URLs, headers, or bodies

### Find all auth endpoints

> "Show me all the authentication-related requests"

The agent calls `search_requests` with `name_pattern: "*auth*"` or `url_pattern: "*/auth/*"` to find login, token refresh, and other auth endpoints across all loaded collections.

### Understand script inheritance

> "What scripts actually run when I execute the Create Order request?"

The agent calls `get_scripts` with the request's `item_path` to see the full execution chain: collection-level pre-request script, each parent folder's scripts, and the request's own scripts — all in the order Postman would execute them.

## Limitations

- **Read-only** — does not modify collections or save changes back to files
- **No variable resolution** — reports variable definitions and setter/getter locations, but does not compute runtime values
- **No environment file support** — only loads collection JSON files, not Postman environment files
- **No request execution** — does not make HTTP calls (use Newman or Postman runner for that)
- **Slash in item names** — item names containing `/` are a known edge case; paths still work via exact lookup
