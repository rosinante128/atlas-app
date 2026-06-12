/**
 * Smart auto-mention scanner.
 *
 * Given a list of known entities (titles + optional aliases), builds an
 * efficient RegExp that can scan a plain-text string and return every
 * substring that matches one of the entities.
 *
 * Design notes:
 *  • Patterns are sorted by length (descending) so the alternation always
 *    prefers the longest possible match ("Deli Keşan" wins over "Keşan").
 *  • Matching is case-insensitive; the original casing from the source text
 *    is preserved in `matchedText`.
 *  • Very short names (< 2 chars) are silently skipped to avoid noise.
 */

/** Escape special regex characters in a raw string. */
function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface MentionTarget {
  id: string;
  title: string;
  /** BuiltInEntityType | "custom" */
  type: string;
  collectionId?: string;
  /** CSS color variable string, e.g. "var(--c-character)" */
  colorVar: string;
}

export interface MentionHit {
  /** Start index in the scanned string. */
  start: number;
  /** Exclusive end index. */
  end: number;
  /** The exact text slice from the source (original casing). */
  matchedText: string;
  /** The entity that was matched. */
  target: MentionTarget;
}

/**
 * A function that scans a plain-text string for entity mentions and returns
 * all non-overlapping hits, sorted by position.
 */
export type MentionScanFn = (text: string) => MentionHit[];

/**
 * Build a MentionScanFn from a list of MentionTargets.
 *
 * Returns null when there are no valid targets (prevents unnecessary work
 * downstream).
 *
 * @param targets - Entities to detect; may include aliases via `aliases` field.
 */
export function buildMentionScanner(
  targets: MentionTarget[],
  options?: { aliases?: Map<string, string[]> }
): MentionScanFn | null {
  const entries: { original: string; lower: string; target: MentionTarget }[] =
    [];

  for (const t of targets) {
    const title = t.title.trim();
    if (title.length < 2) continue;
    entries.push({ original: title, lower: title.toLowerCase(), target: t });

    // Aliases provided via the optional map
    for (const alias of options?.aliases?.get(t.id) ?? []) {
      const a = alias.trim();
      if (a.length < 2) continue;
      entries.push({ original: a, lower: a.toLowerCase(), target: t });
    }
  }

  if (entries.length === 0) return null;

  // Longest-first guarantees the alternation picks the most specific match
  entries.sort((a, b) => b.original.length - a.original.length);

  // Reverse-lookup: lower-cased matched text → target
  // (first one wins — longest wins because entries are sorted by length)
  const lookupMap = new Map<string, MentionTarget>();
  for (const e of entries) {
    if (!lookupMap.has(e.lower)) lookupMap.set(e.lower, e.target);
  }

  const pattern = entries.map((e) => escapeRegex(e.original)).join("|");
  // Wrap in a non-capturing group so alternation binds correctly
  const re = new RegExp(`(?:${pattern})`, "gi");

  return function scan(text: string): MentionHit[] {
    const hits: MentionHit[] = [];
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const target = lookupMap.get(m[0].toLowerCase());
      if (!target) continue;
      hits.push({
        start: m.index,
        end: m.index + m[0].length,
        matchedText: m[0],
        target,
      });
    }
    return hits;
  };
}
