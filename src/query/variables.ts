import { LoadedCollection, PostmanUrl, PostmanBody } from "../types.js";
import { normalizeUrl } from "./navigation.js";
import { buildSetterPatterns, buildGetterPatterns, DYNAMIC_KEY_PATTERN } from "../util/script-patterns.js";

interface SetterResult {
  collection_id: string;
  collection_name: string;
  source: string;
  source_path: string | null;
  event_type: string;
  scope: string;
  line_number: number;
  line_content: string;
  dynamic_key: boolean;
}

interface GetterResult {
  collection_id: string;
  collection_name: string;
  item_path: string;
  location: string;
  line_content: string | null;
  line_number: number | null;
}

const SCOPE_MAP: Record<string, string> = {
  collectionVariables: "collection",
  environment: "environment",
  globals: "global",
  variables: "local",
};

export function findVariableSetters(
  collections: LoadedCollection[],
  variableName: string,
  scope?: string
) {
  const filterScope = scope ?? "any";
  const setters: SetterResult[] = [];
  const patterns = buildSetterPatterns(variableName);

  for (const col of collections) {
    for (const script of col.scripts) {
      for (let i = 0; i < script.lines.length; i++) {
        const line = script.lines[i];

        // Check explicit patterns
        for (const p of patterns) {
          if (p.regex.test(line)) {
            if (filterScope !== "any" && p.scope !== filterScope) continue;
            setters.push({
              collection_id: col.collectionId,
              collection_name: col.raw.info.name,
              source: script.source,
              source_path: script.sourcePath,
              event_type: script.eventType,
              scope: p.scope,
              line_number: i + 1,
              line_content: line.trim(),
              dynamic_key: false,
            });
          }
        }

        // Check dynamic key patterns
        if (DYNAMIC_KEY_PATTERN.test(line)) {
          // Determine scope from the line
          for (const [apiName, scopeName] of Object.entries(SCOPE_MAP)) {
            if (line.includes(`pm.${apiName}.set(`)) {
              if (filterScope !== "any" && scopeName !== filterScope) continue;
              // Make sure this isn't already matched as an explicit pattern
              const alreadyMatched = patterns.some(p => p.regex.test(line));
              if (!alreadyMatched) {
                setters.push({
                  collection_id: col.collectionId,
                  collection_name: col.raw.info.name,
                  source: script.source,
                  source_path: script.sourcePath,
                  event_type: script.eventType,
                  scope: scopeName,
                  line_number: i + 1,
                  line_content: line.trim(),
                  dynamic_key: true,
                });
              }
            }
          }
        }
      }
    }
  }

  return { variable_name: variableName, setters };
}

export function findVariableGetters(
  collections: LoadedCollection[],
  variableName: string
) {
  const usages: GetterResult[] = [];
  const scriptPatterns = buildGetterPatterns(variableName);
  const templatePattern = new RegExp(`\\{\\{${escapeRegex(variableName)}\\}\\}`);

  for (const col of collections) {
    // Search in scripts
    for (const script of col.scripts) {
      for (let i = 0; i < script.lines.length; i++) {
        const line = script.lines[i];
        for (const p of scriptPatterns) {
          if (p.test(line)) {
            usages.push({
              collection_id: col.collectionId,
              collection_name: col.raw.info.name,
              item_path: script.sourcePath ?? "(collection)",
              location: script.eventType === "prerequest" ? "prerequest_script" : "test_script",
              line_content: line.trim(),
              line_number: i + 1,
            });
            break; // Don't double-count same line
          }
        }
      }
    }

    // Search in request definitions
    for (const reqPath of col.requestPaths) {
      const item = col.itemsByPath.get(reqPath)!;
      const req = item.raw.request!;

      // URL
      const rawUrl = normalizeUrl(req.url);
      if (templatePattern.test(rawUrl)) {
        usages.push({
          collection_id: col.collectionId,
          collection_name: col.raw.info.name,
          item_path: reqPath,
          location: "url",
          line_content: rawUrl,
          line_number: null,
        });
      }

      // Query params
      const urlObj = typeof req.url === "object" ? req.url as PostmanUrl : null;
      if (urlObj?.query) {
        for (const q of urlObj.query) {
          if (q.value && templatePattern.test(q.value)) {
            usages.push({
              collection_id: col.collectionId,
              collection_name: col.raw.info.name,
              item_path: reqPath,
              location: "query_param",
              line_content: `${q.key}=${q.value}`,
              line_number: null,
            });
          }
        }
      }

      // Headers
      if (req.header) {
        for (const h of req.header) {
          if (templatePattern.test(h.value)) {
            usages.push({
              collection_id: col.collectionId,
              collection_name: col.raw.info.name,
              item_path: reqPath,
              location: "header",
              line_content: `${h.key}: ${h.value}`,
              line_number: null,
            });
          }
        }
      }

      // Body
      if (req.body) {
        const bodyContent = extractBodyContent(req.body as PostmanBody);
        if (bodyContent && templatePattern.test(bodyContent)) {
          usages.push({
            collection_id: col.collectionId,
            collection_name: col.raw.info.name,
            item_path: reqPath,
            location: "body",
            line_content: bodyContent.length > 200 ? bodyContent.substring(0, 200) + "..." : bodyContent,
            line_number: null,
          });
        }
      }
    }
  }

  return { variable_name: variableName, usages };
}

export function getVariableChain(
  collections: LoadedCollection[],
  variableName: string
) {
  const settersResult = findVariableSetters(collections, variableName);
  const gettersResult = findVariableGetters(collections, variableName);

  // Check for initial value in collection variables
  let initialValue: string | null = null;
  let initialValueSource: string | null = null;

  for (const col of collections) {
    const v = (col.raw.variable ?? []).find((v) => v.key === variableName);
    if (v) {
      initialValue = v.value ?? null;
      initialValueSource = "collection_variable";
      break;
    }
  }

  return {
    variable_name: variableName,
    initial_value: initialValue,
    initial_value_source: initialValueSource,
    setters: settersResult.setters,
    getters: gettersResult.usages,
  };
}

function extractBodyContent(body: PostmanBody): string | null {
  if (body.raw) return body.raw;
  if (body.urlencoded) {
    return body.urlencoded.map((p) => `${p.key}=${p.value ?? ""}`).join("&");
  }
  if (body.formdata) {
    return body.formdata.map((p) => `${p.key}=${p.value ?? ""}`).join("&");
  }
  if (body.graphql?.query) return body.graphql.query;
  return null;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
