import * as React from "react";
import { hexFromColorId } from "@/lib/editor-text-colors";

/**
 * colorRanges'deki her aralığı `[c:colorId]…[/c]` ile sarmala.
 * Böylece renderInlineTokens'ın eski [c:…] kuralı renkleri işler.
 */
function injectColorMarkers(
  text: string,
  ranges: { start: number; end: number; order: number }[],
  resolveColorId: (order: number) => string | undefined
): string {
  if (ranges.length === 0) return text;
  const sorted = ranges.slice().sort((a, b) => a.start - b.start);
  const parts: string[] = [];
  let cursor = 0;
  for (const r of sorted) {
    if (r.start > cursor) parts.push(text.slice(cursor, r.start));
    const colorId = resolveColorId(r.order) ?? "";
    parts.push(`[c:${colorId}]${text.slice(r.start, r.end)}[/c]`);
    cursor = r.end;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts.join("");
}

/**
 * Lightweight, dependency-free Markdown renderer.
 * Supports: headings, paragraphs, bold/italic/code, links, lists, blockquotes,
 * horizontal rule, fenced code blocks, [[wiki-links]] (linked entity refs).
 */

interface RenderOptions {
  onWikiClick?: (term: string) => void;
  /** Render an inline note marker as a badge given its resolved note id. */
  renderInlineNote?: (id: string) => React.ReactNode;
  /** Resolve the N-th NOTE marker (0-indexed) to a note entity id. */
  resolveByMarkerOrder?: (order: number) => string | undefined;
  /** Resolve the N-th WIKI marker (U+2001, 0-indexed) to an entity title. */
  resolveByWikiOrder?: (order: number) => string | undefined;
  /** Resolve the N-th color span (U+2004…U+2005) to a color id. */
  resolveByColorOrder?: (order: number) => string | undefined;
  /** Önizlemede renk aralıkları — textarea'da karakter yok. */
  colorRanges?: { start: number; end: number; order: number }[];
}

/** Mutable counters shared across a single `renderMarkdown` invocation. */
type MarkerCounter = { noteOrder: number; wikiOrder: number; colorOrder: number };

export function renderMarkdown(input: string, opts: RenderOptions = {}): React.ReactNode {
  // colorRanges varsa input'u [c:id]...[/c] ile işaretle — preview'da renk görünsün
  const colorInjected = opts.colorRanges && opts.colorRanges.length > 0
    ? injectColorMarkers(input, opts.colorRanges, opts.resolveByColorOrder ?? (() => undefined))
    : input;
  const lines = colorInjected.split(/\r?\n/);
  const out: React.ReactNode[] = [];
  let i = 0;
  let key = 0;
  const counter: MarkerCounter = { noteOrder: 0, wikiOrder: 0, colorOrder: 0 };

  while (i < lines.length) {
    const line = lines[i];

    // fenced code
    if (/^```/.test(line)) {
      const lang = line.replace(/^```/, "").trim();
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) {
        buf.push(lines[i]);
        i++;
      }
      i++;
      out.push(
        <pre key={key++} className="my-3 rounded-lg bg-muted p-4 overflow-x-auto text-sm">
          <code className="font-mono whitespace-pre" data-lang={lang}>{buf.join("\n")}</code>
        </pre>
      );
      continue;
    }

    if (/^---+\s*$/.test(line)) {
      out.push(<hr key={key++} />);
      i++;
      continue;
    }

    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      const level = h[1].length;
      const text = h[2];
      const Tag = `h${Math.min(level, 6)}` as keyof React.JSX.IntrinsicElements;
      out.push(<Tag key={key++}>{renderInline(text, opts, key, counter)}</Tag>);
      i++;
      continue;
    }

    if (/^>\s?/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        buf.push(lines[i].replace(/^>\s?/, ""));
        i++;
      }
      out.push(<blockquote key={key++}>{renderInline(buf.join(" "), opts, key, counter)}</blockquote>);
      continue;
    }

    if (/^[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^[-*+]\s+/, ""));
        i++;
      }
      out.push(
        <ul key={key++}>
          {items.map((it, idx) => (
            <li key={idx}>{renderInline(it, opts, idx, counter)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\d+\.\s+/, ""));
        i++;
      }
      out.push(
        <ol key={key++}>
          {items.map((it, idx) => (
            <li key={idx}>{renderInline(it, opts, idx, counter)}</li>
          ))}
        </ol>
      );
      continue;
    }

    if (line.trim() === "") {
      i++;
      continue;
    }

    const buf: string[] = [];
    while (i < lines.length && lines[i].trim() !== "" && !/^(#{1,6}\s|>|[-*+]\s|\d+\.\s|```|---)/.test(lines[i])) {
      buf.push(lines[i]);
      i++;
    }
    out.push(<p key={key++}>{renderInline(buf.join(" "), opts, key, counter)}</p>);
  }

  return out;
}

function renderInline(
  text: string,
  opts: RenderOptions,
  baseKey: number,
  counter: MarkerCounter
): React.ReactNode {
  const parts: React.ReactNode[] = [];
  // Groups:
  // m[1]: U+2003 note marker (current)  m[2]: legacy PUA note char
  // m[3]: legacy [^id] (full)           m[4]: id inside [^id]
  // m[5]: U+2001 wiki marker (current)
  // m[6]: legacy [[title]] (full)       m[7]: title inside [[]]
  const re =
    /(\u2003)|([\uE000-\uF8FF])|(\[\^([A-Za-z0-9_-]{4,16})\])|(\u2001)|(\[\[([^\]]+)\]\])|(\[c:(\w+)\]([^\[]*?)\[\/c\])|(<span style="color:\s*(#[0-9A-Fa-f]{3,8})">([^<]+)<\/span>)|(<u>[^<]+<\/u>)|(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*]+\*)|(_[^_]+_)|(~~[^~]+~~)|(==[^=]+==)|(\[[^\]]+\]\([^)]+\))|(https?:\/\/\S+)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const token = m[0];
    if (m[1] || m[2] || m[3]) {
      // Note marker (any flavour)
      const order = counter.noteOrder++;
      const resolved = opts.resolveByMarkerOrder?.(order);
      if (resolved && opts.renderInlineNote) {
        parts.push(
          <React.Fragment key={`${baseKey}-${k++}`}>
            {opts.renderInlineNote(resolved)}
          </React.Fragment>
        );
      }
      // else: silently drop
    } else if (m[5]) {
      // U+2001 wiki marker — resolve title from sidecar
      const order = counter.wikiOrder++;
      const title = opts.resolveByWikiOrder?.(order) ?? "";
      if (title) {
        parts.push(
          <button
            key={`${baseKey}-${k++}`}
            type="button"
            onClick={() => opts.onWikiClick?.(title)}
            className="rounded px-1 -mx-0.5 bg-primary/10 text-primary hover:bg-primary/20 transition-colors font-medium"
          >
            {title}
          </button>
        );
      }
      // else: silently drop (sidecar not loaded yet)
    } else if (token.startsWith("[[")) {
      // Legacy [[title]] in unmigrated text
      const term = /\[\[([^\]]+)\]\]/.exec(token)?.[1] ?? "";
      counter.wikiOrder++;
      parts.push(
        <button
          key={`${baseKey}-${k++}`}
          type="button"
          onClick={() => opts.onWikiClick?.(term)}
          className="rounded px-1 -mx-0.5 bg-primary/10 text-primary hover:bg-primary/20 transition-colors font-medium"
        >
          {term}
        </button>
      );
    } else if (token.startsWith("[c:")) {
      const cm = /^\[c:(\w+)\]([\s\S]*?)\[\/c\]$/.exec(token);
      if (cm) {
        const hex = hexFromColorId(cm[1]);
        parts.push(
          <span
            key={`${baseKey}-${k++}`}
            style={hex ? { color: hex } : undefined}
            className="editor-md-colored"
          >
            {cm[2]}
          </span>
        );
      } else {
        parts.push(token);
      }
    } else if (token.startsWith("<span style=\"color:")) {
      const cm = /^<span style="color:\s*(#[0-9A-Fa-f]{3,8})">([^<]+)<\/span>$/.exec(token);
      if (cm) {
        parts.push(
          <span key={`${baseKey}-${k++}`} style={{ color: cm[1] }} className="editor-md-colored">
            {cm[2]}
          </span>
        );
      } else {
        parts.push(token);
      }
    } else if (token.startsWith("<u>")) {
      parts.push(<u key={`${baseKey}-${k++}`}>{token.slice(3, -4)}</u>);
    } else if (token.startsWith("`")) {
      parts.push(<code key={`${baseKey}-${k++}`}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith("**")) {
      parts.push(<strong key={`${baseKey}-${k++}`}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("*") || token.startsWith("_")) {
      parts.push(<em key={`${baseKey}-${k++}`}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith("~~")) {
      parts.push(<del key={`${baseKey}-${k++}`}>{token.slice(2, -2)}</del>);
    } else if (token.startsWith("==")) {
      parts.push(
        <mark key={`${baseKey}-${k++}`} className="editor-md-highlight">
          {token.slice(2, -2)}
        </mark>
      );
    } else if (token.startsWith("[")) {
      const linkM = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkM) {
        parts.push(
          <a key={`${baseKey}-${k++}`} href={linkM[2]} target="_blank" rel="noreferrer noopener">
            {linkM[1]}
          </a>
        );
      } else {
        parts.push(token);
      }
    } else if (token.startsWith("http")) {
      parts.push(
        <a key={`${baseKey}-${k++}`} href={token} target="_blank" rel="noreferrer noopener">
          {token}
        </a>
      );
    }
    last = re.lastIndex;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export function extractWikiLinks(text: string): string[] {
  const re = /\[\[([^\]]+)\]\]/g;
  const set = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) set.add(m[1].trim());
  return [...set];
}

/**
 * @deprecated Inline notes are now resolved via the chapter's
 *   `fields.inlineNoteOrder` sidecar; this function only finds the very
 *   old `[^id]` bracket markers and is kept for backwards compatibility.
 */
export function extractInlineNoteIds(text: string): string[] {
  const re = /\[\^([A-Za-z0-9_-]{4,16})\]/g;
  const set = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) set.add(m[1]);
  return [...set];
}

export function extractHeadings(text: string): { level: number; text: string; line: number }[] {
  const lines = text.split(/\r?\n/);
  const out: { level: number; text: string; line: number }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^(#{1,6})\s+(.*)$/.exec(lines[i]);
    if (m) out.push({ level: m[1].length, text: m[2].trim(), line: i });
  }
  return out;
}
