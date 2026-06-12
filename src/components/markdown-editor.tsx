"use client";
import * as React from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Bold,
  ChevronDown,
  Eye,
  ExternalLink,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pencil,
  Quote,
  Settings2,
  StickyNote,
  Unlink,
  Wand2,
  X,
  Zap,
  CheckSquare,
  Square,
} from "lucide-react";
import type { Collection } from "@/lib/types";
import { cn, countWords, readingMinutes } from "@/lib/utils";
import { Button } from "./ui/button";
import { renderMarkdown } from "@/lib/markdown";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { InlineNoteBadge } from "./inline-note-badge";
import { InlineNoteDialog } from "./inline-note-dialog";
import { EntityPickerDialog } from "./entity-picker-dialog";
import { CodemirrorMarkdownEditor, type TextareaLikeHandle } from "./codemirror-markdown-editor";
import { EditorFormatBar, useKeyboardInset } from "./selection-format-bar";
import type { WikiLinkHitPayload } from "./highlighted-textarea";
import { colorIdFromHex } from "@/lib/editor-text-colors";
import {
  createInlineNote,
  db,
  detachInlineNote,
  detachInlineWiki,
  insertInlineWiki,
  setInlineNoteOrder,
  setInlineWikiOrder,
} from "@/lib/db";
import {
  ANY_MARKER_REGEX,
  LEGACY_BRACKET_REGEX,
  LEGACY_PUA_REGEX,
  MARKER_CHAR,
  countMarkers,
  countMarkersBefore,
  findMarkerUnit,
  hasLegacyMarker,
} from "@/lib/inline-notes";
import {
  WIKI_MARKER_CHAR,
  WIKI_LEGACY_REGEX,
  countWikiMarkersBefore,
  findWikiMarkerUnit,
  hasLegacyWikiMarker,
} from "@/lib/inline-links";
import { toast } from "sonner";
import { shouldExitFormatOnKey } from "@/lib/inline-markdown-tokens";
import { buildMentionScanner, type MentionTarget } from "@/lib/smart-links";

interface Props {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** When true, renders a focused, distraction-free editor (used in chapter pages). */
  focusMode?: boolean;
  /** Called when a [[wiki link]] is clicked in preview mode */
  onWikiClick?: (term: string) => void;
  /** When set, the editor enables "add inline note" feature anchored to this entity. */
  chapterId?: string;
  /** When true with focusMode, lg+ fills viewport height: editor scrolls, sidebar scrolls separately. */
  fillHeight?: boolean;
  /** When set, renders kelime / Yaz–Önizle / Araçlar row into this node (e.g. page header). */
  toolbarPortal?: HTMLElement | null;
  /** Boş editörde imleç yanında görünen kısa ipucu. */
  writingHint?: string;
}

type Mode = "edit" | "preview";

export function MarkdownEditor({
  value,
  onChange,
  placeholder,
  focusMode,
  fillHeight,
  onWikiClick,
  chapterId,
  toolbarPortal,
  writingHint,
}: Props) {
  const [mode, setMode] = React.useState<Mode>("edit");
  const [toolsOpen, setToolsOpen] = React.useState(false);
  const [noteCreateOpen, setNoteCreateOpen] = React.useState(false);
  const [noteEditId, setNoteEditId] = React.useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [noteContext, setNoteContext] = React.useState<string>("");
  /** [[wiki]] chip'e basılınca konum + metin aralığı */
  const [wikiMenu, setWikiMenu] = React.useState<
    (WikiLinkHitPayload & { x: number; y: number }) | null
  >(null);
  /** Track when the wiki migration has already run for this chapterId */
  const wikiMigratedRef = React.useRef<string | null>(null);

  /**
   * Akıllı bağlantı seçimi.
   * null  → hepsi seçili (varsayılan)
   * Set   → yalnızca bu type/collectionId'ler seçili
   */
  const [smartLinkSelection, setSmartLinkSelection] = React.useState<Set<string> | null>(null);
  /** Araçlar menüsünde "Otomatik Bağla" alt-paneli açık mı? */
  const [smartLinkPanelOpen, setSmartLinkPanelOpen] = React.useState(false);
  /** Akıllı bağlantı önizleme aktif mi? */
  const [smartLinkPreview, setSmartLinkPreview] = React.useState(false);
  const ref = React.useRef<TextareaLikeHandle | null>(null);
  const pendingInsertion = React.useRef<{ start: number; end: number } | null>(null);
  /** Overlay imleci — biçimlendirme sonrası anında senkron (1 kare gecikme fix) */
  const overlaySelectionRef = React.useRef<{ start: number; end: number } | null>(null);
  const router = useRouter();

  const valueRef = React.useRef(value);
  React.useEffect(() => {
    valueRef.current = value;
  }, [value]);

  /** Boş sayfada yaz moduna girince klavye / odak otomatik açılsın (mobil WebView için çift deneme) */
  React.useEffect(() => {
    if (mode !== "edit" || value.length > 0) return;
    const focusEditor = () => {
      const ta = ref.current;
      if (!ta) return;
      try {
        ta.focus({ preventScroll: false });
        ta.setSelectionRange(0, 0);
      } catch {
        ta.focus();
      }
    };
    const t1 = window.setTimeout(focusEditor, 280);
    const t2 = window.setTimeout(focusEditor, 720);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [mode, value.length]);

  /** App settings — spellcheck preference */
  const appSettings = useLiveQuery(() => db.settings.get("singleton"), []);
  const useViewportFill = !!(fillHeight && focusMode);

  /** Çözülebilir entity kayıtları (wiki menüsü + git) */
  const wikiLinkTargets =
    useLiveQuery(() => db.entities.filter((e) => !e.archived).toArray(), []) ?? [];

  /** Kullanıcının oluşturduğu koleksiyonlar — Akıllı Bağlantı checkbox listesi için */
  const collections: Collection[] =
    useLiveQuery(() => db.collections.filter((c) => !c.archived).toArray(), []) ?? [];

  const wikiMenuTarget = React.useMemo(() => {
    if (!wikiMenu) return undefined;
    // Auto-mention: resolvedTarget を持っている → ID で直接検索 (タイトル再検索より確実)
    if (wikiMenu.resolvedTarget) {
      return wikiLinkTargets.find((e) => e.id === wikiMenu.resolvedTarget!.id);
    }
    // Manual wiki link: başlık ile arama
    const q = wikiMenu.inner.trim().toLowerCase();
    if (!q) return undefined;
    return wikiLinkTargets.find((e) => e.title.trim().toLowerCase() === q);
  }, [wikiMenu, wikiLinkTargets]);

  /** Koleksiyon ID → renk haritası */
  const collectionColorMap = React.useMemo(
    () => new Map(collections.map((c) => [c.id, c.color])),
    [collections]
  );

  /** Hangi type/collectionId'nin seçili olduğunu kontrol et */
  const isSmartLinkSelected = React.useCallback(
    (key: string) => smartLinkSelection === null || smartLinkSelection.has(key),
    [smartLinkSelection]
  );

  /** Akıllı bağlantı: tarama için hedef entity listesi */
  const mentionTargets = React.useMemo<MentionTarget[]>(() => {
    if (!smartLinkPreview) return [];
    const builtinColor: Record<string, string> = {
      character: "var(--c-character)",
      location:  "var(--c-location)",
      chapter:   "var(--c-chapter)",
      event:     "var(--c-event)",
      system:    "var(--c-system)",
      note:      "var(--c-note)",
    };
    return wikiLinkTargets
      .filter((e) => {
        if (e.id === chapterId) return false;
        if (e.type === "custom") return e.collectionId ? isSmartLinkSelected(e.collectionId) : false;
        return isSmartLinkSelected(e.type);
      })
      .map((e) => ({
        id: e.id,
        title: e.title,
        type: e.type,
        collectionId: e.collectionId,
        colorVar: e.type === "custom"
          ? (collectionColorMap.get(e.collectionId ?? "") ?? "var(--primary)")
          : (builtinColor[e.type] ?? "var(--primary)"),
      }));
  }, [smartLinkPreview, isSmartLinkSelected, wikiLinkTargets, chapterId, collectionColorMap]);

  /** Alias haritası — her entity'nin aliases alanından beslenir */
  const aliasMap = React.useMemo<Map<string, string[]>>(() => {
    const m = new Map<string, string[]>();
    for (const e of wikiLinkTargets) {
      const aliases = Array.isArray(e.fields?.aliases) ? (e.fields.aliases as string[]) : [];
      if (aliases.length > 0) m.set(e.id, aliases);
    }
    return m;
  }, [wikiLinkTargets]);

  /** Akıllı bağlantı tarama fonksiyonu — sadece önizleme aktifken oluşturulur */
  const mentionScanFn = React.useMemo(
    () =>
      smartLinkPreview && mentionTargets.length > 0
        ? buildMentionScanner(mentionTargets, { aliases: aliasMap })
        : null,
    [smartLinkPreview, mentionTargets, aliasMap]
  );

  /** px — viewport içinde kal */
  const wikiPanelPosition = React.useMemo(() => {
    if (!wikiMenu || typeof window === "undefined") return null;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const panelW = 224;
    const panelH = 168;
    const margin = 8;
    let left = wikiMenu.x - panelW / 2;
    left = Math.min(Math.max(left, margin), vw - panelW - margin);
    let top = wikiMenu.y + margin;
    top = Math.min(Math.max(top, margin), vh - panelH - margin);
    return { left, top };
  }, [wikiMenu]);

  const openWikiMenu = React.useCallback(
    (payload: WikiLinkHitPayload) => {
      setWikiMenu({ ...payload, x: 0, y: 0 });
    },
    []
  );

  React.useEffect(() => {
    if (!wikiMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setWikiMenu(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [wikiMenu]);

  const navigateWikiEntity = React.useCallback(
    (entity: (typeof wikiLinkTargets)[number]) => {
      const href =
        entity.type === "custom" && entity.collectionId
          ? `/c/${entity.collectionId}/${entity.id}`
          : `/${entity.type}/${entity.id}`;
      router.push(href);
      setWikiMenu(null);
    },
    [router]
  );

  const removeWikiLinkAt = React.useCallback(
    (hit: WikiLinkHitPayload) => {
      const v = valueRef.current;
      if (hit.start < 0 || hit.end > v.length || hit.start >= hit.end) {
        setWikiMenu(null);
        return;
      }
      // Remove the marker (single char or legacy [[title]]) from text
      const next = v.slice(0, hit.start) + v.slice(hit.end);
      onChange(next);
      setWikiMenu(null);
      // Detach from sidecar only for U+2001 markers (legacy [[]] has no sidecar entry)
      if (!hit.isLegacy && chapterId) {
        void detachInlineWiki(chapterId, hit.order);
      }
      toast.success("Bağlantı kaldırıldı");
    },
    [onChange, chapterId]
  );

  /* ------------------------------------------------------------------
   *  Inline-note bookkeeping (em-space marker + chapter sidecar)
   *
   *  Every marker in the text is the same char (`MARKER_CHAR`). The
   *  chapter entity carries an ordered sidecar list of note ids in
   *  `fields.inlineNoteOrder`; the N-th marker resolves to the N-th id.
   * ------------------------------------------------------------------ */

  /**
   * Araçlar menüsü / diyalog textarea odağını çalınca çoğu tarayıcıda
   * selectionStart/End sıfırlanır veya yanlış döner; bağlantı/not yanlış
   * yere eklenirdi. İmleç hareketini selectionchange ile sürekli saklıyoruz.
   */
  const lastSelectionRef = React.useRef<{ start: number; end: number }>({
    start: 0,
    end: 0,
  });
  const [hasTextSelection, setHasTextSelection] = React.useState(false);
  const [editorFocused, setEditorFocused] = React.useState(false);
  const [coarsePointer, setCoarsePointer] = React.useState(false);
  const keyboardInset = useKeyboardInset();

  React.useEffect(() => {
    const mq = window.matchMedia("(pointer: coarse)");
    const apply = () => setCoarsePointer(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  React.useEffect(() => {
    const onSel = () => {
      const ta = ref.current;
      if (!ta || document.activeElement !== (ta as unknown as HTMLElement)) {
        setHasTextSelection(false);
        return;
      }
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      lastSelectionRef.current = { start, end };
      setHasTextSelection(start !== end);
    };
    document.addEventListener("selectionchange", onSel);
    return () => document.removeEventListener("selectionchange", onSel);
  }, []);

  const snapshotInsertionAnchor = React.useCallback(() => {
    const ta = ref.current;
    if (ta && document.activeElement === (ta as unknown as HTMLElement)) {
      lastSelectionRef.current = {
        start: ta.selectionStart,
        end: ta.selectionEnd,
      };
    }
    pendingInsertion.current = { ...lastSelectionRef.current };
  }, []);

  /** Live chapter entity, so the sidecar order updates as soon as the
   *  DB-side mutation lands (insert / detach / migration). */
  const chapter = useLiveQuery(
    async () => (chapterId ? await db.entities.get(chapterId) : undefined),
    [chapterId]
  );

  const inlineNoteOrder = React.useMemo<string[]>(() => {
    return Array.isArray(chapter?.fields?.inlineNoteOrder)
      ? (chapter!.fields.inlineNoteOrder as string[])
      : [];
  }, [chapter]);

  const lookupByOrder = React.useCallback(
    (n: number) => inlineNoteOrder[n],
    [inlineNoteOrder]
  );

  const inlineWikiOrder = React.useMemo<string[]>(() => {
    return Array.isArray(chapter?.fields?.inlineWikiOrder)
      ? (chapter!.fields.inlineWikiOrder as string[])
      : [];
  }, [chapter]);

  const lookupWikiByOrder = React.useCallback(
    (n: number) => inlineWikiOrder[n],
    [inlineWikiOrder]
  );

  /** Renk aralıkları — textarea'da karakter yok, fields.inlineColorRanges JSON string */
  const colorRangesRef = React.useRef<{ start: number; end: number; order: number }[]>([]);
  const [colorRanges, setColorRanges] = React.useState<{ start: number; end: number; order: number }[]>([]);

  const inlineColorOrder = React.useMemo<string[]>(() => {
    const orderField = chapter?.fields?.inlineColorOrder;
    try {
      const raw = chapter?.fields?.inlineColorRanges;
      if (typeof raw === "string") {
        const ranges = JSON.parse(raw) as { start: number; end: number; order: number }[];
        if (Array.isArray(ranges)) {
          return ranges
            .slice()
            .sort((a, b) => a.order - b.order)
            .map((r) => {
              const arr = orderField;
              return Array.isArray(arr) ? (arr[r.order] ?? "") : "";
            });
        }
      }
    } catch { /* ignore parse errors */ }
    if (Array.isArray(orderField)) {
      return orderField as string[];
    }
    return [];
  }, [chapter]);

  const lookupColorByOrder = React.useCallback(
    (n: number) => inlineColorOrder[n],
    [inlineColorOrder]
  );

  /** Sidecar'dan renk aralıklarını oku */
  React.useEffect(() => {
    if (!chapterId || !chapter) return;
    const raw = chapter.fields?.inlineColorRanges;
    try {
      if (typeof raw === "string") {
        const ranges = JSON.parse(raw) as { start: number; end: number; order: number }[];
        if (Array.isArray(ranges)) {
          colorRangesRef.current = ranges;
          setColorRanges(ranges);
          return;
        }
      }
    } catch { /* ignore */ }
    colorRangesRef.current = [];
    setColorRanges([]);
  }, [chapterId, chapter]);

  /*
   * One-shot migration: legacy markers (PUA chars and `[^id]` brackets)
   * in the chapter text are rewritten to em-space markers, with the
   * corresponding note ids written into `chapter.fields.inlineNoteOrder`.
   *
   * The migration is gated by:
   *   - `chapterId` is set
   *   - `chapter` (DB row) has loaded
   *   - The text still contains a legacy marker
   *
   * It runs once per chapter id per editor mount.
   */
  const migratedRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!chapterId) return;
    if (migratedRef.current === chapterId) return;
    if (!chapter) return; // wait for the live query
    if (!hasLegacyMarker(value)) return;
    migratedRef.current = chapterId;

    (async () => {
      try {
        // Walk every legacy marker in text order, resolve it to a note
        // id, and build the new content + sidecar array side by side.
        const current = valueRef.current;
        const legacyRe = new RegExp(
          `${LEGACY_PUA_REGEX.source}|${LEGACY_BRACKET_REGEX.source}`,
          "g"
        );

        // Collect any pre-existing notes anchored to this chapter so we
        // can resolve PUA markers via their `fields.inlineIndex`.
        const anchored = await db.entities
          .where("type")
          .equals("note")
          .filter(
            (e) => !e.archived && e.fields.anchorEntityId === chapterId
          )
          .toArray();
        const byInlineIndex = new Map<number, string>();
        for (const n of anchored) {
          if (typeof n.fields.inlineIndex === "number") {
            byInlineIndex.set(n.fields.inlineIndex as number, n.id);
          }
        }

        const newOrder: string[] = [];
        let out = "";
        let last = 0;
        let m: RegExpExecArray | null;
        while ((m = legacyRe.exec(current)) !== null) {
          out += current.slice(last, m.index);
          let resolvedId: string | undefined;
          if (m[1]) {
            // Legacy bracket: `[^<id>]`. `m[1]` is the literal note id.
            const note = await db.entities.get(m[1]);
            if (note && note.type === "note") resolvedId = note.id;
          } else {
            // Legacy PUA char: derive its inlineIndex and look up.
            const code = m[0].codePointAt(0);
            if (typeof code === "number") {
              resolvedId = byInlineIndex.get(code - 0xe000);
            }
          }

          if (resolvedId) {
            newOrder.push(resolvedId);
            // Pad around the new em-space the same way `handleNoteCreated`
            // does, so migrated notes don't end up glued to neighbours.
            const before = m.index > 0 ? current.charAt(m.index - 1) : "";
            const beforeBoundary = !before || /[\s(\[{¿¡"'`]/.test(before);
            const padBefore =
              beforeBoundary || out.endsWith(" ") ? "" : " ";
            const after =
              m.index + m[0].length < current.length
                ? current.charAt(m.index + m[0].length)
                : "";
            const afterBoundary =
              after !== "" && /[\s)\]}.,;:!?"'`]/.test(after);
            const padAfter = afterBoundary ? "" : " ";
            out += padBefore + MARKER_CHAR + padAfter;
          }
          // else: orphaned marker, just drop it from the text.
          last = m.index + m[0].length;
        }
        out += current.slice(last);

        // Persist sidecar before swapping the text, so the moment the
        // editor re-renders with the new em-space markers our
        // `lookupByOrder` already has the right ids.
        await setInlineNoteOrder(chapterId, newOrder);
        if (out !== current) onChange(out);
      } catch (err) {
        console.error("Inline-note migration failed", err);
      }
    })();
  }, [chapterId, chapter, value, onChange]);

  /*
   * One-shot migration: legacy `[[title]]` markers in the chapter text are
   * rewritten to U+2001 markers, with the corresponding titles written into
   * `entity.fields.inlineWikiOrder`. Mirrors the note migration above.
   */
  React.useEffect(() => {
    if (!chapterId) return;
    if (wikiMigratedRef.current === chapterId) return;
    if (!chapter) return;
    if (!hasLegacyWikiMarker(value)) {
      wikiMigratedRef.current = chapterId;
      return;
    }
    wikiMigratedRef.current = chapterId;

    (async () => {
      try {
        const current = valueRef.current;
        const newOrder: string[] = [];
        let out = "";
        let last = 0;
        const re = new RegExp(WIKI_LEGACY_REGEX.source, "g");
        let m: RegExpExecArray | null;

        while ((m = re.exec(current)) !== null) {
          out += current.slice(last, m.index);
          const title = m[1].trim();
          if (title) {
            newOrder.push(title);
            // Same auto-pad logic as handleLinkPicked
            const before = m.index > 0 ? current.charAt(m.index - 1) : "";
            const beforeBoundary = !before || /[\s(\[{¿¡"'`]/.test(before) || out.endsWith(" ");
            const after = m.index + m[0].length < current.length ? current.charAt(m.index + m[0].length) : "";
            const afterBoundary = after !== "" && /[\s)\]}.,;:!?"'`]/.test(after);
            out += (beforeBoundary ? "" : " ") + WIKI_MARKER_CHAR + (afterBoundary ? "" : " ");
          }
          last = m.index + m[0].length;
        }
        out += current.slice(last);

        await setInlineWikiOrder(chapterId, newOrder);
        if (out !== current) onChange(out);
      } catch (err) {
        console.error("Inline-wiki migration failed", err);
      }
    })();
  }, [chapterId, chapter, value, onChange]);

  const applyWrap = (before: string, after = before) => {
    const ta = ref.current;
    if (!ta) return;
    const liveStart = ta.selectionStart;
    const liveEnd = ta.selectionEnd;
    const saved = lastSelectionRef.current;
    const hasLiveSel = liveStart !== liveEnd;
    const hasSavedSel = saved.start !== saved.end;
    const start = hasLiveSel ? liveStart : hasSavedSel ? saved.start : liveStart;
    const end = hasLiveSel ? liveEnd : hasSavedSel ? saved.end : liveEnd;
    const selected = value.slice(start, end);

    let next: string;
    let selStart: number;
    let selEnd: number;

    if (
      selected.length >= before.length + after.length &&
      selected.startsWith(before) &&
      selected.endsWith(after)
    ) {
      const inner = selected.slice(before.length, selected.length - after.length);
      next = value.slice(0, start) + inner + value.slice(end);
      selStart = start;
      selEnd = start + inner.length;
    } else {
      next = value.slice(0, start) + before + selected + after + value.slice(end);
      if (selected.length > 0) {
        // Obsidian: seçili metne biçim uygulayınca içerik seçili kalır
        selStart = start + before.length;
        selEnd = start + before.length + selected.length;
      } else {
        selStart = start + before.length;
        selEnd = selStart;
      }
    }

    onChange(next);
    overlaySelectionRef.current = { start: selStart, end: selEnd };
    lastSelectionRef.current = { start: selStart, end: selEnd };
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(selStart, selEnd);
      setHasTextSelection(selStart !== selEnd);
    });
  };

  const toggleLinePrefix = (prefix: string) => {
    const ta = ref.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const blockStart = value.lastIndexOf("\n", start - 1) + 1;
    const blockEndRaw = value.indexOf("\n", end);
    const blockEnd = blockEndRaw === -1 ? value.length : blockEndRaw;
    const block = value.slice(blockStart, blockEnd);
    const lines = block.split("\n");
    const allHave = lines.every((l) => l.startsWith(prefix));
    const newLines = lines.map((l) => (allHave ? l.slice(prefix.length) : prefix + l));
    const newBlock = newLines.join("\n");
    const next = value.slice(0, blockStart) + newBlock + value.slice(blockEnd);

    let selStart: number;
    let selEnd: number;
    if (!allHave) {
      const lineStart = value.lastIndexOf("\n", start - 1) + 1;
      selStart = lineStart + prefix.length;
      selEnd = selStart;
    } else {
      selStart = Math.max(blockStart, start - prefix.length);
      selEnd = Math.max(blockStart, end - prefix.length);
    }

    onChange(next);
    overlaySelectionRef.current = { start: selStart, end: selEnd };
    lastSelectionRef.current = { start: selStart, end: selEnd };
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(selStart, selEnd);
      setHasTextSelection(selStart !== selEnd);
    });
  };

  const wrap = (before: string, after = before) => {
    applyWrap(before, after);
  };

  const applyTextColor = async (hex: string) => {
    const ta = ref.current;
    if (!ta) return;
    if (!chapterId) {
      toast.error("Renk yalnızca bölüm metninde kullanılabilir");
      return;
    }
    snapshotInsertionAnchor();

    const liveStart = ta.selectionStart;
    const liveEnd = ta.selectionEnd;
    const saved = lastSelectionRef.current;
    const hasLiveSel = liveStart !== liveEnd;
    const hasSavedSel = saved.start !== saved.end;
    const start = hasLiveSel ? liveStart : hasSavedSel ? saved.start : liveStart;
    const end = hasLiveSel ? liveEnd : hasSavedSel ? saved.end : liveEnd;

    let currentRanges = colorRangesRef.current;

    if (!hex) {
      const toRemove = currentRanges
        .filter((r) => r.start >= start && r.end <= end)
        .map((r) => r.order);
      const kept = currentRanges.filter((r) => r.start < start || r.end > end);
      const keptColorIds = kept.map((r) => inlineColorOrder[r.order] ?? "");
      await db.entities.update(chapterId, {
        fields: {
          ...chapter?.fields,
          inlineColorRanges: JSON.stringify(kept),
          inlineColorOrder: keptColorIds,
        },
      });
      colorRangesRef.current = kept;
      setColorRanges(kept);
      onChange(value);
      requestAnimationFrame(() => {
        ta.focus();
        ta.setSelectionRange(start, end);
        setHasTextSelection(false);
      });
      return;
    }

    const id = colorIdFromHex(hex);
    const order = currentRanges.length;
    const newRange = { start, end, order };
    const newRanges = [...currentRanges, newRange];
    const newColorIds = [...(Array.isArray(chapter?.fields?.inlineColorOrder)
      ? (chapter!.fields.inlineColorOrder as string[])
      : []), id];
    await db.entities.update(chapterId, {
      fields: {
        ...chapter?.fields,
        inlineColorRanges: JSON.stringify(newRanges),
        inlineColorOrder: newColorIds,
      },
    });
    colorRangesRef.current = newRanges;
    setColorRanges(newRanges);
    onChange(value);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(start, end);
      setHasTextSelection(true);
    });
  };

  const prefixLine = (prefix: string) => {
    const ta = ref.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const next = value.slice(0, lineStart) + prefix + value.slice(lineStart);
    onChange(next);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(start + prefix.length, start + prefix.length);
    });
  };

  const insertAtCursor = (snippet: string) => {
    const ta = ref.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const next = value.slice(0, start) + snippet + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(start + snippet.length, start + snippet.length);
    });
  };

  const openInlineNote = () => {
    if (!chapterId) return;
    snapshotInsertionAnchor();
    const pos = pendingInsertion.current?.start ?? 0;
    const v = valueRef.current;
    const around = v.slice(Math.max(0, pos - 60), Math.min(v.length, pos + 40));
    const context = around.replace(/\s+/g, " ").trim();
    setNoteContext(context);
    setToolsOpen(false);
    setNoteCreateOpen(true);
  };

  const handleNoteCreated = async (text: string) => {
    if (!chapterId || !text.trim()) {
      setNoteCreateOpen(false);
      return;
    }
    try {
      const ta = ref.current;
      const insertion = pendingInsertion.current;
      // We capture the cursor and the "current value" once, BEFORE the
      // await — that's the position the user actually picked to insert
      // a marker at, and the marker-count-before-cursor we hand to the
      // DB has to match it. Using `valueRef.current` here just makes us
      // robust to any keystrokes that may have happened on the editor
      // while the dialog was open.
      const baseValue = valueRef.current;
      const start = insertion?.start ?? baseValue.length;
      const end = insertion?.end ?? baseValue.length;
      const position = countMarkersBefore(baseValue, start);
      const { marker } = await createInlineNote(
        chapterId,
        text,
        noteContext,
        position
      );
      // Re-read in case the user kept typing during the await: we want
      // to splice into the *latest* value, not the snapshot from when
      // the dialog opened.
      const value = valueRef.current;
      // Auto-pad with spaces so the marker visually sits like its own
      // little word ("makNOTElo" → "mak NOTE lo") and the next character
      // the user types doesn't hug the icon. We:
      //   - skip the leading space if we're at the start of the text or
      //     the previous char is already whitespace / opening punctuation
      //   - ALWAYS add a trailing space when the next char is a normal
      //     letter OR we're at the end of the text (because the user is
      //     about to keep typing — that was the exact "boşluksuz geliyor"
      //     bug).
      const charBefore = start > 0 ? value.charAt(start - 1) : "";
      const charAfter = end < value.length ? value.charAt(end) : "";
      const beforeIsBoundary = !charBefore || /[\s(\[{¿¡"'`]/.test(charBefore);
      const afterIsBoundary = charAfter !== "" && /[\s)\]}.,;:!?"'`]/.test(charAfter);
      const padBefore = beforeIsBoundary ? "" : " ";
      const padAfter = afterIsBoundary ? "" : " ";
      const insertText = padBefore + marker + padAfter;
      const next = value.slice(0, start) + insertText + value.slice(end);
      onChange(next);
      pendingInsertion.current = null;
      // Drop the caret BEFORE the trailing space so the user is poised
      // to continue typing in the natural word-after-space position
      // (typing immediately produces "mak NOTE x" instead of "mak NOTE  x").
      const cursorAt = start + padBefore.length + marker.length + (padAfter ? 1 : 0);
      requestAnimationFrame(() => {
        ta?.focus();
        ta?.setSelectionRange(cursorAt, cursorAt);
      });
      toast.success("Not iliştirildi", {
        description: "Üzerine dokunarak istediğin zaman düzenleyebilirsin.",
      });
    } catch (err) {
      console.error(err);
      toast.error("Not oluşturulamadı");
    } finally {
      setNoteCreateOpen(false);
    }
  };

  /**
   * Remove the marker that points at `noteId` from the chapter text AND
   * detach the id from the chapter's `inlineNoteOrder` sidecar so the
   * remaining markers re-resolve correctly.
   *
   * Called when the user deletes a note from the InlineNoteDialog edit
   * surface; the sidebar flow uses the same logic via entity-detail.
   */
  const handleNoteDeleted = async (noteId: string) => {
    if (!chapterId) return;
    const ordinal = inlineNoteOrder.indexOf(noteId);
    if (ordinal === -1) return;
    const unit = findMarkerUnit(valueRef.current, ordinal);
    if (unit) {
      const next =
        valueRef.current.slice(0, unit.start) +
        valueRef.current.slice(unit.end);
      onChange(next);
    }
    await detachInlineNote(chapterId, noteId);
  };

  const formatTag = () => {
    const ta = ref.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    if (start !== end) {
      const selected = value.slice(start, end).trim();
      const tag = selected.startsWith("#") ? selected : `#${selected.replace(/\s+/g, "")}`;
      const next = value.slice(0, start) + tag + value.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        ta.focus();
        ta.setSelectionRange(start, start + tag.length);
      });
    } else {
      insertAtCursor("#");
    }
  };

  const openLinkPicker = () => {
    snapshotInsertionAnchor();
    setToolsOpen(false);
    setPickerOpen(true);
  };

  const formatLink = () => {
    const ta = ref.current;
    if (!ta) return;
    if (ta.selectionStart !== ta.selectionEnd) {
      applyWrap("[[", "]]");
    } else {
      openLinkPicker();
    }
  };

  /**
   * "Kalıcı bağla" — auto-mention menüden tek bağlantıyı U+2001 markerına dönüştür.
   * Metin KORUNUR; wiki ikonu metnin hemen ardına eklenir → "Keşan 🔗"
   */
  const handleSinglePermanentLink = React.useCallback(
    async (hit: { inner: string; start: number; end: number }) => {
      if (!chapterId) return;
      const currentText = valueRef.current;
      // Ikon metnin ardına gelecek → marker sayısını hit.end'e kadar say
      const position = countWikiMarkersBefore(currentText, hit.end);
      try {
        await insertInlineWiki(chapterId, hit.inner, position);
        // Metni silme; WIKI_MARKER_CHAR'ı hemen ardına ekle
        const next =
          currentText.slice(0, hit.end) +
          WIKI_MARKER_CHAR +
          currentText.slice(hit.end);
        onChange(next);
        setWikiMenu(null);
        toast.success("Bağlantı oluşturuldu");
      } catch (err) {
        console.error(err);
        toast.error("Bağlantı oluşturulamadı");
      }
    },
    [chapterId, onChange]
  );

  /**
   * "Hepsini bağla" — tüm görünür auto-mention'ları toplu olarak U+2001'e çevirir.
   * Mevcut U+2001 markerlarının sidecar sırasını bozmadan interleave eder.
   */
  const handlePermanentLinkAll = React.useCallback(async () => {
    if (!chapterId || !mentionScanFn) return;

    const currentText = valueRef.current;
    const allHits = mentionScanFn(currentText).sort((a, b) => a.start - b.start);

    // Explicit marker ranges — auto-mention'larla çakışanları atla
    const explicitRanges: [number, number][] = [];
    const rNote = new RegExp(ANY_MARKER_REGEX.source, "g");
    const rWiki = /\u2001/g;
    let m: RegExpExecArray | null;
    while ((m = rNote.exec(currentText)) !== null) explicitRanges.push([m.index, m.index + m[0].length]);
    while ((m = rWiki.exec(currentText)) !== null) explicitRanges.push([m.index, m.index + 1]);

    const newHits = allHits.filter((h) => {
      // Explicit marker ile çakışıyorsa atla
      if (explicitRanges.some(([s, e]) => h.start < e && h.end > s)) return false;
      // Hemen ardında zaten U+2001 varsa atla (önceden bağlanmış: "Keşan🔗")
      if (currentText[h.end] === WIKI_MARKER_CHAR) return false;
      return true;
    });

    if (newHits.length === 0) {
      toast.info("Bağlanabilecek yeni bir geçiş bulunamadı.");
      return;
    }

    // Mevcut U+2001 pozisyonlarını + başlıklarını topla (orijinal metin üzerinde)
    const existingMarkers: { finalPos: number; title: string }[] = [];
    const rW2 = /\u2001/g;
    while ((m = rW2.exec(currentText)) !== null) {
      const ord = countWikiMarkersBefore(currentText, m.index);
      existingMarkers.push({ finalPos: m.index, title: inlineWikiOrder[ord] ?? "" });
    }

    // Metni sol→sağ işle — metin silinmez, ikon metnin ardına eklenir
    let newText = currentText;
    let offset = 0;
    const newEntries: { finalPos: number; title: string }[] = [];

    for (const hit of newHits) {
      // Adjusted insertion point = hit.end (metnin sonu) + offset kayması
      const adjEnd = hit.end + offset;
      // Sidecar sıralaması için orijinal metindeki konumu kullan
      newEntries.push({ finalPos: hit.end, title: hit.target.title });
      // Metni koru, hemen ardına ikon ekle
      newText = newText.slice(0, adjEnd) + WIKI_MARKER_CHAR + newText.slice(adjEnd);
      offset += 1; // sadece 1 karakter eklendi, silinmedi
    }

    // Yeni + mevcut markerları konuma göre sırala → yeni sidecar dizisi
    const allEntries = [...existingMarkers, ...newEntries].sort((a, b) => a.finalPos - b.finalPos);
    const newSidecar = allEntries.map((e) => e.title);

    try {
      await setInlineWikiOrder(chapterId, newSidecar);
      onChange(newText);
      setSmartLinkPreview(false);
      toast.success(
        `${newHits.length} bağlantı oluşturuldu`,
        { description: "Hepsi kalıcı wiki bağlantısına dönüştürüldü." }
      );
    } catch (err) {
      console.error(err);
      toast.error("Bağlantılar oluşturulamadı");
    }
  }, [chapterId, mentionScanFn, inlineWikiOrder, onChange]);

  const handleLinkPicked = (title: string) => {
    const trimmed = title.trim();
    if (!trimmed) return;

    const ta = ref.current;
    const insertion = pendingInsertion.current;
    const baseValue = valueRef.current;
    const start = insertion?.start ?? baseValue.length;
    const end = insertion?.end ?? baseValue.length;

    /* Not iliştirmedekiyle aynı sınır boşlukları: pill tek başına “kelime” gibi dursun */
    const charBefore = start > 0 ? baseValue.charAt(start - 1) : "";
    const charAfter = end < baseValue.length ? baseValue.charAt(end) : "";
    const beforeIsBoundary = !charBefore || /[\s(\[{¿¡"'`]/.test(charBefore);
    const afterIsBoundary = charAfter !== "" && /[\s)\]}.,;:!?"'`]/.test(charAfter);
    const padBefore = beforeIsBoundary ? "" : " ";
    const padAfter = afterIsBoundary ? "" : " ";
    /** Notla aynı em-hücre: `[[` + U+2003 (1em) + başlık — pill not ikonuyla birebir aynı yerleşim */
    if (chapterId) {
      // Sidecar: tek U+2001 karakter metne, başlık Dexie'ye
      const position = countWikiMarkersBefore(baseValue, start);
      insertInlineWiki(chapterId, trimmed, position).then(() => {
        const currentValue = valueRef.current;
        const insertText = padBefore + WIKI_MARKER_CHAR + padAfter;
        const next = currentValue.slice(0, start) + insertText + currentValue.slice(end);
        onChange(next);
        pendingInsertion.current = null;
        const cursorAt = start + padBefore.length + 1 + (padAfter ? 1 : 0);
        requestAnimationFrame(() => { ta?.focus(); ta?.setSelectionRange(cursorAt, cursorAt); });
        toast.success("Bağlantı eklendi");
      }).catch((err) => {
        console.error(err);
        toast.error("Bağlantı eklenemedi");
      });
    } else {
      // chapterId yok → eski [[başlık]] formatı
      const link = `[[${trimmed}]]`;
      const insertText = padBefore + link + padAfter;
      const next = baseValue.slice(0, start) + insertText + baseValue.slice(end);
      onChange(next);
      pendingInsertion.current = null;
      const cursorAt = start + padBefore.length + link.length + (padAfter ? 1 : 0);
      requestAnimationFrame(() => { ta?.focus(); ta?.setSelectionRange(cursorAt, cursorAt); });
      toast.success("Bağlantı eklendi");
    }
  };

  /**
   * Collects atomic "units" for both note markers (U+2003) and wiki markers (U+2001).
   * Each unit = the marker char + up to one flanking space on each side.
   * Returns units annotated with kind so deletion can detach the right sidecar.
   */
  const getMarkerUnits = React.useCallback((src: string) => {
    const units: { start: number; end: number; kind: "note" | "wiki"; rawIndex: number }[] = [];

    // Note markers
    const rNote = new RegExp(ANY_MARKER_REGEX.source, "g");
    let m: RegExpExecArray | null;
    let noteIdx = 0;
    while ((m = rNote.exec(src)) !== null) {
      let s = m.index;
      let e = m.index + m[0].length;
      if (s > 0 && src.charAt(s - 1) === " ") s--;
      if (e < src.length && src.charAt(e) === " ") e++;
      units.push({ start: s, end: e, kind: "note", rawIndex: noteIdx++ });
    }

    // Wiki markers (U+2001 only — legacy [[]] handled by migration)
    const rWiki = /\u2001/g;
    let wikiIdx = 0;
    while ((m = rWiki.exec(src)) !== null) {
      let s = m.index;
      let e = m.index + 1;
      if (s > 0 && src.charAt(s - 1) === " ") s--;
      if (e < src.length && src.charAt(e) === " ") e++;
      units.push({ start: s, end: e, kind: "wiki", rawIndex: wikiIdx++ });
    }

    return units;
  }, []);

  /**
   * Backspace/Delete guard. Treats each marker (note or wiki) + flanking spaces
   * as an atomic unit. Notes require confirmation; wiki links delete silently.
   */
  const guardMarkerDeletion = (e: React.KeyboardEvent<HTMLTextAreaElement>): boolean => {
    const ta = ref.current;
    if (!ta) return false;
    if (e.key !== "Backspace" && e.key !== "Delete") return false;
    const selStart = ta.selectionStart;
    const selEnd = ta.selectionEnd;

    let doomedStart: number;
    let doomedEnd: number;
    if (selStart !== selEnd) {
      doomedStart = selStart;
      doomedEnd = selEnd;
    } else if (e.key === "Backspace") {
      if (selStart === 0) return false;
      doomedStart = selStart - 1;
      doomedEnd = selStart;
    } else {
      if (selEnd >= value.length) return false;
      doomedStart = selEnd;
      doomedEnd = selEnd + 1;
    }

    const units = getMarkerUnits(value);
    let expStart = doomedStart;
    let expEnd = doomedEnd;
    let touchedNotes = 0;
    let touchedWiki = 0;
    const removedNoteOrdinals: number[] = [];
    const removedWikiOrdinals: number[] = [];
    for (const u of units) {
      if (u.start < doomedEnd && u.end > doomedStart) {
        if (u.kind === "note") { touchedNotes++; removedNoteOrdinals.push(u.rawIndex); }
        else { touchedWiki++; removedWikiOrdinals.push(u.rawIndex); }
        expStart = Math.min(expStart, u.start);
        expEnd = Math.max(expEnd, u.end);
      }
    }
    if (touchedNotes === 0 && touchedWiki === 0) return false;

    // Notes require confirmation (they're real entities)
    if (touchedNotes > 0) {
      e.preventDefault();
      const word = touchedNotes === 1 ? "Bu not işareti" : `Seçimdeki ${touchedNotes} not işareti`;
      const ok = confirm(
        `${word} bir notu temsil ediyor. Silersen ikon ve etrafındaki otomatik boşluklar kaldırılır; notun kendisi 'Notlar' bölümünde durmaya devam eder.\n\nDevam edilsin mi?`
      );
      if (!ok) return true;
    } else {
      // Only wiki markers — no confirm needed
      e.preventDefault();
    }

    const next = value.slice(0, expStart) + value.slice(expEnd);
    onChange(next);
    requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(expStart, expStart); });

    if (chapterId) {
      if (removedNoteOrdinals.length > 0) {
        const removedIds = removedNoteOrdinals
          .map((o) => inlineNoteOrder[o])
          .filter((id): id is string => typeof id === "string");
        void Promise.all(removedIds.map((id) => detachInlineNote(chapterId, id)));
      }
      // Detach wiki markers in REVERSE order so earlier ordinals stay valid
      if (removedWikiOrdinals.length > 0) {
        const sorted = [...removedWikiOrdinals].sort((a, b) => b - a);
        void sorted.reduce((p, ord) => p.then(() => detachInlineWiki(chapterId, ord)), Promise.resolve());
      }
    }

    if (touchedNotes > 0) {
      toast(touchedNotes === 1 ? "Not bağlantısı silindi" : `${touchedNotes} not bağlantısı silindi`, {
        description: "Notun kendisi 'Notlar' bölümünde duruyor.",
      });
    }
    return true;
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (guardMarkerDeletion(e)) return;

    const ta = ref.current;
    if (ta && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const pos = ta.selectionStart;
      if (pos === ta.selectionEnd) {
        const exit =
          e.key === " "
            ? shouldExitFormatOnKey(value, pos, " ")
            : e.key === "Enter"
              ? shouldExitFormatOnKey(value, pos, "Enter")
              : null;
        if (exit?.exit) {
          e.preventDefault();
          const insert = e.key === "Enter" ? "\n" : " ";
          const next = value.slice(0, exit.insertAt) + insert + value.slice(exit.insertAt);
          const newPos = exit.insertAt + insert.length;
          onChange(next);
          overlaySelectionRef.current = { start: newPos, end: newPos };
          lastSelectionRef.current = { start: newPos, end: newPos };
          requestAnimationFrame(() => {
            ta.setSelectionRange(newPos, newPos);
          });
          return;
        }
      }
    }

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
      e.preventDefault();
      wrap("**");
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "i") {
      e.preventDefault();
      wrap("*");
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "p") {
      e.preventDefault();
      setMode((m) => (m === "edit" ? "preview" : "edit"));
    } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "n") {
      if (chapterId) {
        e.preventDefault();
        openInlineNote();
      }
    } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "l") {
      e.preventDefault();
      openLinkPicker();
    } else if (e.key === "Tab") {
      e.preventDefault();
      insertAtCursor("  ");
    } else if (e.key === "[" && !e.shiftKey) {
      const ta = ref.current!;
      const start = ta.selectionStart;
      if (value[start - 1] === "[") {
        e.preventDefault();
        insertAtCursor("[]]");
        requestAnimationFrame(() => {
          ta.setSelectionRange(start + 1, start + 1);
        });
      }
    }
  };

  /*
   * Marker icon taps come through `onMarkerClick` below — a real button
   * is laid over the visible icon area, so the dialog opens only when
   * the user genuinely taps the icon.
   */
  const handleMarkerIconClick = (id: string) => {
    setNoteEditId(id);
  };

  const words = countWords(value);
  const mins = readingMinutes(value);
  const noteCount = React.useMemo(() => countMarkers(value), [value]);

  const docked = !!toolbarPortal;

  const editorToolbar = (
    <div
      className={cn(
        "flex shrink-0 items-center gap-1",
        !toolbarPortal && "mb-3",
        docked && "min-w-0 flex-wrap justify-end"
      )}
    >
      <div
        className={cn(
          "text-[11px] text-muted-foreground tabular-nums whitespace-nowrap shrink-0",
          docked && "hidden sm:inline"
        )}
      >
        {words.toLocaleString("tr-TR")} kelime · {mins} dk
      </div>
      {noteCount > 0 && (
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full bg-warning/15 text-warning px-1.5 py-0.5 text-[10px] font-medium shrink-0",
            !docked && "hidden sm:inline-flex"
          )}
        >
          <StickyNote className="h-3 w-3" /> {noteCount}
        </span>
      )}

      <div className={cn("flex items-center gap-1 shrink-0", !docked && "ml-auto")}>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setMode("edit")}
          aria-label="Yazma modu"
          title="Yaz"
          className={cn(
            "shrink-0 rounded-xl",
            docked ? "h-10 w-10" : "h-9 w-9 sm:h-10 sm:w-10",
            mode === "edit"
              ? "bg-muted text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Pencil className={docked ? "h-5 w-5" : "h-4 w-4 sm:h-5 sm:w-5"} aria-hidden />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setMode("preview")}
          aria-label="Önizleme modu"
          title="Önizle"
          className={cn(
            "shrink-0 rounded-xl",
            docked ? "h-10 w-10" : "h-9 w-9 sm:h-10 sm:w-10",
            mode === "preview"
              ? "bg-muted text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Eye className={docked ? "h-5 w-5" : "h-4 w-4 sm:h-5 sm:w-5"} aria-hidden />
        </Button>

        {mode === "edit" && (
          <Popover open={toolsOpen} onOpenChange={setToolsOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                type="button"
                aria-label="Araçlar"
                title="Araçlar"
                className={cn(
                  "shrink-0 rounded-xl text-muted-foreground hover:text-foreground",
                  docked ? "h-10 w-10" : "h-9 w-9 sm:h-10 sm:w-10"
                )}
              >
                <Wand2 className={docked ? "h-5 w-5" : "h-4 w-4 sm:h-5 sm:w-5"} aria-hidden />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              sideOffset={8}
              className="w-[300px] p-3 space-y-3"
            >
              <Section label="Ekle">
                <div className="space-y-2">
                  {/* Manuel bağlantı butonları */}
                  {chapterId ? (
                    <div className="grid grid-cols-2 gap-2">
                      <ActionButton
                        icon={<Link2 className="h-4 w-4" />}
                        label="Bağla"
                        accent="primary"
                        onClick={openLinkPicker}
                      />
                      <ActionButton
                        icon={<StickyNote className="h-4 w-4" />}
                        label="Not ekle"
                        accent="warning"
                        onClick={openInlineNote}
                      />
                    </div>
                  ) : (
                    <ActionButton
                      icon={<Link2 className="h-4 w-4" />}
                      label="Başka bir öğeyle bağla"
                      accent="primary"
                      onClick={openLinkPicker}
                    />
                  )}

                  {/* Otomatik Bağla — tam genişlik, aşağı açılır panel */}
                  <button
                    type="button"
                    onClick={() => setSmartLinkPanelOpen((p) => !p)}
                    className={cn(
                      "w-full inline-flex items-center justify-between gap-2",
                      "h-10 px-3 rounded-md border text-xs font-medium transition-colors",
                      smartLinkPreview || smartLinkPanelOpen
                        ? "bg-primary/10 border-primary/40 text-primary"
                        : "bg-card border-border text-foreground/80 hover:bg-accent"
                    )}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Zap className="h-4 w-4" />
                      Otomatik Bağla
                      {smartLinkPreview && (
                        <span className="rounded-full bg-primary/15 text-primary px-1.5 py-0.5 text-[10px] font-semibold leading-none">
                          Aktif
                        </span>
                      )}
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-3.5 w-3.5 shrink-0 transition-transform duration-200",
                        smartLinkPanelOpen && "rotate-180"
                      )}
                    />
                  </button>

                  {/* Akıllı Bağlantı alt-paneli */}
                  {smartLinkPanelOpen && (
                    <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-3">
                      {/* Tür/koleksiyon seçimi */}
                      <div className="space-y-1.5">
                        {/* Built-in türler */}
                        {(
                          [
                            { key: "character", label: "Karakterler", color: "var(--c-character)" },
                            { key: "location", label: "Mekanlar", color: "var(--c-location)" },
                            { key: "event", label: "Olaylar", color: "var(--c-event)" },
                            { key: "system", label: "Sistemler", color: "var(--c-system)" },
                            { key: "chapter", label: "Bölümler", color: "var(--c-chapter)" },
                          ] as const
                        ).map(({ key, label, color }) => {
                          const checked = isSmartLinkSelected(key);
                          return (
                            <SmartLinkRow
                              key={key}
                              label={label}
                              color={color}
                              checked={checked}
                              onToggle={() => {
                                if (smartLinkSelection === null) {
                                  const full = new Set<string>([
                                    "character",
                                    "location",
                                    "event",
                                    "system",
                                    "chapter",
                                    ...collections.map((c) => c.id),
                                  ]);
                                  full.delete(key);
                                  setSmartLinkSelection(full);
                                } else {
                                  const next = new Set(smartLinkSelection);
                                  checked ? next.delete(key) : next.add(key);
                                  setSmartLinkSelection(next);
                                }
                              }}
                            />
                          );
                        })}

                        {/* Dinamik koleksiyonlar */}
                        {collections.length > 0 && (
                          <>
                            <div className="text-[9px] uppercase tracking-widest text-muted-foreground/60 pt-1">
                              Koleksiyonlar
                            </div>
                            {collections.map((col) => {
                              const checked = isSmartLinkSelected(col.id);
                              return (
                                <SmartLinkRow
                                  key={col.id}
                                  label={col.pluralName ?? col.name}
                                  color={col.color}
                                  checked={checked}
                                  onToggle={() => {
                                    if (smartLinkSelection === null) {
                                      const full = new Set<string>([
                                        "character",
                                        "location",
                                        "event",
                                        "system",
                                        "chapter",
                                        ...collections.map((c) => c.id),
                                      ]);
                                      full.delete(col.id);
                                      setSmartLinkSelection(full);
                                    } else {
                                      const next = new Set(smartLinkSelection);
                                      checked ? next.delete(col.id) : next.add(col.id);
                                      setSmartLinkSelection(next);
                                    }
                                  }}
                                />
                              );
                            })}
                          </>
                        )}

                        {/* Hepsini seç/kaldır */}
                        <button
                          type="button"
                          className="flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground transition-colors pt-0.5 w-full"
                          onClick={() => setSmartLinkSelection(null)}
                        >
                          {smartLinkSelection === null ? (
                            <CheckSquare className="h-3.5 w-3.5 shrink-0 text-primary" />
                          ) : (
                            <Square className="h-3.5 w-3.5 shrink-0" />
                          )}
                          Hepsini seç
                        </button>
                      </div>

                      {/* Eylem butonları */}
                      <div className="flex gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant={smartLinkPreview ? "default" : "outline"}
                          className="flex-1 h-7 text-xs gap-1"
                          onClick={() => setSmartLinkPreview((p) => !p)}
                        >
                          <Zap className="h-3.5 w-3.5" />
                          {smartLinkPreview ? "Devre Dışı" : "Etkinleştir"}
                        </Button>
                        {chapterId && smartLinkPreview && (
                          <Button
                            type="button"
                            size="sm"
                            variant="default"
                            className="flex-1 h-7 text-xs gap-1"
                            onClick={() => {
                              void handlePermanentLinkAll();
                              setSmartLinkPanelOpen(false);
                              setToolsOpen(false);
                            }}
                          >
                            <Link2 className="h-3.5 w-3.5" />
                            Hepsini bağla
                          </Button>
                        )}
                      </div>
                      {smartLinkPreview && (
                        <p className="text-[10px] text-muted-foreground leading-relaxed">
                          Tanınan isimler altı çizili görünür. Üzerine tıkla → <b>Kalıcı bağla</b> ile ikona
                          dönüştür.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </Section>

              <Section label="Biçim">
                <div className="grid grid-cols-3 gap-1">
                  <FormatBtn label="Başlık" onClick={() => prefixLine("## ")}>
                    <Heading2 className="h-4 w-4" />
                  </FormatBtn>
                  <FormatBtn label="Kalın" onClick={() => wrap("**")}>
                    <Bold className="h-4 w-4" />
                  </FormatBtn>
                  <FormatBtn label="İtalik" onClick={() => wrap("*")}>
                    <Italic className="h-4 w-4" />
                  </FormatBtn>
                  <FormatBtn label="Alıntı" onClick={() => prefixLine("> ")}>
                    <Quote className="h-4 w-4" />
                  </FormatBtn>
                  <FormatBtn label="Liste" onClick={() => prefixLine("- ")}>
                    <List className="h-4 w-4" />
                  </FormatBtn>
                  <FormatBtn label="Numaralı" onClick={() => prefixLine("1. ")}>
                    <ListOrdered className="h-4 w-4" />
                  </FormatBtn>
                </div>
              </Section>

              <div className="rounded-md border border-dashed border-border bg-muted/40 px-2.5 py-2 text-[10.5px] leading-relaxed text-muted-foreground flex gap-2">
                <Settings2 className="h-3.5 w-3.5 mt-0.5 shrink-0 opacity-70" />
                <span>
                  İpucu: not ve <b className="text-primary">bağlantı</b> yerinde küçük{" "}
                  <b className="text-warning">ikon</b> görünür; üzerine basınca düzenle veya sayfaya git.
                </span>
              </div>
            </PopoverContent>
          </Popover>
        )}
      </div>
    </div>
  );

  return (
    <div
      className={cn(
        "relative z-0 flex min-h-0 w-full min-w-0 flex-1 flex-col",
        useViewportFill && "bg-card"
      )}
    >
      {toolbarPortal ? createPortal(editorToolbar, toolbarPortal) : editorToolbar}

      {/* Akıllı Bağlantı aktif göstergesi — kolayca kapatılabilsin */}
      {smartLinkPreview && mode === "edit" && (
        <div className="mb-2 shrink-0 flex items-center justify-between gap-2 px-2.5 py-1 rounded-md border border-primary/25 bg-primary/6 text-[11px] text-primary select-none">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Zap className="h-3 w-3" />
            Akıllı Bağlantı etkin — tanınan isimler altı çizili
          </span>
          <button
            type="button"
            aria-label="Akıllı Bağlantıyı kapat"
            className="rounded p-0.5 hover:bg-primary/15 transition-colors shrink-0"
            onClick={() => setSmartLinkPreview(false)}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {mode === "edit" ? (
        <>
        <div
          className={cn(useViewportFill && "flex min-h-0 flex-1 flex-col")}
          style={
            keyboardInset > 0
              ? { paddingBottom: `${keyboardInset + 52}px` }
              : undefined
          }
        >
        <CodemirrorMarkdownEditor
          ref={ref}
          value={value}
          onChange={onChange}
          onFocus={() => setEditorFocused(true)}
          onBlur={() => setEditorFocused(false)}
          onKeyDown={onKeyDown}
          onMarkerClick={handleMarkerIconClick}
          lookupByOrder={lookupByOrder}
          lookupWikiByOrder={lookupWikiByOrder}
          lookupColorByOrder={lookupColorByOrder}
          colorRanges={colorRanges}
          onWikiLinkActivate={(hit) => openWikiMenu({
            inner: hit.text,
            start: hit.start,
            end: hit.end,
            order: -1,
            isLegacy: false,
          })}
          mentionScanFn={mentionScanFn}
          onAutoMentionActivate={(hit) => openWikiMenu({
            inner: hit.text,
            start: hit.start,
            end: hit.end,
            order: -1,
            isLegacy: false,
            isAutoMention: true,
          })}
          spellCheck={appSettings?.spellCheck ?? false}
          placeholder={placeholder}
          writingHint={writingHint ?? "Yazmaya başla…"}
          minHeight={
            useViewportFill
              ? "min-h-0 max-lg:min-h-[min(82svh,36rem)]"
              : focusMode
                ? "min-h-[max(30rem,65svh)]"
                : "min-h-[max(26rem,50svh)]"
          }
          className={useViewportFill ? "flex-1 bg-card" : undefined}
        />
        </div>
        <EditorFormatBar
          visible={
            mode === "edit" &&
            (keyboardInset > 0 || (coarsePointer && editorFocused))
          }
          hasSelection={hasTextSelection}
          keyboardInset={keyboardInset}
          showNote={!!chapterId}
          smartLinkActive={smartLinkPreview}
          onBold={() => { snapshotInsertionAnchor(); applyWrap("**"); }}
          onItalic={() => { snapshotInsertionAnchor(); applyWrap("*"); }}
          onUnderline={() => { snapshotInsertionAnchor(); applyWrap("<u>", "</u>"); }}
          onStrike={() => { snapshotInsertionAnchor(); applyWrap("~~"); }}
          onHighlight={() => { snapshotInsertionAnchor(); applyWrap("=="); }}
          onCode={() => { snapshotInsertionAnchor(); applyWrap("`"); }}
          onLink={() => { snapshotInsertionAnchor(); formatLink(); }}
          onNote={() => { snapshotInsertionAnchor(); openInlineNote(); }}
          onTag={() => { snapshotInsertionAnchor(); formatTag(); }}
          onHeading1={() => { snapshotInsertionAnchor(); toggleLinePrefix("# "); }}
          onHeading={() => { snapshotInsertionAnchor(); toggleLinePrefix("## "); }}
          onQuote={() => { snapshotInsertionAnchor(); toggleLinePrefix("> "); }}
          onList={() => { snapshotInsertionAnchor(); toggleLinePrefix("- "); }}
          onOrderedList={() => { snapshotInsertionAnchor(); toggleLinePrefix("1. "); }}
          onTextColor={applyTextColor}
          onToggleSmartLink={() => setSmartLinkPreview((p) => !p)}
        />
        </>
      ) : (
        <div
          className={cn(
            "prose-atlas",
            useViewportFill &&
              "editor-stack-stable flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-y-contain bg-card scrollbar-thin lg:min-h-0"
          )}
        >
          {value.trim() ? (
            renderMarkdown(value, {
              onWikiClick,
              renderInlineNote: (id) => <InlineNoteBadge noteId={id} />,
              resolveByMarkerOrder: lookupByOrder,
              resolveByWikiOrder: lookupWikiByOrder,
              resolveByColorOrder: lookupColorByOrder,
              colorRanges,
            })
          ) : (
            <p className="text-muted-foreground italic">Önizlenecek bir şey yok. &quot;Yaz&quot; sekmesine geç.</p>
          )}
        </div>
      )}

      {chapterId && (
        <InlineNoteDialog
          mode="create"
          open={noteCreateOpen}
          onOpenChange={setNoteCreateOpen}
          context={noteContext}
          onSave={handleNoteCreated}
        />
      )}
      {chapterId && noteEditId && (
        <InlineNoteDialog
          mode="edit"
          open={!!noteEditId}
          onOpenChange={(o) => {
            if (!o) setNoteEditId(null);
          }}
          noteId={noteEditId}
          onDeleted={() => {
            const id = noteEditId;
            setNoteEditId(null);
            if (id) handleNoteDeleted(id);
          }}
        />
      )}

      {wikiMenu && (
        <>
          <button
            type="button"
            aria-label="Kapat"
            className="fixed left-0 right-0 bottom-0 top-[calc(3.5rem+env(safe-area-inset-top,0px))] z-[35] cursor-default bg-transparent md:inset-0 md:z-[50]"
            onClick={() => setWikiMenu(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="wiki-link-menu-title"
            className={cn(
              "fixed z-[45] w-56 rounded-lg border border-border bg-popover p-1 shadow-xl outline-none md:z-[65]",
              "text-popover-foreground"
            )}
            style={
              wikiPanelPosition
                ? { left: wikiPanelPosition.left, top: wikiPanelPosition.top }
                : { left: wikiMenu.x, top: wikiMenu.y + 8 }
            }
          >
            <div className="px-2 pt-2 pb-1.5 border-b border-border">
              <div
                id="wiki-link-menu-title"
                className="text-[11px] uppercase tracking-wide text-muted-foreground font-semibold"
              >
                Bağlantı
              </div>
              <div className="text-sm font-medium truncate mt-0.5">
                {(wikiMenu.inner ?? "").trim() || "—"}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                {wikiMenuTarget ? "Kayıt bulundu" : "Bu başlıkla öğe yok"}
              </div>
            </div>
            <div className="p-1 flex flex-col gap-0.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full justify-start gap-2 h-9 px-2"
                disabled={!wikiMenuTarget}
                onClick={() => wikiMenuTarget && navigateWikiEntity(wikiMenuTarget)}
              >
                <ExternalLink className="h-4 w-4 shrink-0" />
                Sayfaya git
              </Button>
              {wikiMenu.isAutoMention ? (
                /* Auto-mention: "Kalıcı bağla" — U+2001 markerine dönüştür */
                chapterId && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start gap-2 h-9 px-2 text-primary hover:text-primary"
                    onClick={() =>
                      handleSinglePermanentLink({
                        inner: wikiMenu.inner,
                        start: wikiMenu.start,
                        end: wikiMenu.end,
                      })
                    }
                  >
                    <Link2 className="h-4 w-4 shrink-0" />
                    Kalıcı bağla
                  </Button>
                )
              ) : (
                /* Manuel wiki bağlantısı: kaldır */
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start gap-2 h-9 px-2 text-destructive hover:text-destructive"
                  onClick={() =>
                    removeWikiLinkAt({
                      inner: wikiMenu.inner,
                      start: wikiMenu.start,
                      end: wikiMenu.end,
                      order: wikiMenu.order,
                      isLegacy: wikiMenu.isLegacy,
                    })
                  }
                >
                  <Unlink className="h-4 w-4 shrink-0" />
                  Bağlantıyı kaldır
                </Button>
              )}
            </div>
          </div>
        </>
      )}

      <EntityPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onPick={handleLinkPicked}
        excludeId={chapterId}
      />
    </div>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground/80 mb-1.5 px-0.5">
        {label}
      </div>
      {children}
    </div>
  );
}

function ActionButton({
  icon,
  label,
  onClick,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  accent?: "primary" | "warning";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-md border border-border bg-card",
        "h-10 px-2.5 text-xs font-medium",
        "hover:bg-accent transition-colors",
        accent === "primary" && "text-primary border-primary/30 hover:bg-primary/10",
        accent === "warning" && "text-warning border-warning/30 hover:bg-warning/10"
      )}
    >
      {icon}
      <span className="truncate">{label}</span>
    </button>
  );
}

function FormatBtn({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className="inline-flex items-center justify-center h-10 rounded-md border border-border bg-card hover:bg-accent text-foreground/80 hover:text-foreground transition-colors"
    >
      {children}
    </button>
  );
}

/** Tek bir tür/koleksiyon satırı — checkbox + renkli etiket */
function SmartLinkRow({
  label,
  color,
  checked,
  onToggle,
}: {
  label: string;
  color: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex items-center gap-2 w-full text-left text-[11.5px] rounded px-1 py-0.5 hover:bg-accent/60 transition-colors"
    >
      {checked ? (
        <CheckSquare className="h-3.5 w-3.5 shrink-0" style={{ color }} />
      ) : (
        <Square className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />
      )}
      <span
        className={checked ? "font-medium" : "text-muted-foreground"}
        style={{ color: checked ? color : undefined }}
      >
        {label}
      </span>
    </button>
  );
}
