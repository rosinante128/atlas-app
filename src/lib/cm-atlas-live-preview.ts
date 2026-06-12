import { syntaxTree } from "@codemirror/language";
import { EditorState, type Range } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import {
  checkUpdateAction,
  collapseOnSelectionFacet,
  mouseSelectingField,
} from "codemirror-live-markdown";

/** Seçim işaretçisi yalnızca sözdizimi karakterlerinin İÇİNDE — sınırda değil (Obsidian). */
export function atlasShouldShowSource(state: EditorState, from: number, to: number): boolean {
  if (!state.facet(collapseOnSelectionFacet)) return false;
  if (state.field(mouseSelectingField, false)) return false;

  for (const range of state.selection.ranges) {
    if (range.from === range.to) {
      const pos = range.from;
      if (pos >= from && pos < to) return true;
    } else if (range.from < to && range.to > from) {
      return true;
    }
  }
  return false;
}

const SKIP_PARENT = new Set(["FencedCode", "CodeBlock"]);

function insideSkipped(node: { node: { parent: { name: string; parent: unknown } | null } }): boolean {
  let parent = node.node.parent;
  while (parent) {
    if (SKIP_PARENT.has(parent.name)) return true;
    parent = parent.parent as typeof parent;
  }
  return false;
}

const INLINE_MARKS = new Set([
  "EmphasisMark",
  "StrikethroughMark",
  "HighlightMark",
  "CodeMark",
]);

const BLOCK_MARKS = new Set(["HeaderMark", "ListMark", "QuoteMark"]);

/** codemirror-live-markdown livePreviewPlugin — düzeltilmiş kesişim + HighlightMark */
export const atlasLivePreviewPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = build(view);
    }

    update(update: ViewUpdate) {
      if (checkUpdateAction(update) === "rebuild") {
        this.decorations = build(update.view);
      }
    }
  },
  { decorations: (v) => v.decorations }
);

function build(view: EditorView): DecorationSet {
  const { state } = view;
  const decorations: Range<Decoration>[] = [];
  const activeLines = new Set<number>();
  const isDrag = state.field(mouseSelectingField, false);

  for (const range of state.selection.ranges) {
    const startLine = state.doc.lineAt(range.from).number;
    const endLine = state.doc.lineAt(range.to).number;
    for (let l = startLine; l <= endLine; l++) activeLines.add(l);
  }

  syntaxTree(state).iterate({
    enter: (node) => {
      if (INLINE_MARKS.has(node.name) || BLOCK_MARKS.has(node.name)) {
        if (insideSkipped(node)) return;

        if (node.name === "CodeMark") {
          const parent = node.node.parent;
          if (parent?.name === "InlineCode") {
            const text = state.doc.sliceString(parent.from, parent.to);
            if (text.startsWith("`$") && text.endsWith("$`")) return;
          }
        }

        if (BLOCK_MARKS.has(node.name)) {
          const lineNum = state.doc.lineAt(node.from).number;
          const show = activeLines.has(lineNum) && !isDrag;
          const cls = show ? "cm-formatting-block cm-formatting-block-visible" : "cm-formatting-block";
          decorations.push(Decoration.mark({ class: cls }).range(node.from, node.to));
          return;
        }

        if (node.from >= node.to) return;
        const show = atlasShouldShowSource(state, node.from, node.to);
        const cls =
          show && !isDrag
            ? "cm-formatting-inline cm-formatting-inline-visible"
            : "cm-formatting-inline";
        decorations.push(Decoration.mark({ class: cls }).range(node.from, node.to));
      }
    },
  });

  return Decoration.set(decorations.sort((a, b) => a.from - b.from), true);
}
