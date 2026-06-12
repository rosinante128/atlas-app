/**
 * Satırdaki tamamlanmış inline markdown tokenlarını bul.
 * Obsidian Live Preview: imleç token DIŞINDAYKEN sözdizimi gizlenir.
 */

export type InlineMdToken = {
  start: number;
  end: number;
  openLen: number;
  closeLen: number;
  kind: "bold" | "italic" | "strike" | "highlight" | "code";
};

const INLINE_RE =
  /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)|(_[^_\n]+_)|(~~[^~\n]+~~)|(==[^=\n]+==)/g;

function classify(token: string): InlineMdToken["kind"] {
  if (token.startsWith("**")) return "bold";
  if (token.startsWith("~~")) return "strike";
  if (token.startsWith("==")) return "highlight";
  if (token.startsWith("`")) return "code";
  return "italic";
}

function openCloseLen(kind: InlineMdToken["kind"]): { open: number; close: number } {
  switch (kind) {
    case "bold":
    case "strike":
    case "highlight":
      return { open: 2, close: 2 };
    case "code":
      return { open: 1, close: 1 };
    default:
      return { open: 1, close: 1 };
  }
}

/** Satır içi tokenları (satır offset'ine göre global konum). */
export function findInlineTokensInLine(line: string, lineStart: number): InlineMdToken[] {
  const out: InlineMdToken[] = [];
  const re = new RegExp(INLINE_RE.source, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) {
    const token = m[0];
    const kind = classify(token);
    const { open, close } = openCloseLen(kind);
    out.push({
      start: lineStart + m.index,
      end: lineStart + m.index + token.length,
      openLen: open,
      closeLen: close,
      kind,
    });
  }
  return out;
}

/** Global offset'teki satır aralığını bul. */
export function lineBoundsAt(value: string, offset: number): { start: number; end: number } {
  const lineStart = value.lastIndexOf("\n", offset - 1) + 1;
  const nextNl = value.indexOf("\n", offset);
  const lineEnd = nextNl === -1 ? value.length : nextNl;
  return { start: lineStart, end: lineEnd };
}

export function findTokenAt(value: string, offset: number): InlineMdToken | null {
  const { start, end } = lineBoundsAt(value, offset);
  const line = value.slice(start, end);
  const tokens = findInlineTokensInLine(line, start);
  for (const t of tokens) {
    if (offset >= t.start && offset < t.end) return t;
  }
  return null;
}

/** Obsidian: boşluk / yazmaya devam → biçimlendirmenin dışına çık. */
export function shouldExitFormatOnKey(
  value: string,
  cursor: number,
  key: string
): { exit: boolean; insertAt: number } | null {
  if (key !== " " && key !== "Enter") return null;

  const token = findTokenAt(value, cursor);
  if (!token) return null;

  const innerEnd = token.end - token.closeLen;
  const lastInner = innerEnd - 1;

  // İmleç iç metnin sonunda veya kapanış işaretinin üstünde
  if (cursor === lastInner || cursor === innerEnd) {
    return { exit: true, insertAt: token.end };
  }
  return null;
}
