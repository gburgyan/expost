/**
 * Match a string against a glob pattern or substring.
 * Supports `*` (any chars) and `?` (single char).
 * If the pattern contains no glob characters, does a case-insensitive substring match.
 */
export function globMatch(pattern: string, value: string): boolean {
  if (!pattern.includes("*") && !pattern.includes("?")) {
    // Plain substring match (case-insensitive)
    return value.toLowerCase().includes(pattern.toLowerCase());
  }

  // Convert glob to regex
  const regexStr = pattern
    .split("")
    .map((ch) => {
      if (ch === "*") return ".*";
      if (ch === "?") return ".";
      return ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("");

  const re = new RegExp(`^${regexStr}$`, "i");
  return re.test(value);
}
