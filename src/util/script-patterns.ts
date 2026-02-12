function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const SCOPES = [
  { api: "collectionVariables", scope: "collection" },
  { api: "environment", scope: "environment" },
  { api: "globals", scope: "global" },
  { api: "variables", scope: "local" },
] as const;

export interface SetterPattern {
  regex: RegExp;
  scope: string;
}

/**
 * Build regex patterns that match `pm.<scope>.set("varName"` or `pm.<scope>.set('varName'`
 */
export function buildSetterPatterns(variableName: string): SetterPattern[] {
  const escaped = escapeRegex(variableName);
  return SCOPES.map(({ api, scope }) => ({
    regex: new RegExp(`pm\\.${api}\\.set\\(\\s*['"\`]${escaped}['"\`]`),
    scope,
  }));
}

/**
 * Build regex patterns that match `pm.<scope>.get("varName"` or `pm.<scope>.get('varName'`
 */
export function buildGetterPatterns(variableName: string): RegExp[] {
  const escaped = escapeRegex(variableName);
  return SCOPES.map(
    ({ api }) => new RegExp(`pm\\.${api}\\.get\\(\\s*['"\`]${escaped}['"\`]`)
  );
}

/**
 * Matches dynamic key setter patterns:
 * - pm.<scope>.set(someVar, ...)  (identifier, not a string literal)
 * - pm.<scope>.set(`template...`, ...)
 */
export const DYNAMIC_KEY_PATTERN = /pm\.\w+\.set\(\s*(?:[a-zA-Z_$][\w$]*(?:\.\w+)*|`[^`]*`)\s*,/;
