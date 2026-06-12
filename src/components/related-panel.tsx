"use client";
import * as React from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { ENTITY_CONFIG } from "@/lib/entity-config";
import { extractWikiLinks } from "@/lib/markdown";
import type { BaseEntity } from "@/lib/types";
import { Sparkles } from "lucide-react";

export function RelatedPanel({ entity }: { entity: BaseEntity }) {
  const all = useLiveQuery(() => db.entities.filter((e) => !e.archived).toArray(), []) ?? [];

  const referenced = React.useMemo(() => {
    const sidecar = entity.fields.inlineWikiOrder;
    const titles = Array.isArray(sidecar)
      ? new Set((sidecar as string[]).map((s) => s.toLowerCase()))
      : new Set(extractWikiLinks(entity.content).map((s) => s.toLowerCase()));
    if (titles.size === 0) return [];
    return all.filter((e) => e.id !== entity.id && titles.has(e.title.toLowerCase()));
  }, [all, entity.content, entity.fields.inlineWikiOrder, entity.id, entity.title]);

  const referencedBy = React.useMemo(() => {
    const myTitle = entity.title.trim().toLowerCase();
    if (!myTitle) return [];
    return all.filter((e) => {
      if (e.id === entity.id) return false;
      const sidecar = e.fields.inlineWikiOrder;
      if (Array.isArray(sidecar)) {
        return (sidecar as string[]).some((t) => t.toLowerCase() === myTitle);
      }
      return extractWikiLinks(e.content).some((l) => l.toLowerCase() === myTitle);
    });
  }, [all, entity.id, entity.title]);

  if (referenced.length === 0 && referencedBy.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5 mb-1 text-foreground/80">
          <Sparkles className="h-3.5 w-3.5" /> Bağlantılar
        </div>
        İçeride <code className="font-mono text-[10px] bg-muted px-1 py-0.5 rounded">[[isim]]</code> yazınca burada bağlantılar belirir.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {referenced.length > 0 && (
        <Section title="Bu sayfada geçenler">
          {referenced.map((e) => (
            <RelatedRow key={e.id} entity={e} />
          ))}
        </Section>
      )}
      {referencedBy.length > 0 && (
        <Section title="Burayı işaret edenler">
          {referencedBy.map((e) => (
            <RelatedRow key={e.id} entity={e} />
          ))}
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
        {title}
      </div>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

function RelatedRow({ entity }: { entity: BaseEntity }) {
  const isCustom = entity.type === "custom";
  const cfg = isCustom ? null : ENTITY_CONFIG[entity.type as Exclude<typeof entity.type, "custom">];
  const Icon = cfg?.icon;
  const href = isCustom ? `/c/${entity.collectionId}/${entity.id}` : `/${entity.type}/${entity.id}`;
  return (
    <Link
      href={href}
      className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent transition-colors"
    >
      {entity.emoji ? (
        <span className="text-base shrink-0">{entity.emoji}</span>
      ) : Icon ? (
        <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: cfg?.colorVar }} />
      ) : null}
      <span className="truncate">{entity.title || "Adsız"}</span>
    </Link>
  );
}
