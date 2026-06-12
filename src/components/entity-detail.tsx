"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowLeft,
  GitMerge,
  MoreVertical,
  Pin,
  PinOff,
  Settings2,
  Trash2,
} from "lucide-react";
import { db, deleteEntity, togglePinned, updateEntity } from "@/lib/db";
import { ENTITY_CONFIG, configForCollection } from "@/lib/entity-config";
import type { BaseEntity, BuiltInEntityType, Collection } from "@/lib/types";
import { cn, countWords } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TagInput } from "@/components/tag-input";
import { RelatedPanel } from "@/components/related-panel";
import { ChapterSidebar } from "@/components/chapter-sidebar";
import { RelationsPanel } from "@/components/relations-panel";
import { EmojiPicker } from "@/components/emoji-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MarkdownEditor } from "@/components/markdown-editor";
import { useDebouncedCallback } from "@/lib/use-debounced";
import { toast } from "sonner";
import { useEditorImmersive } from "@/components/editor-immersive-context";

type Source =
  | { kind: "type"; type: BuiltInEntityType }
  | { kind: "collection"; collection: Collection };

interface Props {
  source: Source;
  id: string;
}

/** Mobilde Radix Dropdown tetiklemesi sık sık güvenmez; popover tam click ile açılır */
const OV_ITEM =
  "flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm text-left outline-none transition-colors hover:bg-accent hover:text-accent-foreground [&_svg]:size-4 shrink-0 [touch-action:manipulation]";
const OV_DEL =
  "flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm text-left outline-none transition-colors text-destructive hover:bg-destructive/10 [touch-action:manipulation]";

export function EntityDetail({ source, id }: Props) {
  const router = useRouter();
  const cfg =
    source.kind === "type"
      ? ENTITY_CONFIG[source.type]
      : configForCollection(source.collection);
  const Icon = cfg.icon;
  const backHref = source.kind === "type" ? `/${source.type}` : `/c/${source.collection.id}`;

  const entity = useLiveQuery(() => db.entities.get(id), [id]);

  const [draft, setDraft] = React.useState<BaseEntity | null>(null);
  /** ⋯ üst çubuk menüsü — Popover kullanılıyor (mobil dokunma) */
  const [overflowOpen, setOverflowOpen] = React.useState(false);
  const [editorToolbarHost, setEditorToolbarHost] = React.useState<HTMLDivElement | null>(null);
  const lastSavedJSON = React.useRef<string>("");
  const { setImmersive } = useEditorImmersive();

  React.useEffect(() => {
    setImmersive(true);
    return () => setImmersive(false);
  }, [setImmersive]);

  React.useEffect(() => {
    if (entity && (!draft || draft.id !== entity.id)) {
      setDraft(entity);
      lastSavedJSON.current = JSON.stringify(entity);
    }
  }, [entity, draft]);

  const persist = React.useCallback(async (next: BaseEntity) => {
    try {
      await updateEntity(next.id, {
        title: next.title,
        subtitle: next.subtitle,
        emoji: next.emoji,
        content: next.content,
        fields: next.fields,
        tags: next.tags,
        pinned: next.pinned,
      });
      lastSavedJSON.current = JSON.stringify(next);
    } catch (e) {
      console.error(e);
    }
  }, []);

  const debouncedPersist = useDebouncedCallback(persist, 500);

  const setField = (key: string, value: string | string[] | number | undefined) => {
    if (!draft) return;
    const next = { ...draft, fields: { ...draft.fields, [key]: value } };
    setDraft(next);
    debouncedPersist(next);
  };

  const setTitle = (title: string) => {
    if (!draft) return;
    const next = { ...draft, title };
    setDraft(next);
    debouncedPersist(next);
  };

  const setContent = (content: string) => {
    if (!draft) return;
    const next = { ...draft, content };
    setDraft(next);
    debouncedPersist(next);
  };

  const setEmoji = (emoji: string | undefined) => {
    if (!draft) return;
    const next = { ...draft, emoji };
    setDraft(next);
    debouncedPersist(next);
  };

  if (!entity || !draft) {
    return (
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-10 py-10">
        <div className="h-6 w-32 shimmer rounded mb-3" />
        <div className="h-10 w-2/3 shimmer rounded mb-2" />
        <div className="h-4 w-1/2 shimmer rounded" />
      </div>
    );
  }

  const isChapter = source.kind === "type" && source.type === "chapter";
  /** Senin kategorilerinden açılan öğe — düzen deneyimi bölüm sayfasıyla aynı */
  const isUserCategoryItem = source.kind === "collection";
  // All pages use the focus (chapter-style) layout
  const focusEditorLayout = true;
  const hasMetaFields = cfg.fields.some((f) => f.meta);

  const metaToggleLabel = isChapter
    ? "Bölüm detayları"
    : isUserCategoryItem
      ? "Öğe detayları"
      : "Özellikler";
  const metaPopoverTitle = isChapter ? "Bölüm bilgileri" : isUserCategoryItem ? "Öğe bilgileri" : "Özellikler";

  const bodyWordCount = countWords(draft.content);
  const createdAtFormatted = new Intl.DateTimeFormat("tr-TR", {
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(draft.createdAt));
  const createdMetaFull = `${createdAtFormatted} · ${bodyWordCount.toLocaleString("tr-TR")} kelime`;

  return (
    <div
      className={cn(
        "mx-auto min-h-0 w-full max-w-[100vw] px-2 sm:px-3 lg:px-4 pt-1 sm:pt-2 pb-6 lg:pb-8",
        focusEditorLayout &&
          "lg:flex lg:h-[100dvh] lg:max-h-[100dvh] lg:flex-col lg:overflow-y-auto lg:pb-0"
      )}
      style={{ maxWidth: "min(100vw, calc(var(--editor-max-width) + 640px))" }}
    >
      <header
        className={cn(
          "sticky top-0 z-[80] -mx-2 sm:-mx-3 lg:-mx-4 mb-1",
          focusEditorLayout && "lg:static lg:z-auto lg:mb-0 lg:shrink-0",
          "bg-background/95 backdrop-blur-md supports-[backdrop-filter]:bg-background/85",
          "pt-[max(0.25rem,env(safe-area-inset-top,0px))] px-2 sm:px-3 lg:px-4 pb-1",
          "[touch-action:manipulation]"
        )}
      >
        <div className="flex items-center gap-1 min-h-[44px] w-full min-w-0">
          <Button variant="ghost" size="icon" asChild className="shrink-0 h-10 w-10 rounded-xl">
            <Link href={backHref} aria-label="Çık">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div
            ref={setEditorToolbarHost}
            className="flex min-w-0 flex-1 items-center justify-end gap-1 overflow-x-auto py-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          />
          {hasMetaFields && (
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="shrink-0 h-10 w-10 rounded-xl text-muted-foreground hover:text-foreground"
                  aria-label={metaToggleLabel}
                  title={metaToggleLabel}
                >
                  <Settings2 className="h-5 w-5" />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" sideOffset={6} className="w-80 p-4 space-y-4">
                <div className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground">
                  {metaPopoverTitle}
                </div>
                {cfg.fields
                  .filter((f) => f.meta)
                  .map((f) => (
                    <FieldEditor
                      key={f.key}
                      field={f}
                      value={draft.fields[f.key]}
                      onChange={(v) => setField(f.key, v)}
                    />
                  ))}
              </PopoverContent>
            </Popover>
          )}
          <Popover open={overflowOpen} onOpenChange={setOverflowOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Menü"
                className="shrink-0 h-10 w-10 rounded-xl text-muted-foreground hover:text-foreground"
              >
                <MoreVertical className="h-5 w-5" aria-hidden />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              sideOffset={6}
              className="w-[min(17rem,calc(100vw-2.5rem))] p-1"
              onOpenAutoFocus={(e) => e.preventDefault()}
            >
              <button
                type="button"
                className={OV_ITEM}
                onClick={() => {
                  void togglePinned(draft.id);
                  setOverflowOpen(false);
                }}
              >
                {draft.pinned ? <PinOff /> : <Pin />}
                {draft.pinned ? "Sabitlemeyi kaldır" : "Sabitle"}
              </button>
              <hr className="my-1 border-border" />
              <button
                type="button"
                className={OV_DEL}
                onClick={async () => {
                  if (!confirm(`"${draft.title}" silinsin mi? Bu geri alınamaz.`)) return;
                  await deleteEntity(draft.id);
                  toast.success("Silindi");
                  setOverflowOpen(false);
                  router.push(backHref);
                }}
              >
                <Trash2 /> Sil
              </button>
            </PopoverContent>
          </Popover>
        </div>
      </header>

      <div
        className={cn(
          "grid gap-4",
          focusEditorLayout
            ? "lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-6"
            : "lg:grid lg:grid-cols-[1fr_280px] lg:gap-4 lg:min-h-0 lg:flex-1 lg:overflow-hidden"
        )}
      >
        <div
          className={cn(
            "min-w-0 space-y-4 lg:space-y-2",
            focusEditorLayout &&
              "lg:flex lg:flex-1 lg:min-h-0 lg:flex-col"
          )}
        >
          {/* Inline meta fields (form fields not marked as meta) */}
          {cfg.fields.filter((f) => !f.meta).length > 0 && (
            <div
              className={cn(
                "space-y-4 rounded-xl border border-border bg-card p-5",
                focusEditorLayout && "lg:shrink-0"
              )}
            >
              {cfg.fields
                .filter((f) => !f.meta)
                .map((f) => (
                  <FieldEditor
                    key={f.key}
                    field={f}
                    value={draft.fields[f.key]}
                    onChange={(v) => setField(f.key, v)}
                  />
                ))}
            </div>
          )}

          {/* Markdown body — başlık doğrudan metnin üstünde, aynı kart */}
          <div
            className={cn(
              "rounded-none px-1.5 pt-4 pb-2 sm:rounded-xl sm:px-5 sm:py-5",
              focusEditorLayout
                ? "bg-card lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-hidden lg:px-4 lg:pt-3 lg:pb-0"
                : "bg-transparent sm:bg-card"
            )}
          >
            <div className={cn(focusEditorLayout && "lg:shrink-0")}>
            <div className="flex items-center gap-3 mb-3 lg:mb-2 [touch-action:manipulation]">
              <EmojiPicker
                value={draft.emoji}
                onChange={setEmoji}
                size="md"
                align="start"
                fallback={
                  <span style={{ color: cfg.colorVar }}>
                    <Icon className="h-5 w-5" />
                  </span>
                }
              />
              <Input
                value={draft.title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={`${cfg.label} adı`}
                aria-label="Başlık"
                className={cn(
                  "min-w-0 flex-1 border-0 bg-transparent px-0 py-0.5 shadow-none h-auto",
                  "text-2xl sm:text-3xl font-display font-semibold tracking-tight leading-tight",
                  "focus-visible:ring-0 focus-visible:ring-offset-0",
                  "placeholder:text-muted-foreground/40"
                )}
              />
            </div>
            <div
              className="mb-4 flex min-w-0 flex-col gap-2 min-[480px]:flex-row min-[480px]:items-center min-[480px]:gap-2 lg:mb-3"
              title={createdMetaFull}
            >
              <p className="m-0 flex min-w-0 flex-wrap items-center gap-x-0 text-[11px] leading-snug text-muted-foreground tabular-nums min-[480px]:shrink">
                <time dateTime={new Date(draft.createdAt).toISOString()} className="whitespace-nowrap">
                  {createdAtFormatted}
                </time>
                <span
                  aria-hidden
                  className="mx-2 h-[1em] min-h-[12px] w-px shrink-0 bg-border/80"
                  role="presentation"
                />
                <span>{bodyWordCount.toLocaleString("tr-TR")} kelime</span>
              </p>
              <div
                className="h-px w-full min-h-px shrink-0 bg-border/70 min-[480px]:min-w-[2rem] min-[480px]:flex-1 min-[480px]:self-center"
                role="presentation"
                aria-hidden
              />
            </div>
            </div>
            <MarkdownEditor
              toolbarPortal={editorToolbarHost}
              value={draft.content}
              onChange={setContent}
              focusMode={focusEditorLayout}
              fillHeight={focusEditorLayout}
              chapterId={focusEditorLayout ? draft.id : undefined}
            />
          </div>
        </div>

        {/* Side panel */}
        <aside
          className={cn(
            "space-y-4",
            focusEditorLayout && "w-full shrink-0 lg:max-w-3xl lg:mx-auto lg:pb-6"
          )}
        >
          {focusEditorLayout ? (
            <>
              <div className="rounded-xl border border-border bg-card p-4 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Takma Adlar
                </div>
                <TagInput
                  value={Array.isArray(draft.fields.aliases) ? (draft.fields.aliases as string[]) : []}
                  onChange={(v) => setField("aliases", v)}
                  placeholder="Enter ile ekle"
                />
                <p className="text-[10px] text-muted-foreground leading-relaxed">
                  Akıllı Bağlantı bu isimleri de tanır. Örn: kısa ad, lakap, eski isim.
                </p>
              </div>
              {!isChapter && (
                <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <GitMerge className="h-3.5 w-3.5" />
                    Soy Ağacı &amp; İlişkiler
                  </div>
                  <RelationsPanel entity={draft} />
                </div>
              )}
              <ChapterSidebar
                entity={draft}
                surface={isChapter ? "chapter" : "document"}
                onNoteDeleted={async (noteId) => {
                  const { findMarkerUnit } = await import("@/lib/inline-notes");
                  const order = Array.isArray(draft.fields.inlineNoteOrder)
                    ? (draft.fields.inlineNoteOrder as string[])
                    : [];
                  const ordinal = order.indexOf(noteId);
                  if (ordinal === -1) return;
                  const unit = findMarkerUnit(draft.content, ordinal);
                  const nextContent = unit
                    ? draft.content.slice(0, unit.start) + draft.content.slice(unit.end)
                    : draft.content;
                  const nextOrder = order.slice();
                  nextOrder.splice(ordinal, 1);
                  const next: BaseEntity = {
                    ...draft,
                    content: nextContent,
                    fields: { ...draft.fields, inlineNoteOrder: nextOrder },
                  };
                  setDraft(next);
                  debouncedPersist(next);
                }}
              />
            </>
          ) : (
            <RelatedPanel entity={draft} />
          )}
        </aside>
      </div>
    </div>
  );
}

function FieldEditor({
  field,
  value,
  onChange,
}: {
  field: import("@/lib/entity-config").EntityField;
  value: string | string[] | number | undefined;
  onChange: (v: string | string[] | number | undefined) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={`f-${field.key}`}>{field.label}</Label>
      {field.type === "select" ? (
        <Select value={(value as string) || ""} onValueChange={(v) => onChange(v || undefined)}>
          <SelectTrigger id={`f-${field.key}`}>
            <SelectValue placeholder="Seç..." />
          </SelectTrigger>
          <SelectContent>
            {field.options?.map((opt) => (
              <SelectItem key={opt} value={opt}>
                {opt}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : field.type === "textarea" ? (
        <Textarea
          id={`f-${field.key}`}
          value={(value as string) ?? ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
          rows={3}
        />
      ) : field.type === "longtext" ? (
        <Textarea
          id={`f-${field.key}`}
          value={(value as string) ?? ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
          rows={6}
        />
      ) : field.type === "number" ? (
        <Input
          id={`f-${field.key}`}
          type="number"
          value={(value as number) ?? ""}
          onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
          placeholder={field.placeholder}
        />
      ) : (
        <Input
          id={`f-${field.key}`}
          value={(value as string) ?? ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
        />
      )}
      {field.hint && <p className="text-[11px] text-muted-foreground">{field.hint}</p>}
    </div>
  );
}
