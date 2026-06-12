import { type Range } from "@codemirror/state";
import {
  Decoration,
  DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import { MARKER_CHAR } from "@/lib/inline-notes";
import { WIKI_MARKER_CHAR } from "@/lib/inline-links";
import { hexFromColorId } from "@/lib/editor-text-colors";
import type { MentionScanFn } from "@/lib/smart-links";

/**
 * Sıralı sidecar'dan bir öğeyi döndüren fonksiyon.
 */
export type OrderReader = (n: number) => string | undefined;

export interface AtlasMarkerOptions {
  /** `chapter.fields.inlineNoteOrder`'dan noteId çözümleyici */
  lookupByOrder?: OrderReader;
  /** `chapter.fields.inlineWikiOrder`'dan başlık çözümleyici */
  lookupWikiByOrder?: OrderReader;
  /** Renk aralıkları (textarea'da karakter yok) */
  colorRanges?: { start: number; end: number; order: number }[];
  /** `chapter.fields.inlineColorOrder`'dan renk ID çözümleyici */
  lookupColorByOrder?: OrderReader;
  /** Auto-mention tarayıcı */
  mentionScanFn?: MentionScanFn | null;
  /** Tıklandığında tetiklenecek callback'ler */
  onMarkerClick?: (noteId: string) => void;
  onWikiLinkActivate?: (hit: { start: number; end: number; text: string }) => void;
  onAutoMentionActivate?: (hit: { start: number; end: number; text: string }) => void;
}

class AtlasMarkersPlugin {
  decorations: DecorationSet;

  constructor(view: EditorView, opts: AtlasMarkerOptions) {
    this.decorations = buildDecorations(view, opts);
  }

  update(update: ViewUpdate, opts: AtlasMarkerOptions) {
    if (update.docChanged || update.viewportChanged || update.selectionSet) {
      this.decorations = buildDecorations(update.view, opts);
    }
  }
}

function buildDecorations(view: EditorView, opts: AtlasMarkerOptions): DecorationSet {
  const decorations: Range<Decoration>[] = [];
  const doc = view.state.doc.toString();

  // Note markers: U+2003
  if (opts.lookupByOrder) {
    let noteOrder = 0;
    for (let i = 0; i < doc.length; i++) {
      if (doc[i] === MARKER_CHAR) {
        const noteId = opts.lookupByOrder(noteOrder);
        if (noteId) {
          decorations.push(
            Decoration.replace({
              widget: new NoteMarkerWidget(noteId, opts.onMarkerClick),
            }).range(i, i + 1)
          );
        }
        noteOrder++;
      }
    }
  }

  // Wiki markers: U+2001
  if (opts.lookupWikiByOrder) {
    let wikiOrder = 0;
    for (let i = 0; i < doc.length; i++) {
      if (doc[i] === WIKI_MARKER_CHAR) {
        const title = opts.lookupWikiByOrder(wikiOrder);
        if (title) {
          decorations.push(
            Decoration.replace({
              widget: new WikiMarkerWidget(title, opts.onWikiLinkActivate ? () => {
                opts.onWikiLinkActivate?.({ start: i, end: i + 1, text: title });
              } : undefined),
            }).range(i, i + 1)
          );
        }
        wikiOrder++;
      }
    }
  }

  // Auto-mention underlines
  if (opts.mentionScanFn) {
    const hits = opts.mentionScanFn(doc);
    for (const h of hits) {
      // Skip if followed by WIKI_MARKER_CHAR (already linked)
      if (doc[h.end] === WIKI_MARKER_CHAR) continue;
      decorations.push(
        Decoration.mark({
          class: "cm-auto-mention",
          attributes: {
            "data-start": String(h.start),
            "data-end": String(h.end),
            "data-text": h.matchedText,
          },
        }).range(h.start, h.end)
      );
    }
  }

  // Color ranges — textarea'da karakter yok, sidecar'dan oku
  if (opts.colorRanges && opts.lookupColorByOrder) {
    for (const r of opts.colorRanges) {
      const colorId = opts.lookupColorByOrder(r.order);
      const hex = colorId ? hexFromColorId(colorId) : "";
      if (hex && r.start >= 0 && r.end <= doc.length && r.start < r.end) {
        decorations.push(
          Decoration.mark({
            attributes: { style: `color:${hex}` },
          }).range(r.start, r.end)
        );
      }
    }
  }

  return Decoration.set(decorations.sort((a, b) => a.from - b.from), true);
}

/**
 * Note marker widget — tıklanabilir bir renkli pill gösterir.
 */
class NoteMarkerWidget {
  readonly noteId: string;
  private onClick: ((noteId: string) => void) | undefined;

  constructor(noteId: string, onClick?: (noteId: string) => void) {
    this.noteId = noteId;
    this.onClick = onClick;
  }

  eq(other: import("@codemirror/view").WidgetType): boolean {
    return other instanceof NoteMarkerWidget && other.noteId === this.noteId;
  }

  toDOM(): HTMLElement {
    const span = document.createElement("span");
    span.className = "inline-note-marker inline-note-marker--in-editor";
    span.setAttribute("data-note-id", this.noteId);
    span.textContent = "N";
    span.contentEditable = "false";
    if (this.onClick) {
      span.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.onClick!(this.noteId);
      });
    }
    return span;
  }

  ignoreEvent(): boolean {
    return false;
  }

  updateDOM(): boolean {
    return false;
  }

  get estimatedHeight(): number {
    return -1;
  }

  coordsAt(): null {
    return null;
  }

  get lineBreaks(): number {
    return 0;
  }

  destroy(): void {
    // nothing to clean up
  }
}

/**
 * Wiki marker widget — tıklanabilir mavi bağlantı.
 */
class WikiMarkerWidget {
  readonly title: string;
  private onClick: (() => void) | undefined;

  constructor(title: string, onClick?: () => void) {
    this.title = title;
    this.onClick = onClick;
  }

  eq(other: import("@codemirror/view").WidgetType): boolean {
    return other instanceof WikiMarkerWidget && other.title === this.title;
  }

  toDOM(): HTMLElement {
    const span = document.createElement("span");
    span.className = "inline-wiki-marker";
    span.textContent = `🔗${this.title}`;
    span.contentEditable = "false";
    if (this.onClick) {
      span.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.onClick!();
      });
    }
    return span;
  }

  ignoreEvent(): boolean {
    return false;
  }

  updateDOM(): boolean {
    return false;
  }

  get estimatedHeight(): number {
    return -1;
  }

  coordsAt(): null {
    return null;
  }

  get lineBreaks(): number {
    return 0;
  }

  destroy(): void {
    // nothing to clean up
  }
}

/**
 * CM extension: note, wiki, color, auto-mention marker decorations.
 */
export function atlasMarkersPlugin(opts: AtlasMarkerOptions) {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = buildDecorations(view, opts);
      }
      update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged || update.selectionSet) {
          this.decorations = buildDecorations(update.view, opts);
        }
      }
    },
    { decorations: (v) => v.decorations }
  );
}
