import { syntaxTree } from "@codemirror/language";
import { type Range } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { checkUpdateAction } from "codemirror-live-markdown";

/** ==vurgu== metin stili */
export function obsidianHighlightPlugin() {
  return ViewPlugin.fromClass(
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
}

function build(view: EditorView): DecorationSet {
  const decorations: Range<Decoration>[] = [];

  syntaxTree(view.state).iterate({
    enter: (node) => {
      if (node.name === "Highlight") {
        decorations.push(Decoration.mark({ class: "cm-highlight" }).range(node.from, node.to));
      }
    },
  });

  return Decoration.set(decorations, true);
}
