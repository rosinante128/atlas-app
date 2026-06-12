/**
 * Inline-wiki-link marker model.
 *
 * Mirrors the inline-note system exactly: textarea holds a single
 * U+2001 (EM QUAD) codepoint per wiki link; the entity being edited
 * carries an ordered sidecar `fields.inlineWikiOrder: string[]` whose
 * N-th entry is the display title of the N-th wiki marker in the text.
 *
 * U+2001 (EM QUAD) was chosen because:
 *   - Advance width = exactly 1 em in every font/OS/browser (same as U+2003)
 *   - Distinct codepoint from the note marker (U+2003 EM SPACE)
 *
 * Legacy format: `[[title]]` in plain text. Recognised for migration only.
 */

/** Single-codepoint wiki-link marker inserted into chapter text. */
export const WIKI_MARKER_CHAR = "\u2001"; // EM QUAD — 1 em advance width

/** Match only the current wiki marker. */
export const WIKI_MARKER_REGEX = /\u2001/g;

/** Match legacy `[[title]]` wiki links still present in old content. */
export const WIKI_LEGACY_REGEX = /\[\[([^\]]+)\]\]/g;

/**
 * Match ANY wiki marker: current U+2001 OR legacy `[[title]]`.
 * m[1] is the title string when the legacy format matched.
 */
export const WIKI_ANY_MARKER_REGEX = /\u2001|\[\[([^\]]+)\]\]/g;

/** True if `text` still contains legacy `[[title]]` markers. */
export function hasLegacyWikiMarker(text: string): boolean {
  return /\[\[[^\]]+\]\]/.test(text);
}

/** Count how many U+2001 markers appear strictly before `pos`. */
export function countWikiMarkersBefore(value: string, pos: number): number {
  const re = /\u2001/g;
  let n = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(value)) !== null) {
    if (m.index >= pos) break;
    n++;
  }
  return n;
}

/** Total number of U+2001 markers in `value`. */
export function countWikiMarkers(value: string): number {
  const re = /\u2001/g;
  let n = 0;
  while (re.exec(value) !== null) n++;
  return n;
}

/**
 * Find the span around the `ordinal`-th U+2001 marker, expanded by one
 * flanking space on each side when present (mirrors findMarkerUnit in
 * inline-notes.ts — same "atomic unit" logic).
 */
export function findWikiMarkerUnit(
  value: string,
  ordinal: number
): { start: number; end: number; rawStart: number; rawEnd: number } | null {
  const re = /\u2001/g;
  let i = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(value)) !== null) {
    if (i === ordinal) {
      const rawStart = m.index;
      const rawEnd = m.index + 1;
      let s = rawStart;
      let e = rawEnd;
      if (s > 0 && value.charAt(s - 1) === " ") s--;
      if (e < value.length && value.charAt(e) === " ") e++;
      return { start: s, end: e, rawStart, rawEnd };
    }
    i++;
  }
  return null;
}

/** Strip every wiki marker (U+2001 and legacy [[…]]) from `text`. */
export function stripWikiMarkers(text: string): string {
  return text
    .replace(/\u2001/g, "")
    .replace(/\[\[([^\]]+)\]\]/g, "$1");
}
