"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Cog,
  GitMerge,
  LayoutDashboard,
  Library,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ENTITY_CONFIG, ENTITY_ORDER } from "@/lib/entity-config";
import { db } from "@/lib/db";
import { getIcon } from "@/lib/icon-set";
import type { Collection } from "@/lib/types";
import { Button } from "./ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import { CollectionDialog } from "./collection-dialog";

interface SidebarProps {
  onOpenCommand: () => void;
  onCreate: (target: import("./create-entity-dialog").CreateTarget) => void;
}

export function AppSidebar({ onOpenCommand, onCreate }: SidebarProps) {
  const [collDialogOpen, setCollDialogOpen] = React.useState(false);
  const [editColl, setEditColl] = React.useState<Collection | null>(null);
  const pathname = usePathname();
  const project = useLiveQuery(() => db.projects.get("default"), []);

  const collections = useLiveQuery(async () => {
    const all = await db.collections.filter((c) => !c.archived).toArray();
    return all.sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
  }, []) ?? [];

  const counts = useLiveQuery(async () => {
    const all = await db.entities.filter((e) => !e.archived).toArray();
    const byType: Record<string, number> = {};
    const byColl: Record<string, number> = {};
    for (const e of all) {
      byType[e.type] = (byType[e.type] || 0) + 1;
      if (e.collectionId) byColl[e.collectionId] = (byColl[e.collectionId] || 0) + 1;
    }
    return { byType, byColl };
  }, []) ?? { byType: {}, byColl: {} };

  return (
    <aside className="hidden md:flex md:w-[260px] lg:w-[280px] shrink-0 flex-col border-r border-border bg-card/40 backdrop-blur">
      <div className="p-5 pb-3">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="grid place-items-center h-9 w-9 rounded-xl overflow-hidden shadow-sm transition-transform group-hover:scale-105">
            <img src="/icon.png" alt="Notekon" className="h-9 w-9 object-cover" />
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-base font-display font-semibold tracking-tight">Notekon</span>
            <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
              evren atlası
            </span>
          </div>
        </Link>
      </div>

      <div className="px-3 pb-2">
        <button
          onClick={onOpenCommand}
          className={cn(
            "flex w-full items-center gap-2 rounded-lg border border-border bg-background/60 px-3 py-2 text-sm text-muted-foreground",
            "hover:bg-accent hover:text-accent-foreground transition-colors"
          )}
        >
          <Search className="h-4 w-4" />
          <span>Ara veya komut...</span>
          <kbd className="ml-auto pointer-events-none inline-flex h-5 select-none items-center gap-1 rounded border border-border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground">
            <span>Ctrl</span>K
          </kbd>
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto scrollbar-thin px-3 py-3">
        <SidebarGroupLabel>Ana</SidebarGroupLabel>
        <SidebarLink href="/" icon={<LayoutDashboard />} active={pathname === "/"}>
          Pano
        </SidebarLink>
        <SidebarLink href="/timeline" icon={<Sparkles />} active={pathname === "/timeline"}>
          Zaman çizelgesi
        </SidebarLink>
        <SidebarLink href="/library" icon={<Library />} active={pathname === "/library"}>
          Tüm evren
        </SidebarLink>
        <SidebarLink
          href="/trees"
          icon={<GitMerge style={{ color: "var(--c-character)" }} />}
          active={pathname === "/trees" || pathname.startsWith("/trees/")}
        >
          Soy Ağaçları
        </SidebarLink>

        <div className="my-4 h-px bg-border" />

        <SidebarGroupLabel>Evrenin</SidebarGroupLabel>
        {ENTITY_ORDER.map((type) => {
          const cfg = ENTITY_CONFIG[type];
          const Icon = cfg.icon;
          const href = `/${type}`;
          const isActive = pathname === href || pathname.startsWith(href + "/");
          const count = counts.byType[type] || 0;
          return (
            <div key={type} className="group flex items-center gap-1">
              <Link
                href={href}
                className={cn(
                  "flex flex-1 items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-all",
                  isActive
                    ? "bg-accent text-accent-foreground font-medium"
                    : "text-foreground/80 hover:bg-accent/60 hover:text-foreground"
                )}
              >
                <span
                  className="grid place-items-center w-5 h-5 rounded-md"
                  style={{ color: cfg.colorVar }}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="flex-1">{cfg.pluralLabel}</span>
                {count > 0 && (
                  <span className="text-[10px] font-mono text-muted-foreground tabular-nums">
                    {count}
                  </span>
                )}
              </Link>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onCreate({ kind: "type", type })}
                    className="opacity-0 group-hover:opacity-100 transition-opacity"
                    aria-label={cfg.addLabel}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">{cfg.addLabel}</TooltipContent>
              </Tooltip>
            </div>
          );
        })}

        {/* Aynı blok yapısı ve tipografi ile "Evrenin" (Bölümler vb.) satırları */}
        <div className="my-4 h-px bg-border" />
        <SidebarGroupLabel>Senin kategorilerin</SidebarGroupLabel>
        {collections.map((c) => {
          const Icon = getIcon(c.icon);
          const href = `/c/${c.id}`;
          const isActive = pathname === href || pathname.startsWith(href + "/");
          const count = counts.byColl[c.id] || 0;
          const label = c.pluralName ?? c.name;
          return (
            <div key={c.id} className="group flex items-center gap-1">
              <Link
                href={href}
                className={cn(
                  "flex flex-1 items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-all",
                  isActive
                    ? "bg-accent text-accent-foreground font-medium"
                    : "text-foreground/80 hover:bg-accent/60 hover:text-foreground"
                )}
              >
                <span
                  className="grid shrink-0 place-items-center w-5 h-5 rounded-md"
                  style={c.emoji ? undefined : { color: c.color }}
                >
                  {c.emoji ? (
                    <span className="text-[14px] leading-none select-none" aria-hidden>
                      {c.emoji}
                    </span>
                  ) : (
                    <Icon className="h-4 w-4" />
                  )}
                </span>
                <span className="flex-1">{label}</span>
                {count > 0 && (
                  <span className="text-[10px] font-mono text-muted-foreground tabular-nums">
                    {count}
                  </span>
                )}
              </Link>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onCreate({ kind: "collection", collectionId: c.id })}
                    className="opacity-0 group-hover:opacity-100 transition-opacity"
                    aria-label={`Yeni ${c.name.toLowerCase()}`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">Yeni {c.name.toLowerCase()}</TooltipContent>
              </Tooltip>
            </div>
          );
        })}
        {collections.length === 0 && (
          <p className="px-3 pb-2 text-sm text-muted-foreground leading-snug">
            Örn. güç sistemi, tarikatlar… İlk kategorini alttan ekleyebilirsin.
          </p>
        )}

        <button
          type="button"
          onClick={() => {
            setEditColl(null);
            setCollDialogOpen(true);
          }}
          className={cn(
            "mt-1 flex w-full items-center gap-2.5 rounded-lg border border-dashed border-border px-3 py-2 text-sm transition-all",
            "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
          )}
        >
          <span className="grid shrink-0 place-items-center w-5 h-5 rounded-md text-muted-foreground">
            <Plus className="h-4 w-4" />
          </span>
          <span className="flex-1 text-left font-normal">Yeni kategori</span>
        </button>
      </nav>

      <CollectionDialog
        open={collDialogOpen}
        onOpenChange={setCollDialogOpen}
        collection={editColl}
      />

      <div className="p-3 border-t border-border">
        <Link
          href="/settings"
          className={cn(
            "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
            pathname === "/settings"
              ? "bg-accent text-accent-foreground"
              : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
          )}
        >
          <Cog className="h-4 w-4" />
          Ayarlar & Yedek
        </Link>
        <div className="mt-3 px-3 text-[11px] text-muted-foreground/80">
          <div className="font-medium text-foreground/80 truncate">
            {project?.emoji} {project?.name ?? "Evrenim"}
          </div>
          <div className="mt-0.5">Verilerin bu cihazda güvenli.</div>
        </div>
      </div>
    </aside>
  );
}

function SidebarGroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-3 pt-1 pb-2 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/80">
      {children}
    </div>
  );
}

function SidebarLink({
  href,
  icon,
  children,
  active,
}: {
  href: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  active?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-all",
        active
          ? "bg-accent text-accent-foreground font-medium"
          : "text-foreground/80 hover:bg-accent/60 hover:text-foreground"
      )}
    >
      <span className="grid place-items-center w-5 h-5 [&>svg]:h-4 [&>svg]:w-4">{icon}</span>
      <span>{children}</span>
    </Link>
  );
}
