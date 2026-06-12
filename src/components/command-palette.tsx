"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "./ui/command";
import { db } from "@/lib/db";
import { ENTITY_CONFIG, ENTITY_ORDER } from "@/lib/entity-config";
import { getIcon } from "@/lib/icon-set";
import type { CreateTarget } from "./create-entity-dialog";
import {
  ArrowRight,
  Cog,
  GitMerge,
  LayoutDashboard,
  Library,
  Plus,
  Sparkles,
} from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (target: CreateTarget) => void;
}

export function CommandPalette({ open, onOpenChange, onCreate }: Props) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");

  const entities = useLiveQuery(
    async () => db.entities.filter((e) => !e.archived).toArray(),
    []
  ) ?? [];

  const collections = useLiveQuery(
    async () => (await db.collections.filter((c) => !c.archived).toArray()).sort((a, b) => a.order - b.order),
    []
  ) ?? [];

  const matches = React.useMemo(() => {
    if (!query.trim()) return entities.slice(0, 8);
    const q = query.toLowerCase();
    return entities
      .filter((e) =>
        e.title.toLowerCase().includes(q) ||
        e.content.toLowerCase().includes(q) ||
        e.tags.some((t) => t.toLowerCase().includes(q))
      )
      .slice(0, 12);
  }, [entities, query]);

  const go = (path: string) => {
    onOpenChange(false);
    setQuery("");
    router.push(path);
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput
        placeholder="Karakter, mekan, bölüm ara veya komut yaz..."
        value={query}
        onValueChange={setQuery}
      />
      <CommandList>
        <CommandEmpty>Sonuç yok. Yeni bir şey yarat:</CommandEmpty>

        {matches.length > 0 && (
          <CommandGroup heading="Sonuçlar">
            {matches.map((e) => {
              const isCustom = e.type === "custom";
              const coll = isCustom ? collections.find((c) => c.id === e.collectionId) : undefined;
              const Icon = isCustom
                ? getIcon(coll?.icon)
                : ENTITY_CONFIG[e.type as Exclude<typeof e.type, "custom">]?.icon ?? Sparkles;
              const color = isCustom ? coll?.color : ENTITY_CONFIG[e.type as Exclude<typeof e.type, "custom">]?.colorVar;
              const label = isCustom ? coll?.name ?? "Özel" : ENTITY_CONFIG[e.type as Exclude<typeof e.type, "custom">]?.label;
              const href = isCustom ? `/c/${e.collectionId}/${e.id}` : `/${e.type}/${e.id}`;
              return (
                <CommandItem
                  key={e.id}
                  value={`${e.title}-${e.id}`}
                  onSelect={() => go(href)}
                >
                  {e.emoji ? (
                    <span className="text-base leading-none w-4 h-4 grid place-items-center">{e.emoji}</span>
                  ) : (
                    <Icon style={{ color }} />
                  )}
                  <span className="flex-1 truncate">{e.title || "Adsız"}</span>
                  <span className="text-[11px] text-muted-foreground">{label}</span>
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}

        <CommandSeparator />

        <CommandGroup heading="Hızlı oluştur">
          {ENTITY_ORDER.map((type) => {
            const cfg = ENTITY_CONFIG[type];
            const Icon = cfg.icon;
            return (
              <CommandItem
                key={type}
                value={`yeni ${cfg.label.toLowerCase()}`}
                onSelect={() => {
                  onOpenChange(false);
                  setQuery("");
                  onCreate({ kind: "type", type });
                }}
              >
                <Plus />
                <span className="flex-1">
                  Yeni <span style={{ color: cfg.colorVar }}>{cfg.label.toLowerCase()}</span>
                </span>
                <Icon style={{ color: cfg.colorVar }} />
              </CommandItem>
            );
          })}
          {collections.map((c) => {
            const Icon = getIcon(c.icon);
            return (
              <CommandItem
                key={c.id}
                value={`yeni ${c.name.toLowerCase()}`}
                onSelect={() => {
                  onOpenChange(false);
                  setQuery("");
                  onCreate({ kind: "collection", collectionId: c.id });
                }}
              >
                <Plus />
                <span className="flex-1">
                  Yeni <span style={{ color: c.color }}>{c.name.toLowerCase()}</span>
                </span>
                {c.emoji ? (
                  <span className="text-base leading-none">{c.emoji}</span>
                ) : (
                  <Icon style={{ color: c.color }} />
                )}
              </CommandItem>
            );
          })}
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Git">
          <CommandItem onSelect={() => go("/")}>
            <LayoutDashboard /> Pano <ArrowRight className="ml-auto opacity-50" />
          </CommandItem>
          <CommandItem onSelect={() => go("/library")}>
            <Library /> Tüm evren
          </CommandItem>
          <CommandItem onSelect={() => go("/timeline")}>
            <Sparkles /> Zaman çizelgesi
          </CommandItem>
          <CommandItem onSelect={() => go("/trees")}>
            <GitMerge /> Soy Ağaçları
          </CommandItem>
          <CommandItem onSelect={() => go("/settings")}>
            <Cog /> Ayarlar
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
