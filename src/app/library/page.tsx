"use client";
import * as React from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { Library, Search, Sparkles } from "lucide-react";
import { db } from "@/lib/db";
import { ENTITY_CONFIG, ENTITY_ORDER, configForCollection } from "@/lib/entity-config";
import type { BaseEntity, BuiltInEntityType, Collection } from "@/lib/types";
import { formatRelative } from "@/lib/utils";
import { getIcon } from "@/lib/icon-set";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/ui/empty-state";

type Filter = { kind: "all" } | { kind: "type"; type: BuiltInEntityType } | { kind: "collection"; collectionId: string };

export default function LibraryPage() {
  const all = useLiveQuery(() => db.entities.filter((e) => !e.archived).toArray(), []) ?? [];
  const collections = useLiveQuery(
    async () => (await db.collections.filter((c) => !c.archived).toArray()).sort((a, b) => a.order - b.order),
    []
  ) ?? [];
  const [query, setQuery] = React.useState("");
  const [filter, setFilter] = React.useState<Filter>({ kind: "all" });

  const collectionMap = React.useMemo(() => {
    const m = new Map<string, Collection>();
    for (const c of collections) m.set(c.id, c);
    return m;
  }, [collections]);

  const filtered = React.useMemo(() => {
    let xs = all;
    if (filter.kind === "type") xs = xs.filter((e) => e.type === filter.type);
    else if (filter.kind === "collection") xs = xs.filter((e) => e.collectionId === filter.collectionId);
    if (query.trim()) {
      const q = query.toLowerCase();
      xs = xs.filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          e.content.toLowerCase().includes(q) ||
          e.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    return [...xs].sort((a, b) => b.updatedAt - a.updatedAt);
  }, [all, query, filter]);

  const counts: Record<string, number> = { all: all.length };
  for (const t of ENTITY_ORDER) counts[t] = all.filter((e) => e.type === t).length;
  for (const c of collections) counts[`c:${c.id}`] = all.filter((e) => e.collectionId === c.id).length;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10 py-8 lg:py-10 space-y-6">
      <PageHeader
        eyebrow={
          <>
            <Library className="h-3.5 w-3.5" /> {all.length} öğe
          </>
        }
        title="Tüm evren"
        description="Bütün karakterler, mekanlar, bölümler ve notlar tek bir yerde. Filtrele, ara, dolaş."
      />

      <div className="flex flex-col gap-3">
        <div className="relative max-w-xl">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tüm evrende ara..."
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <FilterPill
            active={filter.kind === "all"}
            onClick={() => setFilter({ kind: "all" })}
            count={counts.all}
            label="Tümü"
          />
          {ENTITY_ORDER.map((t) => {
            const cfg = ENTITY_CONFIG[t];
            const Icon = cfg.icon;
            return (
              <FilterPill
                key={t}
                active={filter.kind === "type" && filter.type === t}
                onClick={() => setFilter({ kind: "type", type: t })}
                label={cfg.pluralLabel}
                count={counts[t]}
                color={cfg.colorVar}
                icon={<Icon className="h-3 w-3" />}
              />
            );
          })}
          {collections.map((c) => {
            const Icon = getIcon(c.icon);
            return (
              <FilterPill
                key={c.id}
                active={filter.kind === "collection" && filter.collectionId === c.id}
                onClick={() => setFilter({ kind: "collection", collectionId: c.id })}
                label={c.pluralName ?? c.name}
                count={counts[`c:${c.id}`] || 0}
                color={c.color}
                icon={c.emoji ? <span>{c.emoji}</span> : <Icon className="h-3 w-3" />}
              />
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Library className="h-6 w-6" />}
          title={all.length === 0 ? "Evrenin henüz boş" : "Sonuç yok"}
          description={
            all.length === 0
              ? "Soldan veya panodan ilk öğeni ekleyerek başla."
              : "Farklı bir kelime veya filtre dene."
          }
        />
      ) : (
        <div className="rounded-xl border border-border bg-card divide-y divide-border overflow-hidden">
          {filtered.map((e) => (
            <LibRow key={e.id} entity={e} collectionMap={collectionMap} />
          ))}
        </div>
      )}
    </div>
  );
}

function FilterPill({
  active,
  onClick,
  label,
  count,
  color,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
  color?: string;
  icon?: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors " +
        (active
          ? "border-foreground/30 bg-accent text-foreground"
          : "border-border text-muted-foreground hover:bg-accent/60 hover:text-foreground")
      }
      style={active && color ? { color } : undefined}
    >
      {icon}
      {label}
      <span className="text-[10px] rounded-full bg-muted px-1.5 py-0.5 text-muted-foreground tabular-nums">
        {count}
      </span>
    </button>
  );
}

function LibRow({
  entity,
  collectionMap,
}: {
  entity: BaseEntity;
  collectionMap: Map<string, Collection>;
}) {
  const isCustom = entity.type === "custom";
  const collection = isCustom && entity.collectionId ? collectionMap.get(entity.collectionId) : undefined;
  const cfg = !isCustom ? ENTITY_CONFIG[entity.type as BuiltInEntityType] : null;
  const accentColor = collection?.color ?? cfg?.colorVar ?? "var(--muted-foreground)";
  const label = collection?.name ?? cfg?.label ?? "Özel";
  const Icon = collection ? getIcon(collection.icon) : cfg?.icon ?? Sparkles;
  const href = isCustom ? `/c/${entity.collectionId}/${entity.id}` : `/${entity.type}/${entity.id}`;

  return (
    <Link
      href={href}
      className="flex items-center gap-3 px-4 py-3 hover:bg-accent/50 transition-colors"
    >
      <div
        className="grid place-items-center w-8 h-8 rounded-md shrink-0 text-base"
        style={{
          background: `color-mix(in oklch, ${accentColor} 18%, transparent)`,
          color: accentColor,
        }}
      >
        {entity.emoji ? entity.emoji : <Icon className="h-3.5 w-3.5" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="font-medium truncate">{entity.title || "Adsız"}</div>
        {entity.subtitle && (
          <div className="text-xs text-muted-foreground truncate">{entity.subtitle}</div>
        )}
      </div>
      <div className="hidden sm:flex items-center gap-2 text-[11px] text-muted-foreground shrink-0">
        {entity.tags.slice(0, 3).map((t) => (
          <Badge key={t} variant="outline">
            #{t}
          </Badge>
        ))}
        <Badge variant="muted">{label}</Badge>
        <span>{formatRelative(entity.updatedAt)}</span>
      </div>
    </Link>
  );
}
