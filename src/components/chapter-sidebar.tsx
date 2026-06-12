"use client";
import * as React from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ExternalLink,
  Link2,
  ListTree,
  Pencil,
  Sparkles,
  StickyNote,
  Target,
  Trash2,
  Zap,
} from "lucide-react";
import { db, deleteEntity } from "@/lib/db";
import { ENTITY_CONFIG } from "@/lib/entity-config";
import { extractHeadings, extractWikiLinks } from "@/lib/markdown";
import { buildMentionScanner } from "@/lib/smart-links";
import type { BaseEntity, BuiltInEntityType, Collection } from "@/lib/types";
import { Progress } from "./ui/progress";
import { cn, countWords } from "@/lib/utils";
import { InlineNoteDialog } from "./inline-note-dialog";
import { Button } from "./ui/button";
import { toast } from "sonner";

interface Props {
  entity: BaseEntity;
  /** When provided, called after a note is deleted so the parent can clean up its marker. */
  onNoteDeleted?: (noteId: string) => void;
  /** Bölüm sayfası vs senin kategorinden bir öğe — not kartı başlığı buna göre değişir */
  surface?: "chapter" | "document";
}

export function ChapterSidebar({ entity, onNoteDeleted, surface = "chapter" }: Props) {
  const [editingNoteId, setEditingNoteId] = React.useState<string | null>(null);
  const all =
    useLiveQuery(() => db.entities.filter((e) => !e.archived).toArray(), []) ?? [];
  const collections =
    useLiveQuery(() => db.collections.filter((c) => !c.archived).toArray(), []) ?? [];

  const collectionMap = React.useMemo(() => new Map(collections.map((c) => [c.id, c])), [collections]);

  const linkedTitles = React.useMemo(() => {
    // Prefer sidecar (post-migration); fall back to extractWikiLinks for unmigrated content
    const sidecar = entity.fields.inlineWikiOrder;
    if (Array.isArray(sidecar)) {
      return (sidecar as string[]).map((s) => s.toLowerCase());
    }
    return extractWikiLinks(entity.content).map((s) => s.toLowerCase());
  }, [entity.content, entity.fields.inlineWikiOrder]);

  const linkedTitleSet = React.useMemo(() => new Set(linkedTitles), [linkedTitles]);

  /** İsim eşleşmesi ile çözülen her şey — RelatedPanel ile aynı mantık */
  const linkedEntities = React.useMemo(
    () =>
      all.filter((e) => e.id !== entity.id && linkedTitleSet.has(e.title.toLowerCase())),
    [all, entity.id, linkedTitleSet]
  );

  const sortByTitle = (xs: BaseEntity[]) =>
    [...xs].sort((a, b) => a.title.localeCompare(b.title, "tr"));

  const charactersMentioned = sortByTitle(linkedEntities.filter((e) => e.type === "character"));
  const locationsMentioned = sortByTitle(linkedEntities.filter((e) => e.type === "location"));
  const chaptersMentioned = sortByTitle(linkedEntities.filter((e) => e.type === "chapter"));
  const eventsMentioned = sortByTitle(linkedEntities.filter((e) => e.type === "event"));
  const systemsMentioned = sortByTitle(linkedEntities.filter((e) => e.type === "system"));
  const notesLinked = sortByTitle(linkedEntities.filter((e) => e.type === "note"));
  const customsLinked = sortByTitle(linkedEntities.filter((e) => e.type === "custom"));

  const referencedBy = React.useMemo(() => {
    const myTitle = entity.title.trim().toLowerCase();
    if (!myTitle) return [];
    const xs = all.filter((e) => {
      if (e.id === entity.id) return false;
      const sidecar = e.fields.inlineWikiOrder;
      if (Array.isArray(sidecar)) {
        return (sidecar as string[]).some((t) => t.toLowerCase() === myTitle);
      }
      return extractWikiLinks(e.content).some((l) => l.toLowerCase() === myTitle);
    });
    return [...xs].sort((a, b) => b.updatedAt - a.updatedAt);
  }, [all, entity]);

  /** Auto-detect unlinked entity mentions in the chapter text */
  const mentionScanner = React.useMemo(() => {
    const targets = all
      .filter((e) => e.id !== entity.id && e.type !== "note")
      .map((e) => ({
        id: e.id,
        title: e.title,
        type: e.type,
        collectionId: e.collectionId,
        colorVar: "var(--primary)",
      }));
    // Alias map from fields.aliases
    const aliasMap = new Map<string, string[]>();
    for (const e of all) {
      const a = Array.isArray(e.fields?.aliases) ? (e.fields.aliases as string[]) : [];
      if (a.length > 0) aliasMap.set(e.id, a);
    }
    return buildMentionScanner(targets, { aliases: aliasMap });
  }, [all, entity.id]);

  const unlinkedMentions = React.useMemo<BaseEntity[]>(() => {
    if (!mentionScanner) return [];
    const hits = mentionScanner(entity.content);
    const seen = new Set<string>();
    const result: BaseEntity[] = [];
    for (const hit of hits) {
      if (seen.has(hit.target.id)) continue;
      // Skip if already formally linked
      if (linkedTitleSet.has(hit.target.title.toLowerCase())) continue;
      seen.add(hit.target.id);
      const e = all.find((x) => x.id === hit.target.id);
      if (e) result.push(e);
    }
    return result.sort((a, b) => a.title.localeCompare(b.title, "tr"));
  }, [mentionScanner, entity.content, linkedTitleSet, all]);

  const inlineNotes = React.useMemo(() => {
    const order = Array.isArray(entity.fields.inlineNoteOrder)
      ? (entity.fields.inlineNoteOrder as string[])
      : [];
    const ordered: BaseEntity[] = [];
    const seen = new Set<string>();
    for (const id of order) {
      if (seen.has(id)) continue;
      const e = all.find((x) => x.id === id);
      if (e) {
        seen.add(id);
        ordered.push(e);
      }
    }
    return ordered;
  }, [all, entity.fields.inlineNoteOrder]);

  const headings = React.useMemo(() => extractHeadings(entity.content), [entity.content]);

  const wordCount = countWords(entity.content);
  const wordGoal = Number(entity.fields.wordGoal) || undefined;
  const wordPct = wordGoal ? Math.min(100, Math.round((wordCount / wordGoal) * 100)) : null;

  const notesSectionTitle =
    surface === "chapter" ? "Bu bölümdeki notlar" : "Bu sayfadaki notlar";

  const hasWikiLinks =
    charactersMentioned.length +
      locationsMentioned.length +
      chaptersMentioned.length +
      eventsMentioned.length +
      systemsMentioned.length +
      notesLinked.length +
      customsLinked.length >
    0;

  const showTips =
    inlineNotes.length === 0 &&
    !hasWikiLinks &&
    referencedBy.length === 0 &&
    headings.length === 0 &&
    unlinkedMentions.length === 0;

  return (
    <div className="space-y-4">
      {wordGoal && (
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
            <Target className="h-3.5 w-3.5" /> Bölüm hedefi
          </div>
          <div className="flex items-end justify-between mb-1.5">
            <span className="text-2xl font-display font-semibold tabular-nums">{wordCount.toLocaleString("tr-TR")}</span>
            <span className="text-xs text-muted-foreground tabular-nums">/ {wordGoal.toLocaleString("tr-TR")}</span>
          </div>
          <Progress value={wordPct ?? 0} indicatorClassName="bg-[var(--c-chapter)]" />
          <div className="mt-1 text-[11px] text-muted-foreground tabular-nums">
            %{wordPct ?? 0} tamam · {Math.max(0, wordGoal - wordCount).toLocaleString("tr-TR")} kelime kaldı
          </div>
        </div>
      )}

      {inlineNotes.length > 0 && (
        <Card title={notesSectionTitle} icon={<StickyNote className="h-3.5 w-3.5 text-warning" />}>
          <div className="space-y-1">
            {inlineNotes.map((n) => (
              <div
                key={n.id}
                className="group rounded-md px-2 py-1.5 hover:bg-accent transition-colors"
              >
                <div className="flex items-start gap-2">
                  <SidebarInkShell tone="warning">
                    <StickyNote className="h-3.5 w-3.5" aria-hidden />
                  </SidebarInkShell>
                  <button
                    type="button"
                    onClick={() => setEditingNoteId(n.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="font-medium text-xs truncate">{n.title || "Adsız"}</div>
                    {n.content && (
                      <div className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5 leading-snug">
                        {n.content.slice(0, 140)}
                      </div>
                    )}
                  </button>
                  <div className="flex items-center gap-0.5 opacity-60 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setEditingNoteId(n.id)}
                      title="Düzenle"
                      aria-label="Notu düzenle"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Link
                      href={`/note/${n.id}`}
                      className="inline-grid place-items-center h-7 w-7 rounded-md hover:bg-background"
                      title="Tam not sayfasını aç"
                      aria-label="Tam not sayfasını aç"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={async () => {
                        if (!confirm("Bu not silinsin mi? (İşaret de metinden silinir)")) return;
                        await deleteEntity(n.id);
                        toast.success("Not silindi");
                        onNoteDeleted?.(n.id);
                      }}
                      title="Sil"
                      aria-label="Notu sil"
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {editingNoteId && (
        <InlineNoteDialog
          mode="edit"
          open={!!editingNoteId}
          onOpenChange={(o) => {
            if (!o) setEditingNoteId(null);
          }}
          noteId={editingNoteId}
          onDeleted={() => {
            const id = editingNoteId;
            setEditingNoteId(null);
            if (id) onNoteDeleted?.(id);
          }}
        />
      )}

      {hasWikiLinks && (
        <Card title="Bağlantılar" icon={<Link2 className="h-3.5 w-3.5 text-primary" />}>
          <WikiBucket label="Karakterler" entities={charactersMentioned} collectionMap={collectionMap} />
          <WikiBucket label="Mekanlar" entities={locationsMentioned} collectionMap={collectionMap} />
          <WikiBucket label="Bölümler" entities={chaptersMentioned} collectionMap={collectionMap} />
          <WikiBucket label="Olaylar" entities={eventsMentioned} collectionMap={collectionMap} />
          <WikiBucket label="Sistemler" entities={systemsMentioned} collectionMap={collectionMap} />
          <WikiBucket label="Notlar" entities={notesLinked} collectionMap={collectionMap} />
          <WikiBucket label="Kategori öğeleri" entities={customsLinked} collectionMap={collectionMap} />
        </Card>
      )}

      {unlinkedMentions.length > 0 && (
        <Card
          title="Bağlantısız Geçişler"
          icon={<Zap className="h-3.5 w-3.5 text-amber-500" />}
        >
          <p className="text-[10px] text-muted-foreground leading-relaxed mb-2">
            Metinde adı geçen ama henüz bağlanmamış öğeler. Araçlar → Akıllı Bağlantı ile hepsini bağla.
          </p>
          <div className="space-y-1">
            {unlinkedMentions.map((e) => (
              <WikiLinkRow key={e.id} entity={e} collectionMap={collectionMap} />
            ))}
          </div>
        </Card>
      )}

      {referencedBy.length > 0 && (
        <Card title="Burayı işaret edenler" icon={<Link2 className="h-3.5 w-3.5 text-muted-foreground" />}>
          <div className="space-y-1">
            {referencedBy.map((e) => (
              <WikiLinkRow key={e.id} entity={e} collectionMap={collectionMap} />
            ))}
          </div>
        </Card>
      )}

      {headings.length > 0 && (
        <Card title="Başlıklar" icon={<ListTree className="h-3.5 w-3.5" />}>
          <ul className="space-y-0.5">
            {headings.map((h, i) => (
              <li
                key={i}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors truncate"
                style={{ paddingLeft: `${(h.level - 1) * 10}px` }}
              >
                <span className="text-[10px] mr-1 opacity-60">H{h.level}</span>
                {h.text}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {showTips && (
        <div className="rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground space-y-2">
          <div className="font-medium text-foreground/80 inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" /> İpuçları
          </div>
          <ul className="space-y-1 list-disc pl-4">
            <li>
              Sağ üstteki <b className="text-foreground">Araçlar</b> düğmesinden{" "}
              <b className="text-warning">Not ekle</b> ile o cümleye not iliştir.
            </li>
            <li>
              <code className="font-mono text-[10px] bg-muted px-1 rounded">[[isim]]</code> yazınca bağlantılar burada
              listelenir (veya <b className="text-primary">Bağla</b> ile seç).
            </li>
            <li>Başlık (## ...) ekleyince burada içindekiler görünür.</li>
          </ul>
        </div>
      )}
    </div>
  );
}

function entityHref(e: BaseEntity): string {
  if (e.type === "custom" && e.collectionId) return `/c/${e.collectionId}/${e.id}`;
  return `/${e.type}/${e.id}`;
}

function entityAccent(e: BaseEntity, collectionMap: Map<string, Collection>): string {
  if (e.type === "custom") {
    const c = e.collectionId ? collectionMap.get(e.collectionId) : undefined;
    return c?.color ?? "var(--primary)";
  }
  if (e.type === "note") return ENTITY_CONFIG.note.colorVar;
  const cfg = ENTITY_CONFIG[e.type as BuiltInEntityType];
  return cfg?.colorVar ?? "var(--primary)";
}

function entityTypeLabel(e: BaseEntity, collectionMap: Map<string, Collection>): string {
  if (e.type === "custom") {
    const c = e.collectionId ? collectionMap.get(e.collectionId) : undefined;
    return c?.pluralName ?? c?.name ?? "Kategori öğesi";
  }
  if (e.type in ENTITY_CONFIG) return ENTITY_CONFIG[e.type as BuiltInEntityType].label;
  return e.type;
}

/** Editördeki inline note/wiki pill ile aynı “mürekkep kutusu” hissi */
function SidebarInkShell({
  tone,
  accent,
  children,
}: {
  tone?: "warning";
  accent?: string;
  children: React.ReactNode;
}) {
  if (tone === "warning") {
    return (
      <span
        className={cn(
          "inline-grid place-items-center rounded-[4px] shrink-0 mt-0.5",
          "h-[22px] w-[22px]",
          "bg-[color-mix(in_oklch,var(--warning)_22%,transparent)]",
          "shadow-[inset_0_0_0_1px_color-mix(in_oklch,var(--warning)_50%,transparent)]",
          "text-warning"
        )}
      >
        {children}
      </span>
    );
  }
  const c = accent ?? "var(--primary)";
  return (
    <span
      className="inline-grid place-items-center rounded-[4px] shrink-0 mt-0.5 h-[22px] w-[22px]"
      style={{
        backgroundColor: `color-mix(in oklch, ${c} 22%, transparent)`,
        boxShadow: `inset 0 0 0 1px color-mix(in oklch, ${c} 50%, transparent)`,
        color: c,
      }}
    >
      {children}
    </span>
  );
}

function WikiLinkRow({
  entity: ent,
  collectionMap,
}: {
  entity: BaseEntity;
  collectionMap: Map<string, Collection>;
}) {
  const href = entityHref(ent);
  const accent = entityAccent(ent, collectionMap);
  const subtitle = entityTypeLabel(ent, collectionMap);
  const LineIcon =
    ent.type === "custom"
      ? null
      : ENTITY_CONFIG[ent.type as BuiltInEntityType]?.icon ?? Link2;

  return (
    <div className="group rounded-md px-2 py-1.5 hover:bg-accent transition-colors">
      <div className="flex items-start gap-2">
        <SidebarInkShell accent={accent}>
          {LineIcon ? (
            <LineIcon className="h-3.5 w-3.5" aria-hidden />
          ) : (
            <Link2 className="h-3.5 w-3.5" aria-hidden />
          )}
        </SidebarInkShell>
        <Link href={href} className="min-w-0 flex-1 text-left">
          <div className="font-medium text-xs truncate">{ent.title || "Adsız"}</div>
          <div className="text-[11px] text-muted-foreground mt-0.5 leading-snug">{subtitle}</div>
        </Link>
        <Link
          href={href}
          className="inline-grid place-items-center h-7 w-7 shrink-0 rounded-md opacity-60 group-hover:opacity-100 hover:bg-background transition-opacity"
          title="Sayfayı aç"
          aria-label="Sayfayı aç"
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}

function WikiBucket({
  label,
  entities,
  collectionMap,
}: {
  label: string;
  entities: BaseEntity[];
  collectionMap: Map<string, Collection>;
}) {
  if (entities.length === 0) return null;
  return (
    <div className="mb-3 last:mb-0">
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground/80 mb-1.5 px-0.5">
        {label}
      </div>
      <div className="space-y-1">
        {entities.map((e) => (
          <WikiLinkRow key={e.id} entity={e} collectionMap={collectionMap} />
        ))}
      </div>
    </div>
  );
}

function Card({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
        {icon} {title}
      </div>
      {children}
    </div>
  );
}
