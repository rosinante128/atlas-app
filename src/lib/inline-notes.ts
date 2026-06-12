/**
 * Inline-note marker model.
 *
 * The chapter text marks each inline note with a single EM SPACE codepoint
 * (`U+2003`). EM SPACE was picked specifically because — unlike the
 * Private-Use-Area chars we tried before — its advance width is defined
 * as exactly 1 em in every font, every browser, every OS. That keeps the
 * underlying textarea text and the visual overlay text the same width to
 * the pixel, which is the only way the textarea caret stays glued to the
 * overlay's icon and neighbouring letters.
 *
 * Because every marker is the same char, the note id is NOT encoded in
 * the text itself. Instead the chapter entity carries a sidecar list
 * `fields.inlineNoteOrder: string[]` whose N-th entry is the id of the
 * N-th marker in the chapter text. Insertions splice into the sidecar at
 * the cursor's marker-index; deletions splice out at the same index.
 *
 * For backwards compatibility we still RECOGNISE the two legacy marker
 * formats so older chapter texts keep rendering until the one-shot
 * migration in `MarkdownEditor` rewrites them as em-spaces:
 *   - `U+E000..U+F8FF` (PUA per-note marker, "v2" format)
 *   - `[^<id>]`         (very old bracket-id marker, "v1" format)
 */

/** The codepoint that represents an inline-note marker in chapter text. */
export const MARKER_CHAR = "\u2003"; // EM SPACE — fixed 1em advance width

/** Match only the current EM-SPACE marker. */
export const MARKER_REGEX = /\u2003/g;

/** Match the legacy PUA-codepoint marker. */
export const LEGACY_PUA_REGEX = /[\uE000-\uF8FF]/g;

/** Match the very old `[^id]` bracket marker (4–16 chars of id). */
export const LEGACY_BRACKET_REGEX = /\[\^([A-Za-z0-9_-]{4,16})\]/g;

/**
 * Match ANY supported inline-note marker format in one pass.
 *
 * `m[0]` is the matched text (em-space, PUA char, or `[^id]`).
 * `m[1]` (when present) captures the legacy bracket id.
 */
export const ANY_MARKER_REGEX =
  /\u2003|[\uE000-\uF8FF]|\[\^([A-Za-z0-9_-]{4,16})\]/g;

/** True if `value` contains a legacy (PUA or [^id]) marker that should be migrated. */
export function hasLegacyMarker(value: string): boolean {
  return (
    new RegExp(LEGACY_PUA_REGEX.source, "g").test(value) ||
    new RegExp(LEGACY_BRACKET_REGEX.source, "g").test(value)
  );
}

/** Count how many markers appear strictly before `pos` in `value`. */
export function countMarkersBefore(value: string, pos: number): number {
  const re = new RegExp(ANY_MARKER_REGEX.source, "g");
  let n = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(value)) !== null) {
    if (m.index >= pos) break;
    n++;
  }
  return n;
}

/** Total number of inline-note markers in `value` (any format). */
export function countMarkers(value: string): number {
  const re = new RegExp(ANY_MARKER_REGEX.source, "g");
  let n = 0;
  while (re.exec(value) !== null) n++;
  return n;
}

/** Walk every marker in `value`, in text order. */
export function forEachMarker(
  value: string,
  cb: (match: { index: number; length: number; legacyId?: string; raw: string }) => void
): void {
  const re = new RegExp(ANY_MARKER_REGEX.source, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(value)) !== null) {
    cb({
      index: m.index,
      length: m[0].length,
      legacyId: m[1],
      raw: m[0],
    });
  }
}

/**
 * Find the (start, end) span around the `ordinal`-th marker, expanded
 * outward by ONE flanking space on each side when present. That's the
 * "atomic marker unit" the editor treats as a single deletable thing,
 * matching the auto-spaces that get inserted around every new marker.
 *
 * Returns `null` if no such marker exists.
 */
export function findMarkerUnit(
  value: string,
  ordinal: number
): { start: number; end: number; rawStart: number; rawEnd: number } | null {
  const re = new RegExp(ANY_MARKER_REGEX.source, "g");
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(value)) !== null) {
    if (i === ordinal) {
      const rawStart = m.index;
      const rawEnd = m.index + m[0].length;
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

/** Strip every kind of inline-note marker (em-space, PUA, [^id]) from `text`. */
export function stripMarkers(text: string): string {
  return text.replace(new RegExp(ANY_MARKER_REGEX.source, "g"), "");
}
