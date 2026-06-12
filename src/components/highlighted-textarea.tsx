"use client";
import * as React from "react";
import { cn } from "@/lib/utils";
import { ANY_MARKER_REGEX, MARKER_CHAR } from "@/lib/inline-notes";
import { WIKI_MARKER_CHAR, WIKI_LEGACY_REGEX } from "@/lib/inline-links";
import type { MentionScanFn, MentionHit, MentionTarget } from "@/lib/smart-links";
import { renderOverlayMarkdown, lineIndexAtOffset, type OverlayCursor } from "@/lib/overlay-markdown";
import { hexFromColorId } from "@/lib/editor-text-colors";

/**
 * A real `<textarea>` with a pixel-aligned visual overlay above it.
 * The textarea is the source of truth for text, caret, selection and IME;
 * the overlay paints:
 *   - inline-note markers  (U+2003 → sarı 0.9em pill)
 *   - inline-wiki markers  (U+2001 → mavi 0.9em pill, SAME geometry)
 *   - legacy [[title]]     (still blue pill until migration runs)
 *
 * Both marker types use a SINGLE CHARACTER in the textarea so the invisible
 * text never creates a large gap. Titles / note IDs live in Dexie sidecars.
 *
 * GOLDEN RULE: both layers share identical font, line-wrap, scrollbar-gutter
 * and antialiasing so overlay and textarea stay pixel-aligned at all times.
 */

/* ------------------------------------------------------------------ */
/*  Hit detection                                                        */
/* ------------------------------------------------------------------ */

type Hit =
  | { start: number; end: number; kind: "note"; token: string; order: number }
  | { start: number; end: number; kind: "wiki"; token: string; inner: string; order: number };

function collectHits(value: string): Hit[] {
  const hits: Hit[] = [];
  let noteOrder = 0;
  let wikiOrder = 0;

  // Note markers (U+2003, legacy PUA, legacy [^id])
  const rNote = new RegExp(ANY_MARKER_REGEX.source, "g");
  let m: RegExpExecArray | null;
  while ((m = rNote.exec(value)) !== null) {
    hits.push({ start: m.index, end: m.index + m[0].length, kind: "note", token: m[0], order: noteOrder++ });
  }

  // Wiki markers: U+2001 (new) OR [[title]] (legacy, until migrated)
  const rWiki = new RegExp(`\u2001|${WIKI_LEGACY_REGEX.source}`, "g");
  while ((m = rWiki.exec(value)) !== null) {
    const inner = m[1] ? m[1].trim() : ""; // "" for U+2001 — resolved via sidecar at render
    hits.push({ start: m.index, end: m.index + m[0].length, kind: "wiki", token: m[0], inner, order: wikiOrder++ });
  }

  // Sort by position, deduplicate overlaps
  hits.sort((a, b) => a.start - b.start || a.end - b.end);
  const kept: Hit[] = [];
  for (const h of hits) {
    if (kept.some((k) => !(h.end <= k.start || h.start >= k.end))) continue;
    kept.push(h);
  }
  kept.sort((a, b) => a.start - b.start);
  return kept;
}

/* ------------------------------------------------------------------ */
/*  Segment model                                                        */
/* ------------------------------------------------------------------ */

type ColorRegionParsed = { start: number; end: number; innerStart: number; innerEnd: number; order: number };

type Segment =
  | { kind: "text"; text: string }
  | { kind: "note"; id: string | undefined; text: string; order: number }
  | { kind: "wiki"; text: string; inner: string; start: number; order: number }
  | { kind: "color"; inner: string; colorId: string | undefined; start: number; order: number }
  | { kind: "auto-mention"; text: string; start: number; target: MentionTarget };

type ColorRegion = { start: number; end: number; innerStart: number; innerEnd: number; order: number };

function parseSegments(
  value: string,
  lookupNoteByOrder: ((order: number) => string | undefined) | undefined,
  lookupWikiByOrder: ((order: number) => string | undefined) | undefined,
  lookupColorByOrder: ((order: number) => string | undefined) | undefined,
  mentionScanFn: MentionScanFn | null | undefined,
  colorRanges: { start: number; end: number; order: number }[] = []
): Segment[] {
  const explicitHits = collectHits(value);
  const colorRegions: ColorRegion[] = colorRanges.map((cr) => ({
    start: cr.start,
    end: cr.end,
    innerStart: cr.start,
    innerEnd: cr.end,
    order: cr.order,
  }));

  // Auto-mention hits — only in plain-text gaps between explicit markers
  let autoHits: MentionHit[] = [];
  if (mentionScanFn) {
    const raw = mentionScanFn(value);
    autoHits = raw.filter((ah) => {
      // Skip if overlapping with an explicit note/wiki marker
      if (explicitHits.some((eh) => ah.start < eh.end && ah.end > eh.start)) return false;
      // Skip if immediately followed by U+2001 — already permanently linked ("Keşan🔗")
      if (value[ah.end] === WIKI_MARKER_CHAR) return false;
      return true;
    });
  }

  type Combined =
    | { kind: "hit"; start: number; h: Hit }
    | { kind: "color"; start: number; r: ColorRegion }
    | { kind: "mention"; start: number; h: MentionHit };

  const combined: Combined[] = [
    ...explicitHits.map((h) => ({ kind: "hit" as const, start: h.start, h })),
    ...colorRegions.map((r) => ({ kind: "color" as const, start: r.start, r })),
    ...autoHits.map((h) => ({ kind: "mention" as const, start: h.start, h })),
  ].sort((a, b) => a.start - b.start);

  const kept: Combined[] = [];
  for (const item of combined) {
    const end =
      item.kind === "hit" ? item.h.end : item.kind === "color" ? item.r.end : item.h.end;
    const start = item.start;
    if (kept.some((k) => {
      const kEnd = k.kind === "hit" ? k.h.end : k.kind === "color" ? k.r.end : k.h.end;
      return !(end <= k.start || start >= kEnd);
    })) {
      continue;
    }
    kept.push(item);
  }

  const out: Segment[] = [];
  let pos = 0;
  for (const item of kept) {
    if (item.start > pos) out.push({ kind: "text", text: value.slice(pos, item.start) });

    if (item.kind === "hit") {
      const eh = item.h;
      if (eh.kind === "note") {
        out.push({ kind: "note", id: lookupNoteByOrder?.(eh.order), text: eh.token, order: eh.order });
      } else {
        const inner = eh.inner !== "" ? eh.inner : (lookupWikiByOrder?.(eh.order) ?? "");
        out.push({ kind: "wiki", text: eh.token, inner, start: eh.start, order: eh.order });
      }
      pos = eh.end;
    } else if (item.kind === "color") {
      const r = item.r;
      out.push({
        kind: "color",
        inner: value.slice(r.innerStart, r.innerEnd),
        colorId: lookupColorByOrder?.(r.order),
        start: r.start,
        order: r.order,
      });
      pos = r.end;
    } else {
      const ah = item.h;
      out.push({ kind: "auto-mention", text: ah.matchedText, start: ah.start, target: ah.target });
      pos = ah.end;
    }
  }
  if (pos < value.length) out.push({ kind: "text", text: value.slice(pos) });
  return out;
}

function segmentSourceLength(_value: string, segment: Segment): number {
  switch (segment.kind) {
    case "text":
      return segment.text.length;
    case "color":
      return segment.inner.length;
    case "note":
    case "wiki":
      return segment.text.length;
    case "auto-mention":
      return segment.text.length;
  }
}

/* ------------------------------------------------------------------ */
/*  Public types                                                         */
/* ------------------------------------------------------------------ */

/** Payload emitted when the user taps a wiki pill (either U+2001 or legacy [[]]). */
export type WikiLinkHitPayload = {
  /** Resolved entity title */
  inner: string;
  /** Start of the token/marker in the textarea text */
  start: number;
  /** End of the token/marker */
  end: number;
  /** Ordinal index of this wiki marker (for sidecar detach). -1 for auto-mentions. */
  order: number;
  /** True when this is a legacy [[title]] still in the text (not yet migrated) */
  isLegacy: boolean;
  /**
   * True when this hit was detected automatically (not yet persisted as U+2001).
   * The underlying text is plain text that matches an entity name/alias.
   */
  isAutoMention?: boolean;
  /**
   * For auto-mentions: the resolved entity reference (ID + type + collectionId).
   * Using the direct entity ID for navigation is more reliable than a title re-lookup,
   * which can fail on case/alias mismatches.
   */
  resolvedTarget?: {
    id: string;
    type: string;
    collectionId?: string;
  };
};

export interface HighlightedTextareaProps
  extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "ref" | "value" | "onChange"> {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  textareaClassName?: string;
  /** Min-height Tailwind class, e.g. `"min-h-[55vh]"`. */
  minHeight?: string;
  inputRef?: React.Ref<HTMLTextAreaElement>;
  /** Called when the user taps a note-marker pill. */
  onMarkerClick?: (id: string) => void;
  /** Resolve the N-th note marker (0-indexed) to a note entity id. */
  lookupByOrder?: (order: number) => string | undefined;
  /** Resolve the N-th wiki marker (0-indexed) to an entity title. */
  lookupWikiByOrder?: (order: number) => string | undefined;
  /** Resolve the N-th color span (0-indexed) to a color id (red, blue, …). */
  lookupColorByOrder?: (order: number) => string | undefined;
  /** Renk aralıkları — textarea'da karakter yok; overlay bu aralıkları renklendirir. Sıralı. */
  colorRanges?: { start: number; end: number; order: number }[];
  /** Called when the user taps a wiki pill. */
  onWikiLinkActivate?: (
    payload: WikiLinkHitPayload,
    sourceEvent: React.MouseEvent<HTMLSpanElement> | React.KeyboardEvent<HTMLSpanElement>
  ) => void;
  /**
   * Pre-built scanner for auto-mention detection.
   * When provided, plain-text segments are scanned and matching spans are
   * rendered with a dotted colored underline in the overlay.
   */
  mentionScanFn?: MentionScanFn | null;
  /** Called when the user clicks an auto-mention span. Same contract as onWikiLinkActivate. */
  onAutoMentionActivate?: (
    payload: WikiLinkHitPayload,
    sourceEvent: React.MouseEvent<HTMLSpanElement> | React.KeyboardEvent<HTMLSpanElement>
  ) => void;
  /** Boşken imleç yanında gösterilen kısa yazma ipucu (overlay — textarea placeholder görünmez). */
  writingHint?: string;
  /**
   * Biçimlendirme sonrası overlay imlecini anında senkronize et.
   * React controlled textarea seçimi bir kare gecikir → yıldızlar takılı kalır.
   */
  overlaySelectionRef?: React.MutableRefObject<{ start: number; end: number } | null>;
}

function lineIndexAt(value: string, pos: number): number {
  if (pos <= 0) return 0;
  return value.slice(0, pos).split("\n").length - 1;
}

type PixelRect = { top: number; left: number; width: number; height: number };

function syncMirrorStyles(ta: HTMLTextAreaElement, mirror: HTMLDivElement) {
  const cs = window.getComputedStyle(ta);
  mirror.style.width = `${ta.clientWidth}px`;
  mirror.style.font = cs.font;
  mirror.style.fontSize = cs.fontSize;
  mirror.style.fontWeight = cs.fontWeight;
  mirror.style.fontFamily = cs.fontFamily;
  mirror.style.lineHeight = cs.lineHeight;
  mirror.style.letterSpacing = cs.letterSpacing;
  mirror.style.padding = cs.padding;
  mirror.style.border = cs.border;
  mirror.style.boxSizing = cs.boxSizing;
  mirror.style.whiteSpace = "pre-wrap";
  mirror.style.wordBreak = "break-word";
  mirror.style.overflowWrap = cs.overflowWrap;
}

/** getBoundingClientRect → overlay içi koordinat (scroll + visualViewport uyumlu). */
function clientRectToOverlay(
  rect: DOMRect,
  overlay: HTMLDivElement
): { top: number; left: number; width: number; height: number } {
  const box = overlay.getBoundingClientRect();
  return {
    top: rect.top - box.top + overlay.scrollTop,
    left: rect.left - box.left + overlay.scrollLeft,
    width: rect.width,
    height: rect.height,
  };
}

/** Seçim aralığı → çok satırlı dikdörtgenler (native selection gibi). */
function measureSelectionRects(
  ta: HTMLTextAreaElement,
  mirror: HTMLDivElement,
  overlay: HTMLDivElement,
  start: number,
  end: number
): PixelRect[] {
  if (start >= end) return [];
  syncMirrorStyles(ta, mirror);

  const before = ta.value.slice(0, start);
  const selected = ta.value.slice(start, end);
  const after = ta.value.slice(end);

  mirror.replaceChildren();
  mirror.append(document.createTextNode(before));
  const selSpan = document.createElement("span");
  selSpan.textContent = selected || "\u200b";
  mirror.appendChild(selSpan);
  if (after) mirror.append(document.createTextNode(after));

  const rects: PixelRect[] = [];
  for (const r of Array.from(selSpan.getClientRects())) {
    const p = clientRectToOverlay(r, overlay);
    rects.push(p);
  }
  return rects;
}

function useCoarsePointer() {
  const [coarse, setCoarse] = React.useState(false);
  React.useEffect(() => {
    const mq = window.matchMedia("(pointer: coarse)");
    const apply = () => setCoarse(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
  return coarse;
}

function resolveOverlayCursor(
  value: string,
  focused: boolean,
  ta: HTMLTextAreaElement | null,
  pendingRef: React.MutableRefObject<{ start: number; end: number } | null> | undefined,
  fallback: { start: number; end: number }
): OverlayCursor {
  if (!focused) {
    return { start: fallback.start, end: fallback.end, focused: false, activeLine: 0 };
  }
  const pending = pendingRef?.current;
  if (pending) {
    return {
      start: pending.start,
      end: pending.end,
      focused: true,
      activeLine: lineIndexAt(value, pending.start),
    };
  }
  if (ta) {
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? 0;
    return { start, end, focused: true, activeLine: lineIndexAt(value, start) };
  }
  return {
    start: fallback.start,
    end: fallback.end,
    focused: true,
    activeLine: lineIndexAt(value, fallback.start),
  };
}

/* ------------------------------------------------------------------ */
/*  Component                                                            */
/* ------------------------------------------------------------------ */

export const HighlightedTextarea = React.forwardRef<HTMLTextAreaElement, HighlightedTextareaProps>(
  function HighlightedTextarea(
    {
      value,
      onChange,
      onScroll,
      onClick,
      onKeyDown,
      placeholder,
      textareaClassName,
      className,
      minHeight = "min-h-[260px]",
      inputRef,
      spellCheck = true,
      onMarkerClick,
      lookupByOrder,
      lookupWikiByOrder,
      lookupColorByOrder,
      colorRanges = [],
      onWikiLinkActivate,
      mentionScanFn,
      onAutoMentionActivate,
      writingHint = "Yazmaya başla…",
      overlaySelectionRef,
      ...rest
    },
    ref
  ) {
    const overlayRef = React.useRef<HTMLDivElement | null>(null);
    const taRef = React.useRef<HTMLTextAreaElement | null>(null);
    const mirrorRef = React.useRef<HTMLDivElement | null>(null);
    const [cursorRange, setCursorRange] = React.useState({ start: 0, end: 0 });
    const [focused, setFocused] = React.useState(false);
    const [selectionRects, setSelectionRects] = React.useState<PixelRect[]>([]);
    const coarsePointer = useCoarsePointer();

    const isEmpty = value.length === 0;
    const hasSelection =
      !coarsePointer && focused && cursorRange.start !== cursorRange.end;

    const segments = React.useMemo(
      () => parseSegments(value, lookupByOrder, lookupWikiByOrder, lookupColorByOrder, mentionScanFn, colorRanges),
      [value, lookupByOrder, lookupWikiByOrder, lookupColorByOrder, mentionScanFn, colorRanges]
    );

    const syncSelection = React.useCallback(() => {
      const t = taRef.current;
      if (!t) return;
      const start = t.selectionStart ?? 0;
      const end = t.selectionEnd ?? 0;
      setCursorRange({ start, end });
    }, []);

    const overlayCursor = resolveOverlayCursor(
      value,
      focused,
      taRef.current,
      overlaySelectionRef,
      cursorRange
    );

    React.useLayoutEffect(() => {
      syncSelection();
    }, [value, syncSelection]);

    /** Biçimlendirme sonrası tek kare pending seçim — sonra textarea gerçeğine dön */
    React.useLayoutEffect(() => {
      if (!overlaySelectionRef?.current) return;
      const id = requestAnimationFrame(() => {
        if (overlaySelectionRef) overlaySelectionRef.current = null;
      });
      return () => cancelAnimationFrame(id);
    }, [value, overlaySelectionRef]);

    const segmentsWithOffset = React.useMemo(() => {
      let pos = 0;
      return segments.map((segment) => {
        const start = pos;
        pos += segmentSourceLength(value, segment);
        return { segment, start };
      });
    }, [segments, value]);

    const measureOverlay = React.useCallback(() => {
      const ta = taRef.current;
      const mirror = mirrorRef.current;
      const overlay = overlayRef.current;
      if (!ta || !mirror || !overlay || !focused || rest.readOnly) {
        setSelectionRects([]);
        return;
      }

      const start = ta.selectionStart ?? 0;
      const end = ta.selectionEnd ?? 0;

      if (!coarsePointer && start !== end) {
        setSelectionRects(measureSelectionRects(ta, mirror, overlay, start, end));
      } else {
        setSelectionRects([]);
      }
    }, [focused, value, rest.readOnly, coarsePointer]);

    React.useImperativeHandle(
      inputRef as React.MutableRefObject<HTMLTextAreaElement | null>,
      () => taRef.current as HTMLTextAreaElement
    );

    const syncScroll = React.useCallback(() => {
      const o = overlayRef.current;
      const t = taRef.current;
      if (o && t) {
        o.scrollTop = t.scrollTop;
        o.scrollLeft = t.scrollLeft;
      }
    }, []);

    React.useEffect(() => {
      requestAnimationFrame(syncScroll);
    }, [value, syncScroll]);

    React.useEffect(() => {
      syncSelection();
      measureOverlay();
    }, [value, syncSelection, measureOverlay]);

    React.useEffect(() => {
      if (focused) requestAnimationFrame(measureOverlay);
    }, [focused, measureOverlay]);

    React.useEffect(() => {
      if (!focused) return;
      const onSel = () => {
        const ta = taRef.current;
        if (document.activeElement !== ta) return;
        syncSelection();
        measureOverlay();
      };
      document.addEventListener("selectionchange", onSel);
      return () => document.removeEventListener("selectionchange", onSel);
    }, [focused, measureOverlay, syncSelection]);

    /** Klavye / visualViewport kayınca seçim kutularını yeniden hizala (mobil) */
    React.useEffect(() => {
      if (!focused) return;
      const vv = window.visualViewport;
      const remeasure = () => requestAnimationFrame(measureOverlay);
      vv?.addEventListener("resize", remeasure);
      vv?.addEventListener("scroll", remeasure);
      window.addEventListener("scroll", remeasure, { passive: true });
      return () => {
        vv?.removeEventListener("resize", remeasure);
        vv?.removeEventListener("scroll", remeasure);
        window.removeEventListener("scroll", remeasure);
      };
    }, [focused, measureOverlay]);

    const sharedText =
      "font-serif text-[1.05rem] leading-[1.8] whitespace-pre-wrap break-words tracking-normal text-editor-ink";

    const focusTextarea = React.useCallback(() => {
      const ta = taRef.current;
      if (!ta || rest.readOnly) return;
      try {
        ta.focus({ preventScroll: false });
        if (ta.selectionStart === ta.selectionEnd) {
          const p = ta.selectionStart ?? 0;
          ta.setSelectionRange(p, p);
        }
      } catch {
        ta.focus();
      }
    }, [rest.readOnly]);

    /** Mobilde overlay üstte; dokunuş bazen textarea'ya düşmez — alana basınca odakla */
    const handleEditorPointerDown = React.useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        if (rest.readOnly) return;
        const ta = taRef.current;
        if (!ta) return;
        const target = e.target as HTMLElement;
        if (ta === target || ta.contains(target)) return;
        if (target.closest(".note-marker, .wiki-marker, .auto-mention")) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;
        focusTextarea();
      },
      [rest.readOnly, focusTextarea]
    );

    return (
      <div
        className={cn("editor-stack-stable relative flex w-full min-h-0 flex-col", minHeight, className)}
        onPointerDown={handleEditorPointerDown}
      >
        {/* Mirror — imleç konumu ölçümü */}
        <div
          ref={mirrorRef}
          aria-hidden
          className={cn(
            "pointer-events-none invisible absolute left-0 top-0 -z-10 overflow-visible",
            sharedText
          )}
        />
        {/* Visual overlay — textarea ile aynı zemin; şeffaf katman sızıntı yapmasın */}
        <div
          ref={overlayRef}
          aria-hidden="true"
          className={cn(
            "pointer-events-none select-none absolute inset-0 overflow-hidden z-[2]",
            "bg-transparent text-editor-ink p-0 m-0 border-0",
            "[scrollbar-gutter:stable]",
            sharedText
          )}
        >
          <div className="editor-overlay-body relative min-h-full">
            {hasSelection &&
              selectionRects.map((r, i) => (
                <div
                  key={`sel-${i}`}
                  className="editor-selection-layer"
                  style={{
                    top: r.top,
                    left: r.left,
                    width: r.width,
                    height: r.height,
                  }}
                />
              ))}
            {isEmpty ? (
              <div className="editor-writing-prompt">
                {!focused && <span className="editor-writing-caret" aria-hidden />}
                <span className="editor-writing-hint">{writingHint}</span>
              </div>
            ) : (
              segmentsWithOffset.map(({ segment: s, start: segStart }, i) => {
              if (s.kind === "note") {
                const noteId = s.id;
                const canOpen = !!(onMarkerClick && noteId);
                return (
                  <span
                    key={`n-${s.order}`}
                    className="note-marker note-marker--inline pointer-events-auto"
                    data-note-id={noteId ?? ""}
                    data-marker-order={s.order}
                    role={canOpen ? "button" : undefined}
                    tabIndex={canOpen ? 0 : undefined}
                    aria-label={canOpen ? "İliştirilmiş notu aç" : undefined}
                    title={canOpen ? "Notu düzenle" : noteId ? undefined : "Not eşlemesi yükleniyor…"}
                    onMouseDown={canOpen ? (ev) => { ev.preventDefault(); ev.stopPropagation(); } : undefined}
                    onClick={canOpen ? (ev) => { ev.preventDefault(); ev.stopPropagation(); onMarkerClick(noteId); } : undefined}
                    onKeyDown={canOpen ? (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); onMarkerClick(noteId); } } : undefined}
                  >
                    {s.text}
                  </span>
                );
              }

              if (s.kind === "color") {
                const hex = hexFromColorId(s.colorId ?? "");
                return (
                  <span
                    key={`col-${s.order}`}
                    className="editor-md-colored"
                    style={hex ? { color: hex } : undefined}
                  >
                    {s.inner}
                  </span>
                );
              }

              if (s.kind === "wiki") {
                const payload: WikiLinkHitPayload = {
                  inner: s.inner,
                  start: s.start,
                  end: s.start + s.text.length,
                  order: s.order,
                  isLegacy: s.text !== WIKI_MARKER_CHAR,
                };
                const canActivate = !!onWikiLinkActivate;
                return (
                  <span
                    key={`w-${s.start}`}
                    className="wiki-marker wiki-marker--inline pointer-events-auto"
                    title={s.inner ? `Bağlantı: ${s.inner}` : "Bağlantı"}
                    aria-label={s.inner ? `Bağlantı: ${s.inner}` : "Wiki bağlantısı"}
                    role={canActivate ? "button" : undefined}
                    tabIndex={canActivate ? 0 : undefined}
                    onMouseDown={canActivate ? (ev) => { ev.preventDefault(); ev.stopPropagation(); } : undefined}
                    onClick={canActivate ? (ev) => { ev.preventDefault(); ev.stopPropagation(); onWikiLinkActivate(payload, ev); } : undefined}
                    onKeyDown={canActivate ? (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); onWikiLinkActivate(payload, ev); } } : undefined}
                  >
                    {s.text}
                  </span>
                );
              }

              if (s.kind === "auto-mention") {
                const canActivate = !!onAutoMentionActivate;
                const payload: WikiLinkHitPayload = {
                  inner: s.target.title,
                  start: s.start,
                  end: s.start + s.text.length,
                  order: -1,
                  isLegacy: false,
                  isAutoMention: true,
                  resolvedTarget: {
                    id: s.target.id,
                    type: s.target.type,
                    collectionId: s.target.collectionId,
                  },
                };
                return (
                  <span
                    key={`am-${s.start}`}
                    className="auto-mention pointer-events-auto"
                    style={{ "--mention-color": s.target.colorVar } as React.CSSProperties}
                    title={
                      s.target.title !== s.text
                        ? `${s.target.title} (${s.text})`
                        : s.target.title
                    }
                    role={canActivate ? "button" : undefined}
                    tabIndex={canActivate ? 0 : undefined}
                    onMouseDown={canActivate ? (ev) => { ev.preventDefault(); ev.stopPropagation(); } : undefined}
                    onClick={canActivate ? (ev) => { ev.preventDefault(); ev.stopPropagation(); onAutoMentionActivate(payload, ev); } : undefined}
                    onKeyDown={canActivate ? (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); onAutoMentionActivate(payload, ev); } } : undefined}
                  >
                    {s.text}
                  </span>
                );
              }

              return (
                <React.Fragment key={`t-${i}`}>
                  {renderOverlayMarkdown(
                    s.text,
                    `t-${i}`,
                    segStart,
                    lineIndexAtOffset(value, segStart),
                    overlayCursor
                  )}
                </React.Fragment>
              );
            })
            )}
            {value.endsWith("\n") && <span>&nbsp;</span>}
          </div>
        </div>

        {/* Real textarea — transparent text; görünür imleç overlay'de */}
        <textarea
          {...rest}
          ref={(node) => {
            taRef.current = node;
            if (typeof ref === "function") ref(node);
            else if (ref) (ref as React.MutableRefObject<HTMLTextAreaElement | null>).current = node;
          }}
          value={value}
          onChange={(e) => {
            onChange(e);
            requestAnimationFrame(() => {
              syncSelection();
              measureOverlay();
            });
          }}
          onScroll={(e) => {
            syncScroll();
            measureOverlay();
            onScroll?.(e);
          }}
          onClick={(e) => {
            syncSelection();
            measureOverlay();
            onClick?.(e);
          }}
          onMouseUp={() => {
            syncSelection();
            measureOverlay();
          }}
          onTouchStart={() => {
            focusTextarea();
          }}
          onTouchEnd={() => {
            requestAnimationFrame(() => {
              syncSelection();
              measureOverlay();
            });
          }}
          onKeyUp={(e) => {
            syncSelection();
            measureOverlay();
            rest.onKeyUp?.(e);
          }}
          onSelect={() => {
            if (overlaySelectionRef) overlaySelectionRef.current = null;
            syncSelection();
            measureOverlay();
          }}
          onFocus={(e) => {
            setFocused(true);
            requestAnimationFrame(() => {
              syncSelection();
              measureOverlay();
            });
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            setSelectionRects([]);
            rest.onBlur?.(e);
          }}
          onKeyDown={onKeyDown}
          aria-label={placeholder || writingHint}
          placeholder=""
          spellCheck={spellCheck}
          className={cn(
            "relative z-[1] w-full min-h-0 flex-1 basis-0 bg-transparent outline-none resize-none",
            "p-0 m-0 border-0 touch-manipulation",
            "editor-textarea-ghost",
            "placeholder:text-muted-foreground/60",
            "selection:bg-primary/35",
            "[scrollbar-gutter:stable] overscroll-y-contain",
            "[-webkit-user-select:text] [user-select:text]",
            rest.readOnly && "cursor-default select-text",
            sharedText,
            textareaClassName
          )}
          inputMode="text"
          enterKeyHint="enter"
          autoComplete="off"
          autoCorrect="on"
        />
      </div>
    );
  }
);
