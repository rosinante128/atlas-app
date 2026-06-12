import * as React from "react";

/**
 * Obsidian / codemirror-live-markdown algoritması:
 * @see https://github.com/blueberrycongee/codemirror-live-markdown/blob/main/src/core/shouldShowSource.ts
 *
 * - Inline: * ** ~~ == sadece imleç/seçim delimiter'a değince görünür
 * - Block (##, >, -): imleç o satırdaysa görünür
 */
export type OverlayCursor = {
  start: number;
  end: number;
  focused: boolean;
  activeLine: number;
};

const SYNTAX = "editor-md-syntax";
/** Gizli sözdizimi — karakter genişliği korunur (1px küçültme imleci kaydırır) */
const SYNTAX_LAYOUT = "editor-md-syntax-layout";

/** CM6 shouldShowSource: seçim aralığı hedef aralığa değiyor mu? */
function selectionTouchesRange(
  rangeStart: number,
  rangeEnd: number,
  cursor: OverlayCursor
): boolean {
  if (!cursor.focused) return false;
  return cursor.start <= rangeEnd && cursor.end >= rangeStart;
}

function isActiveLine(lineIndex: number, cursor: OverlayCursor): boolean {
  return cursor.focused && cursor.activeLine === lineIndex;
}

function Delimiter({ text, show }: { text: string; show: boolean }) {
  return <span className={show ? SYNTAX : SYNTAX_LAYOUT}>{text}</span>;
}

function renderWrappedToken(
  token: string,
  openLen: number,
  closeLen: number,
  innerClass: string,
  tokenStart: number,
  cursor: OverlayCursor,
  key: string
): React.ReactNode {
  const tokenEnd = tokenStart + token.length;
  const openStart = tokenStart;
  const openEnd = tokenStart + openLen;
  const closeStart = tokenEnd - closeLen;
  const closeEnd = tokenEnd;

  const showOpen = selectionTouchesRange(openStart, openEnd, cursor);
  const showClose = selectionTouchesRange(closeStart, closeEnd, cursor);

  const open = token.slice(0, openLen);
  const inner = token.slice(openLen, token.length - closeLen);
  const close = token.slice(token.length - closeLen);

  return (
    <React.Fragment key={key}>
      <Delimiter text={open} show={showOpen} />
      <span className={innerClass}>{inner}</span>
      <Delimiter text={close} show={showClose} />
    </React.Fragment>
  );
}

function renderUnclosedTail(
  tail: string,
  tailStart: number,
  cursor: OverlayCursor,
  key: string
): React.ReactNode[] {
  if (!tail) return [];

  const bold = /^(\*\*)(.+)$/.exec(tail);
  if (bold) {
    const openEnd = tailStart + bold[1].length;
    return [
      <Delimiter
        key={`${key}-ub-o`}
        text={bold[1]}
        show={selectionTouchesRange(tailStart, openEnd, cursor)}
      />,
      <span key={`${key}-ub-i`} className="editor-md-bold">
        {bold[2]}
      </span>,
    ];
  }

  const italic = /^(\*)(.+)$/.exec(tail);
  if (italic) {
    const openEnd = tailStart + italic[1].length;
    return [
      <Delimiter
        key={`${key}-ui-o`}
        text={italic[1]}
        show={selectionTouchesRange(tailStart, openEnd, cursor)}
      />,
      <span key={`${key}-ui-i`} className="editor-md-italic">
        {italic[2]}
      </span>,
    ];
  }

  const strike = /^(~~)(.+)$/.exec(tail);
  if (strike) {
    const openEnd = tailStart + strike[1].length;
    return [
      <Delimiter
        key={`${key}-us-o`}
        text={strike[1]}
        show={selectionTouchesRange(tailStart, openEnd, cursor)}
      />,
      <span key={`${key}-us-i`} className="editor-md-strike">
        {strike[2]}
      </span>,
    ];
  }

  const highlight = /^(==)(.+)$/.exec(tail);
  if (highlight) {
    const openEnd = tailStart + highlight[1].length;
    return [
      <Delimiter
        key={`${key}-uh-o`}
        text={highlight[1]}
        show={selectionTouchesRange(tailStart, openEnd, cursor)}
      />,
      <span key={`${key}-uh-i`} className="editor-md-highlight">
        {highlight[2]}
      </span>,
    ];
  }

  return [tail];
}

function renderLinkToken(
  token: string,
  tokenStart: number,
  cursor: OverlayCursor,
  key: string
): React.ReactNode {
  const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
  if (!m) return token;

  const openEnd = tokenStart + 1; // after [
  const textEnd = tokenStart + 1 + m[1].length;
  const urlStart = textEnd + 2; // ](
  const urlEnd = tokenStart + token.length - 1;

  const showOpen = selectionTouchesRange(tokenStart, openEnd, cursor);
  const showTextEnd = selectionTouchesRange(textEnd, textEnd + 2, cursor);
  const showUrlEnd = selectionTouchesRange(urlEnd, urlEnd + 1, cursor);

  return (
    <React.Fragment key={key}>
      <Delimiter text="[" show={showOpen} />
      <span className="editor-md-link">{m[1]}</span>
      <Delimiter text="](" show={showTextEnd} />
      <span className="editor-md-link-url">{m[2]}</span>
      <Delimiter text=")" show={showUrlEnd} />
    </React.Fragment>
  );
}

function renderInlineTokens(
  line: string,
  key: string,
  lineOffset: number,
  cursor: OverlayCursor
): React.ReactNode[] {
  const re =
    /(`[^`\n]+`)|(<u>[^<\n]+<\/u>)|(\[[^\]\n]+\]\([^)\n]+\))|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)|(_[^_\n]+_)|(~~[^~\n]+~~)|(==[^=\n]+==)/g;
  const parts: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;

  while ((m = re.exec(line)) !== null) {
    if (m.index > last) parts.push(line.slice(last, m.index));
    const token = m[0];
    const tokenStart = lineOffset + m.index;
    const id = `${key}-t${k++}`;

    if (token.startsWith("`")) {
      parts.push(renderWrappedToken(token, 1, 1, "editor-md-code", tokenStart, cursor, id));
    } else if (token.startsWith("<u>")) {
      parts.push(renderWrappedToken(token, 3, 4, "editor-md-underline", tokenStart, cursor, id));
    } else if (token.startsWith("[")) {
      parts.push(renderLinkToken(token, tokenStart, cursor, id));
    } else if (token.startsWith("**")) {
      parts.push(renderWrappedToken(token, 2, 2, "editor-md-bold", tokenStart, cursor, id));
    } else if (token.startsWith("~~")) {
      parts.push(renderWrappedToken(token, 2, 2, "editor-md-strike", tokenStart, cursor, id));
    } else if (token.startsWith("==")) {
      parts.push(renderWrappedToken(token, 2, 2, "editor-md-highlight", tokenStart, cursor, id));
    } else if (token.startsWith("*") || token.startsWith("_")) {
      parts.push(renderWrappedToken(token, 1, 1, "editor-md-italic", tokenStart, cursor, id));
    }

    last = re.lastIndex;
  }

  if (last < line.length) {
    parts.push(...renderUnclosedTail(line.slice(last), lineOffset + last, cursor, `${key}-tail`));
  }
  return parts;
}

function headingClass(level: number): string {
  return `editor-md-heading editor-md-heading--h${Math.min(6, Math.max(1, level))}`;
}

function renderLine(
  line: string,
  key: string,
  lineOffset: number,
  lineIndex: number,
  cursor: OverlayCursor
): React.ReactNode {
  const lineActive = isActiveLine(lineIndex, cursor);

  const heading = /^(#{1,6})(\s+)(.*)$/.exec(line);
  if (heading) {
    const prefixLen = heading[1].length + heading[2].length;
    const prefixEnd = lineOffset + prefixLen;
    return (
      <>
        <Delimiter
          text={heading[1] + heading[2]}
          show={lineActive || selectionTouchesRange(lineOffset, prefixEnd, cursor)}
        />
        <span className={headingClass(heading[1].length)}>
          {renderInlineTokens(heading[3], `${key}-h`, prefixEnd, cursor)}
        </span>
      </>
    );
  }

  const quote = /^(>)(\s?)(.*)$/.exec(line);
  if (quote) {
    const prefixLen = quote[1].length + quote[2].length;
    const prefixEnd = lineOffset + prefixLen;
    return (
      <>
        <Delimiter
          text={quote[1] + quote[2]}
          show={lineActive || selectionTouchesRange(lineOffset, prefixEnd, cursor)}
        />
        <span className="editor-md-quote">
          {renderInlineTokens(quote[3], `${key}-q`, prefixEnd, cursor)}
        </span>
      </>
    );
  }

  const task = /^(-\s+\[[ xX]\])(\s+)(.*)$/.exec(line);
  if (task) {
    const prefixLen = task[1].length + task[2].length;
    const prefixEnd = lineOffset + prefixLen;
    const checked = task[1].includes("x") || task[1].includes("X");
    return (
      <>
        <Delimiter
          text={task[1] + task[2]}
          show={lineActive || selectionTouchesRange(lineOffset, prefixEnd, cursor)}
        />
        <span className={cnTask(checked)} aria-hidden>
          {checked ? "☑" : "☐"}
        </span>
        <span className={checked ? "editor-md-task-done" : undefined}>
          {" "}
          {renderInlineTokens(task[3], `${key}-t`, prefixEnd, cursor)}
        </span>
      </>
    );
  }

  const bullet = /^([-*+])(\s+)(.*)$/.exec(line);
  if (bullet) {
    const prefixLen = bullet[1].length + bullet[2].length;
    const prefixEnd = lineOffset + prefixLen;
    return (
      <>
        <Delimiter
          text={bullet[1] + bullet[2]}
          show={lineActive || selectionTouchesRange(lineOffset, prefixEnd, cursor)}
        />
        {renderInlineTokens(bullet[3], `${key}-b`, prefixEnd, cursor)}
      </>
    );
  }

  const ordered = /^(\d+\.)(\s+)(.*)$/.exec(line);
  if (ordered) {
    const prefixLen = ordered[1].length + ordered[2].length;
    const prefixEnd = lineOffset + prefixLen;
    return (
      <>
        <Delimiter
          text={ordered[1] + ordered[2]}
          show={lineActive || selectionTouchesRange(lineOffset, prefixEnd, cursor)}
        />
        {renderInlineTokens(ordered[3], `${key}-o`, prefixEnd, cursor)}
      </>
    );
  }

  return renderInlineTokens(line, key, lineOffset, cursor);
}

function cnTask(checked: boolean): string {
  return checked ? "editor-md-task editor-md-task--checked" : "editor-md-task";
}

export function renderOverlayMarkdown(
  text: string,
  baseKey: string,
  textOffset: number,
  baseLineIndex: number,
  cursor: OverlayCursor
): React.ReactNode {
  if (!text) return null;
  const lines = text.split("\n");
  let offset = textOffset;

  return lines.map((line, i) => {
    const lineIndex = baseLineIndex + i;
    const node = (
      <React.Fragment key={`${baseKey}-L${i}`}>
        {i > 0 ? "\n" : null}
        {renderLine(line, `${baseKey}-L${i}`, offset, lineIndex, cursor)}
      </React.Fragment>
    );
    offset += line.length + (i < lines.length - 1 ? 1 : 0);
    return node;
  });
}

export function lineIndexAtOffset(fullText: string, offset: number): number {
  if (offset <= 0) return 0;
  return fullText.slice(0, offset).split("\n").length - 1;
}
