"use client";

import * as React from "react";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap, drawSelection } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import {
  collapseOnSelectionFacet,
  editorTheme,
  markdownStylePlugin,
  mouseSelectingField,
  setMouseSelecting,
} from "codemirror-live-markdown";
import { atlasLivePreviewPlugin } from "@/lib/cm-atlas-live-preview";
import { obsidianHighlightPlugin } from "@/lib/cm-obsidian-highlight";
import { atlasMarkersPlugin, type AtlasMarkerOptions } from "@/lib/cm-atlas-markers";
import type { MentionScanFn } from "@/lib/smart-links";
import { Highlight } from "@/lib/lezer-highlight";
import { cn } from "@/lib/utils";

/** Textarea ile uyumlu — markdown-editor mevcut ref API'si */
export type TextareaLikeHandle = {
  focus: (options?: FocusOptions) => void;
  readonly selectionStart: number;
  readonly selectionEnd: number;
  setSelectionRange: (start: number, end: number) => void;
};

export interface CodemirrorMarkdownEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  writingHint?: string;
  className?: string;
  textareaClassName?: string;
  minHeight?: string;
  spellCheck?: boolean;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onFocus?: (e: FocusEvent) => void;
  onBlur?: (e: FocusEvent) => void;
  readOnly?: boolean;
  /** Note marker sidecar çözümleyici */
  lookupByOrder?: (n: number) => string | undefined;
  /** Wiki marker sidecar çözümleyici */
  lookupWikiByOrder?: (n: number) => string | undefined;
  /** Renk aralıkları (textarea'da karakter yok) */
  colorRanges?: { start: number; end: number; order: number }[];
  /** Renk sidecar çözümleyici */
  lookupColorByOrder?: (n: number) => string | undefined;
  /** Auto-mention tarayıcı */
  mentionScanFn?: MentionScanFn | null;
  /** Marker tıklama callback'leri */
  onMarkerClick?: (noteId: string) => void;
  onWikiLinkActivate?: (hit: { start: number; end: number; text: string }) => void;
  onAutoMentionActivate?: (hit: { start: number; end: number; text: string }) => void;
}

function buildExtensions(
  onDocChange: (v: string) => void,
  onFocusChange: (focused: boolean) => void,
  onViewUpdate: () => void,
  onKeyDown: ((e: React.KeyboardEvent<HTMLTextAreaElement>) => void) | undefined,
  onFocus: ((e: FocusEvent) => void) | undefined,
  onBlur: ((e: FocusEvent) => void) | undefined,
  readOnly: boolean | undefined,
  markerOptions: Partial<AtlasMarkerOptions>
): Extension[] {
  return [
    history(),
    keymap.of([...defaultKeymap, ...historyKeymap]),
    markdown({ base: markdownLanguage, extensions: [Highlight] }),
    EditorView.lineWrapping,
    collapseOnSelectionFacet.of(true),
    mouseSelectingField,
    drawSelection({ cursorBlinkRate: 1200 }),
    atlasLivePreviewPlugin,
    markdownStylePlugin,
    obsidianHighlightPlugin(),
    editorTheme,
    EditorView.theme({
      "&": { height: "100%", backgroundColor: "transparent" },
      ".cm-scroller": { overflow: "auto", fontFamily: "var(--font-serif)" },
      ".cm-line": { padding: "0", lineHeight: "1.8", fontSize: "1.05rem" },
      ".cm-cursor, .cm-cursor-primary, .cm-cursor-secondary": {
        borderLeftWidth: "2px",
        borderLeftColor: "color-mix(in oklch, var(--primary) 78%, var(--foreground))",
      },
      ".cm-content": {
        padding: "0",
        caretColor: "transparent",
        WebkitUserSelect: "text",
        userSelect: "text",
      },
      ".cm-selectionBackground": {
        backgroundColor:
          "color-mix(in oklch, var(--muted-foreground) 52%, var(--primary) 10%) !important",
      },
      "&.cm-focused .cm-selectionBackground": {
        backgroundColor:
          "color-mix(in oklch, var(--muted-foreground) 58%, var(--primary) 14%) !important",
      },
    }),
    EditorView.updateListener.of((update) => {
      if (update.focusChanged) onFocusChange(update.view.hasFocus);
      if (update.docChanged) onDocChange(update.state.doc.toString());
      if (
        update.focusChanged ||
        update.selectionSet ||
        update.docChanged ||
        update.viewportChanged
      ) {
        onViewUpdate();
      }
    }),
    EditorView.domEventHandlers({
      focus: (event) => {
        onFocusChange(true);
        onFocus?.(event);
        return false;
      },
      blur: (event) => {
        onFocusChange(false);
        onBlur?.(event);
        return false;
      },
      keydown: (event) => {
        onKeyDown?.(event as unknown as React.KeyboardEvent<HTMLTextAreaElement>);
        return false;
      },
    }),
    EditorView.editable.of(!readOnly),
    atlasMarkersPlugin({
      lookupByOrder: markerOptions.lookupByOrder,
      lookupWikiByOrder: markerOptions.lookupWikiByOrder,
      colorRanges: markerOptions.colorRanges,
      lookupColorByOrder: markerOptions.lookupColorByOrder,
      mentionScanFn: markerOptions.mentionScanFn,
      onMarkerClick: markerOptions.onMarkerClick,
      onWikiLinkActivate: markerOptions.onWikiLinkActivate,
      onAutoMentionActivate: markerOptions.onAutoMentionActivate,
    }),
  ];
}

export const CodemirrorMarkdownEditor = React.forwardRef<
  TextareaLikeHandle,
  CodemirrorMarkdownEditorProps
>(function CodemirrorMarkdownEditor(
  {
    value,
    onChange,
    placeholder,
    writingHint,
    className,
    textareaClassName,
    minHeight = "min-h-[260px]",
    spellCheck = true,
    onKeyDown,
    onFocus,
    onBlur,
    readOnly,
    lookupByOrder,
    lookupWikiByOrder,
    colorRanges,
    lookupColorByOrder,
    mentionScanFn,
    onMarkerClick,
    onWikiLinkActivate,
    onAutoMentionActivate,
  },
  ref
) {
  const wrapRef = React.useRef<HTMLDivElement | null>(null);
  const hostRef = React.useRef<HTMLDivElement | null>(null);
  const viewRef = React.useRef<EditorView | null>(null);
  const onChangeRef = React.useRef(onChange);
  const onKeyDownRef = React.useRef(onKeyDown);
  const onFocusRef = React.useRef(onFocus);
  const onBlurRef = React.useRef(onBlur);
  const onFocusChangeRef = React.useRef<(f: boolean) => void>(() => {});
  const measureCaretRef = React.useRef<() => void>(() => {});
  const syncingRef = React.useRef(false);
  const [focused, setFocused] = React.useState(false);
  const [caretPx, setCaretPx] = React.useState<{ top: number; left: number } | null>(null);

  onChangeRef.current = onChange;
  onKeyDownRef.current = onKeyDown;
  onFocusRef.current = onFocus;
  onBlurRef.current = onBlur;
  onFocusChangeRef.current = setFocused;

  const hint = writingHint ?? placeholder ?? "Yazmaya başla…";
  const isEmpty = value.length === 0;

  const measureCaret = React.useCallback(() => {
    const view = viewRef.current;
    const wrap = wrapRef.current;
    if (!view || !wrap || view.state.doc.length > 0 || !view.hasFocus) {
      setCaretPx(null);
      return;
    }
    const pos = view.state.selection.main.head;
    const coords = view.coordsAtPos(pos);
    if (!coords) {
      setCaretPx(null);
      return;
    }
    const wrapBox = wrap.getBoundingClientRect();
    setCaretPx({
      top: coords.top - wrapBox.top + wrap.scrollTop,
      left: coords.left - wrapBox.left + wrap.scrollLeft,
    });
  }, []);

  const atlasMarkersOptions = React.useMemo(() => ({
    lookupByOrder,
    lookupWikiByOrder,
    colorRanges,
    lookupColorByOrder,
    mentionScanFn,
    onMarkerClick,
    onWikiLinkActivate,
    onAutoMentionActivate,
  }), [lookupByOrder, lookupWikiByOrder, colorRanges, lookupColorByOrder, mentionScanFn, onMarkerClick, onWikiLinkActivate, onAutoMentionActivate]);

  measureCaretRef.current = measureCaret;

  React.useEffect(() => {
    measureCaret();
  }, [focused, isEmpty, measureCaret]);

  const handleRef = React.useMemo<TextareaLikeHandle>(
    () => ({
      focus() {
        viewRef.current?.focus();
      },
      get selectionStart() {
        const view = viewRef.current;
        if (!view) return 0;
        const { from, to } = view.state.selection.main;
        return Math.min(from, to);
      },
      get selectionEnd() {
        const view = viewRef.current;
        if (!view) return 0;
        const { from, to } = view.state.selection.main;
        return Math.max(from, to);
      },
      setSelectionRange(start, end) {
        const view = viewRef.current;
        if (!view) return;
        view.dispatch({ selection: { anchor: start, head: end } });
        view.focus();
      },
    }),
    []
  );

  React.useImperativeHandle(ref, () => handleRef, [handleRef]);

  React.useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const view = new EditorView({
      state: EditorState.create({
        doc: value,
        extensions: buildExtensions(
          (v) => {
            if (syncingRef.current) return;
            onChangeRef.current(v);
          },
          (f) => onFocusChangeRef.current(f),
          () => measureCaretRef.current(),
          (e) => onKeyDownRef.current?.(e),
          (e) => onFocusRef.current?.(e),
          (e) => onBlurRef.current?.(e),
          readOnly,
          atlasMarkersOptions
        ),
      }),
      parent: host,
    });

    viewRef.current = view;

    const onMouseDown = () => view.dispatch({ effects: setMouseSelecting.of(true) });
    const onMouseUp = () => {
      requestAnimationFrame(() => {
        view.dispatch({ effects: setMouseSelecting.of(false) });
      });
    };
    view.contentDOM.addEventListener("mousedown", onMouseDown);
    document.addEventListener("mouseup", onMouseUp);

    return () => {
      view.contentDOM.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("mouseup", onMouseUp);
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount once
  }, []);

  React.useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const cur = view.state.doc.toString();
    if (cur === value) return;
    syncingRef.current = true;
    const sel = view.state.selection.main;
    view.dispatch({
      changes: { from: 0, to: cur.length, insert: value },
      selection: {
        anchor: Math.min(sel.anchor, value.length),
        head: Math.min(sel.head, value.length),
      },
    });
    syncingRef.current = false;
    requestAnimationFrame(() => measureCaretRef.current());
  }, [value]);

  React.useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.contentDOM.spellcheck = spellCheck;
  }, [spellCheck]);

  return (
    <div
      ref={wrapRef}
      className={cn(
        "cm-editor-atlas editor-stack-stable relative flex w-full min-h-0 flex-col bg-card",
        isEmpty && "cm-editor-atlas--empty",
        isEmpty && focused && "cm-editor-atlas--empty-focused",
        minHeight,
        className,
        textareaClassName
      )}
    >
      <div ref={hostRef} className="cm-editor-host min-h-0 flex-1 [&_.cm-editor]:h-full [&_.cm-editor]:outline-none" />
      {isEmpty && (
        <div className="cm-idle-overlay pointer-events-none absolute inset-0 z-[2] flex items-start font-serif text-[1.05rem] leading-[1.8]">
          <div
            className={cn(
              "editor-writing-prompt",
              focused && "editor-writing-prompt--focused"
            )}
            style={focused && caretPx ? { paddingLeft: caretPx.left + 3 } : undefined}
          >
            {!focused && <span className="editor-writing-caret" aria-hidden />}
            <span className="editor-writing-hint">{hint}</span>
          </div>
        </div>
      )}
      {isEmpty && focused && caretPx && (
        <div
          className="editor-live-caret"
          style={{ top: caretPx.top, left: caretPx.left }}
          aria-hidden
        />
      )}
    </div>
  );
});
