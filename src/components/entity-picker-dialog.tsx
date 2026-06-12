"use client";
import * as React from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Link2, Sparkles } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./ui/command";
import { db } from "@/lib/db";
import { ENTITY_CONFIG } from "@/lib/entity-config";
import type { BaseEntity, BuiltInEntityType } from "@/lib/types";
import { getIcon } from "@/lib/icon-set";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with the picked entity's display title for inline link insertion. */
  onPick: (title: string, entity: BaseEntity) => void;
  /** Optional id to exclude (the current entity being edited). */
  excludeId?: string;
}

export function EntityPickerDialog({ open, onOpenChange, onPick, excludeId }: Props) {
  const [query, setQuery] = React.useState("");
  const entities = useLiveQuery(
    async () => db.entities.filter((e) => !e.archived).toArray(),
    []
  ) ?? [];
  const collections = useLiveQuery(
    async () => db.collections.filter((c) => !c.archived).toArray(),
    []
  ) ?? [];

  const collectionMap = React.useMemo(() => {
    const m = new Map<string, (typeof collections)[number]>();
    for (const c of collections) m.set(c.id, c);
    return m;
  }, [collections]);

  React.useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  const matches = React.useMemo(() => {
    let xs = entities.filter((e) => e.id !== excludeId);
    if (query.trim()) {
      const q = query.toLowerCase();
      xs = xs.filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          e.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    return xs.slice(0, 30);
  }, [entities, query, excludeId]);

  const groups = React.useMemo(() => {
    const g: Record<string, BaseEntity[]> = {};
    for (const e of matches) {
      const key = e.type === "custom" ? `c:${e.collectionId}` : e.type;
      (g[key] ||= []).push(e);
    }
    return g;
  }, [matches]);

  const handlePick = (e: BaseEntity) => {
    onOpenChange(false);
    setQuery("");
    onPick(e.title, e);
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput
        placeholder="Bağlanacak şeyi ara: karakter, mekan, olay..."
        value={query}
        onValueChange={setQuery}
      />
      <CommandList>
        <CommandEmpty>
          <div className="space-y-2">
            <div>Eşleşen bulunamadı.</div>
            <div className="text-[11px] text-muted-foreground">
              Önce o şeyi bir yerlere ekle, sonra buradan bağlayabilirsin.
            </div>
          </div>
        </CommandEmpty>

        {Object.entries(groups).map(([key, list]) => {
          let label = "Diğer";
          let Icon = Sparkles;
          let color: string | undefined;
          if (key.startsWith("c:")) {
            const c = collectionMap.get(key.slice(2));
            if (c) {
              label = c.pluralName ?? c.name;
              Icon = getIcon(c.icon);
              color = c.color;
            }
          } else {
            const cfg = ENTITY_CONFIG[key as BuiltInEntityType];
            if (cfg) {
              label = cfg.pluralLabel;
              Icon = cfg.icon;
              color = cfg.colorVar;
            }
          }
          return (
            <CommandGroup key={key} heading={label}>
              {list.map((e) => (
                <CommandItem
                  key={e.id}
                  value={`${e.title}-${e.id}`}
                  onSelect={() => handlePick(e)}
                >
                  {e.emoji ? (
                    <span className="text-base leading-none w-4 h-4 grid place-items-center">{e.emoji}</span>
                  ) : (
                    <Icon style={{ color }} />
                  )}
                  <span className="flex-1 truncate">{e.title || "Adsız"}</span>
                  <Link2 className="h-3.5 w-3.5 text-muted-foreground" />
                </CommandItem>
              ))}
            </CommandGroup>
          );
        })}

        {entities.length > 0 && (
          <div className="px-3 py-2 border-t border-border text-[10px] text-muted-foreground">
            <span className="font-medium text-foreground/70">İpucu:</span> Seçtiğin şey yazdığın yere{" "}
            <code className="font-mono bg-muted px-1 rounded">[[İsim]]</code> şeklinde eklenir. Daha sonra bu yazıya
            tıklayınca o sayfaya gidebilirsin.
          </div>
        )}
      </CommandList>
    </CommandDialog>
  );
}
