"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowUpRight,
  LayoutGrid,
  LayoutList,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { db, deleteEntity, togglePinned } from "@/lib/db";
import { ENTITY_CONFIG, configForCollection } from "@/lib/entity-config";
import type { BaseEntity, BuiltInEntityType, Collection } from "@/lib/types";
import { cn, countWords, formatRelative } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/page-header";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { CreateEntityDialog, type CreateTarget } from "@/components/create-entity-dialog";
import { CollectionDialog } from "@/components/collection-dialog";
import { toast } from "sonner";

const CARD_OV_ITEM =
  "flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm text-left outline-none transition-colors hover:bg-accent hover:text-accent-foreground [&_svg]:size-4 [touch-action:manipulation]";
const CARD_OV_DEL =
  "flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm text-left outline-none transition-colors text-destructive hover:bg-destructive/10 [touch-action:manipulation]";

type Source =
  | { kind: "type"; type: BuiltInEntityType }
  | { kind: "collection"; collection: Collection };

interface Props {
  source: Source;
}

export function EntityList({ source }: Props) {
  const cfg =
    source.kind === "type"
      ? ENTITY_CONFIG[source.type]
      : configForCollection(source.collection);
  const Icon = cfg.icon;
  const [open, setOpen] = React.useState(false);
  const [collDialogOpen, setCollDialogOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [view, setView] = React.useState<"grid" | "list">("grid");

  const items = useLiveQuery(
    async () => {
      const all =
        source.kind === "type"
          ? await db.entities
              .where("type")
              .equals(source.type)
              .filter((e) => !e.archived)
              .toArray()
          : await db.entities
              .where("collectionId")
              .equals(source.collection.id)
              .filter((e) => !e.archived)
              .toArray();
      return all.sort((a, b) => {
        if ((b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) !== 0) return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
        return b.updatedAt - a.updatedAt;
      });
    },
    [source]
  ) ?? [];

  const createTarget: CreateTarget =
    source.kind === "type"
      ? { kind: "type", type: source.type }
      : { kind: "collection", collectionId: source.collection.id };

  const detailHrefBase =
    source.kind === "type" ? `/${source.type}` : `/c/${source.collection.id}`;

  const filtered = React.useMemo(() => {
    if (!query.trim()) return items;
    const q = query.toLowerCase();
    return items.filter((e) =>
      e.title.toLowerCase().includes(q) ||
      e.content.toLowerCase().includes(q) ||
      e.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [items, query]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10 py-8 lg:py-10 space-y-6">
      <PageHeader
        eyebrow={
          <>
            <Icon className="h-3.5 w-3.5" style={{ color: cfg.colorVar }} /> {items.length} öğe
          </>
        }
        title={
          source.kind === "collection" && source.collection.emoji ? (
            <>
              <span className="mr-2">{source.collection.emoji}</span>
              {cfg.pluralLabel}
            </>
          ) : (
            cfg.pluralLabel
          )
        }
        description={cfg.description}
        accentColor={cfg.colorVar}
        actions={
          <>
            {source.kind === "collection" && (
              <Button variant="outline" onClick={() => setCollDialogOpen(true)}>
                <Pencil /> Kategoriyi düzenle
              </Button>
            )}
            <Button onClick={() => setOpen(true)}>
              <Plus /> {cfg.addLabel}
            </Button>
          </>
        }
      />

      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`${cfg.pluralLabel} içinde ara...`}
            className="pl-9"
          />
        </div>
        <div className="inline-flex rounded-md border border-border p-0.5 bg-muted ml-auto">
          <button
            onClick={() => setView("grid")}
            className={cn(
              "px-2.5 py-1 text-xs rounded inline-flex items-center gap-1",
              view === "grid" ? "bg-background shadow-sm" : "text-muted-foreground"
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> Kart
          </button>
          <button
            onClick={() => setView("list")}
            className={cn(
              "px-2.5 py-1 text-xs rounded inline-flex items-center gap-1",
              view === "list" ? "bg-background shadow-sm" : "text-muted-foreground"
            )}
          >
            <LayoutList className="h-3.5 w-3.5" /> Liste
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Icon className="h-6 w-6" style={{ color: cfg.colorVar }} />}
          title={items.length === 0 ? cfg.emptyTitle : "Aradığın bulunamadı"}
          description={items.length === 0 ? cfg.emptyBody : "Farklı bir kelime dene."}
          action={
            items.length === 0 && (
              <Button onClick={() => setOpen(true)}>
                <Plus /> {cfg.addLabel}
              </Button>
            )
          }
        />
      ) : view === "grid" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {filtered.map((e) => (
            <EntityCard key={e.id} entity={e} cfg={cfg} hrefBase={detailHrefBase} />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-card divide-y divide-border overflow-hidden">
          {filtered.map((e) => (
            <EntityRow key={e.id} entity={e} cfg={cfg} hrefBase={detailHrefBase} />
          ))}
        </div>
      )}

      <CreateEntityDialog open={open} onOpenChange={setOpen} initialTarget={createTarget} />
      {source.kind === "collection" && (
        <CollectionDialog
          open={collDialogOpen}
          onOpenChange={setCollDialogOpen}
          collection={source.collection}
        />
      )}
    </div>
  );
}

function EntityCard({
  entity,
  cfg,
  hrefBase,
}: {
  entity: BaseEntity;
  cfg: import("@/lib/entity-config").EntityTypeConfig;
  hrefBase: string;
}) {
  const Icon = cfg.icon;
  return (
    <div className="group relative rounded-xl border border-border bg-card overflow-hidden transition-all hover:shadow-md hover:-translate-y-0.5">
      <Link href={`${hrefBase}/${entity.id}`} className="block p-4 pb-3">
        <div className="flex items-start justify-between gap-2">
          <div
            className="grid place-items-center w-9 h-9 rounded-lg shrink-0 text-lg"
            style={{
              background: `color-mix(in oklch, ${cfg.colorVar} 18%, transparent)`,
              color: cfg.colorVar,
            }}
          >
            {entity.emoji ? entity.emoji : <Icon className="h-4 w-4" />}
          </div>
          {entity.pinned && (
            <Pin className="h-3.5 w-3.5 text-warning shrink-0" />
          )}
        </div>
        <div className="mt-3 font-display font-medium text-base leading-tight line-clamp-2">
          {entity.title || "Adsız"}
        </div>
        {entity.subtitle && (
          <div className="text-xs text-muted-foreground line-clamp-1">{entity.subtitle}</div>
        )}
        <p className="mt-2 text-xs text-muted-foreground line-clamp-3 leading-relaxed">
          {summaryFor(entity)}
        </p>
        <div className="mt-3 flex items-center gap-2 text-[11px] text-muted-foreground flex-wrap">
          <span>{formatRelative(entity.updatedAt)}</span>
          {entity.type === "chapter" && (
            <Badge variant="muted">{countWords(entity.content).toLocaleString("tr-TR")} kelime</Badge>
          )}
          {entity.type === "note" && entity.fields.anchorEntityId && <AnchorBadge entity={entity} />}
          {entity.tags.slice(0, 2).map((t) => (
            <Badge key={t} variant="outline">
              #{t}
            </Badge>
          ))}
        </div>
      </Link>
      <CardActions entity={entity} />
    </div>
  );
}

function EntityRow({
  entity,
  cfg,
  hrefBase,
}: {
  entity: BaseEntity;
  cfg: import("@/lib/entity-config").EntityTypeConfig;
  hrefBase: string;
}) {
  const Icon = cfg.icon;
  return (
    <div className="group flex items-center gap-3 px-4 py-3 hover:bg-accent/50 transition-colors">
      <Link href={`${hrefBase}/${entity.id}`} className="flex items-center gap-3 flex-1 min-w-0">
        <div
          className="grid place-items-center w-8 h-8 rounded-md shrink-0 text-base"
          style={{
            background: `color-mix(in oklch, ${cfg.colorVar} 18%, transparent)`,
            color: cfg.colorVar,
          }}
        >
          {entity.emoji ? entity.emoji : <Icon className="h-3.5 w-3.5" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-medium truncate">{entity.title || "Adsız"}</span>
            {entity.pinned && <Pin className="h-3 w-3 text-warning" />}
          </div>
          <div className="text-xs text-muted-foreground truncate">{summaryFor(entity)}</div>
        </div>
        <div className="shrink-0 hidden sm:flex items-center gap-2 text-[11px] text-muted-foreground">
          {entity.type === "chapter" && (
            <span className="tabular-nums">{countWords(entity.content)} kel.</span>
          )}
          <span>{formatRelative(entity.updatedAt)}</span>
        </div>
        <ArrowUpRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100" />
      </Link>
    </div>
  );
}

function CardActions({ entity }: { entity: BaseEntity }) {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="absolute top-2 right-2 z-20 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 [touch-action:manipulation]">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onPointerDown={(e) => e.stopPropagation()}
            aria-label="İşlemler"
          >
            <span className="text-muted-foreground">⋯</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="w-44 p-1"
          onOpenAutoFocus={(e) => e.preventDefault()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className={CARD_OV_ITEM}
            onClick={() => {
              void togglePinned(entity.id);
              setOpen(false);
            }}
          >
            {entity.pinned ? <PinOff /> : <Pin />}
            {entity.pinned ? "Sabitlemeyi kaldır" : "Sabitle"}
          </button>
          <hr className="my-1 border-border" />
          <button
            type="button"
            className={CARD_OV_DEL}
            onClick={async () => {
              if (!confirm(`"${entity.title}" silinsin mi? Bu geri alınamaz.`)) return;
              await deleteEntity(entity.id);
              toast.success("Silindi");
              setOpen(false);
            }}
          >
            <Trash2 /> Sil
          </button>
        </PopoverContent>
      </Popover>
    </div>
  );
}

function AnchorBadge({ entity }: { entity: BaseEntity }) {
  const router = useRouter();
  const anchorId = entity.fields.anchorEntityId;
  const anchor = useLiveQuery<BaseEntity | undefined>(
    async () => (typeof anchorId === "string" ? await db.entities.get(anchorId) : undefined),
    [anchorId]
  );
  if (!anchor) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        router.push(`/${anchor.type}/${anchor.id}`);
      }}
      className="inline-flex items-center gap-1 rounded-md bg-warning/15 text-warning px-1.5 py-0.5 text-[10px] font-medium hover:bg-warning/25 transition-colors"
      title={`Aç: ${anchor.title}`}
    >
      📎 {anchor.title.slice(0, 20)}
    </button>
  );
}

function summaryFor(entity: BaseEntity): string {
  // Try common fields first.
  const sumKeys = ["summary", "appearance", "personality", "geography", "rules"] as const;
  for (const k of sumKeys) {
    const v = entity.fields[k];
    if (typeof v === "string" && v.trim()) return v.replace(/\s+/g, " ").slice(0, 160);
  }
  const stripped = entity.content
    .replace(/^#+\s.*$/gm, "")
    .replace(/[*_`>#-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return stripped.slice(0, 160) || "Henüz içerik yok.";
}
