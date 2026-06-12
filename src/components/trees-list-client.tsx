"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { GitMerge, Plus, Trash2, MoreHorizontal } from "lucide-react";
import { db, createFamilyTree, deleteFamilyTree } from "@/lib/db";
import type { FamilyTree } from "@/lib/types";
import { formatRelative } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { toast } from "sonner";

const TREE_MENU_ITEM =
  "flex w-full items-center rounded-md px-2 py-2 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground [touch-action:manipulation]";
const TREE_MENU_DANGER =
  "flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm outline-none transition-colors text-destructive hover:bg-destructive/10 [touch-action:manipulation]";

export function TreesListClient() {
  const router = useRouter();
  const trees =
    useLiveQuery(
      () => db.familyTrees.filter((t) => !t.archived).sortBy("updatedAt"),
      []
    ) ?? [];

  const [creating, setCreating] = React.useState(false);
  const [newTitle, setNewTitle] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim() || "Yeni Soy Ağacı";
    try {
      const tree = await createFamilyTree(title);
      setNewTitle("");
      setCreating(false);
      router.push(`/trees/${tree.id}`);
    } catch {
      toast.error("Ağaç oluşturulamadı");
    }
  };

  React.useEffect(() => {
    if (creating) inputRef.current?.focus();
  }, [creating]);

  const handleDelete = async (tree: FamilyTree) => {
    if (!confirm(`"${tree.title}" ağacı silinecek. Emin misin?`)) return;
    await deleteFamilyTree(tree.id);
    toast("Ağaç silindi");
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-10 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <div
            className="h-9 w-9 rounded-xl flex items-center justify-center"
            style={{ background: "color-mix(in oklch, var(--c-character) 15%, transparent)" }}
          >
            <GitMerge className="h-5 w-5" style={{ color: "var(--c-character)" }} />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Soy Ağaçları</h1>
            <p className="text-sm text-muted-foreground">
              {trees.length > 0
                ? `${trees.length} ağaç`
                : "Henüz ağaç yok"}
            </p>
          </div>
        </div>
        <Button
          onClick={() => setCreating(true)}
          className="gap-2"
        >
          <Plus className="h-4 w-4" />
          Yeni Ağaç
        </Button>
      </div>

      {/* New tree form */}
      {creating && (
        <form
          onSubmit={handleCreate}
          className="mb-6 flex gap-2 items-center rounded-xl border border-border bg-card p-4"
        >
          <GitMerge className="h-4 w-4 text-muted-foreground shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Ağaç adı… (ör: Elven Hanedanı, Kuzey Mitolojisi)"
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setCreating(false);
                setNewTitle("");
              }
            }}
          />
          <Button type="submit" size="sm">Oluştur</Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setCreating(false);
              setNewTitle("");
            }}
          >
            İptal
          </Button>
        </form>
      )}

      {/* Tree grid */}
      {trees.length === 0 && !creating ? (
        <EmptyState onNew={() => setCreating(true)} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[...trees].reverse().map((tree) => (
            <TreeCard
              key={tree.id}
              tree={tree}
              onDelete={() => handleDelete(tree)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function TreeCard({
  tree,
  onDelete,
}: {
  tree: FamilyTree;
  onDelete: () => void;
}) {
  const [menuOpen, setMenuOpen] = React.useState(false);
  return (
    <div className="group relative rounded-xl border border-border bg-card hover:border-primary/40 transition-colors">
      <Link href={`/trees/${tree.id}`} className="block p-5">
        <div className="flex items-start gap-3">
          <div
            className="h-10 w-10 rounded-lg shrink-0 flex items-center justify-center text-xl"
            style={{ background: "color-mix(in oklch, var(--c-character) 12%, transparent)" }}
          >
            🌳
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-sm leading-tight line-clamp-1">
              {tree.title}
            </div>
            {tree.description && (
              <div className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                {tree.description}
              </div>
            )}
            <div className="flex items-center gap-3 mt-2 text-[11px] text-muted-foreground">
              <span>{tree.nodes.length} kişi</span>
              <span>{tree.edges.length} bağ</span>
              <span>{formatRelative(tree.updatedAt)}</span>
            </div>
          </div>
        </div>
      </Link>

      <div className="absolute top-3 right-3 z-20">
        <Popover open={menuOpen} onOpenChange={setMenuOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="h-7 w-7 rounded-md flex items-center justify-center opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 hover:bg-accent text-muted-foreground [touch-action:manipulation]"
              aria-label="Seçenekler"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className="w-40 p-1"
            onOpenAutoFocus={(e) => e.preventDefault()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <Link
              href={`/trees/${tree.id}`}
              className={TREE_MENU_ITEM}
              onClick={() => setMenuOpen(false)}
            >
              Düzenle
            </Link>
            <button
              type="button"
              className={TREE_MENU_DANGER}
              onClick={() => {
                setMenuOpen(false);
                onDelete();
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Sil
            </button>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}

function EmptyState({ onNew }: { onNew: () => void }) {
  return (
    <div className="text-center py-24">
      <div className="text-5xl mb-4">🌳</div>
      <h2 className="text-lg font-semibold mb-1">Henüz soy ağacı yok</h2>
      <p className="text-sm text-muted-foreground mb-6 max-w-sm mx-auto">
        Karakterlerin aile bağlarını, mitolojileri veya herhangi bir ilişki ağını görsel olarak haritala.
      </p>
      <Button onClick={onNew} className="gap-2">
        <Plus className="h-4 w-4" />
        İlk ağacı oluştur
      </Button>
    </div>
  );
}
