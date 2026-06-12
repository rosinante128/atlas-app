"use client";
import * as React from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, GitMerge } from "lucide-react";
import { db, updateFamilyTree } from "@/lib/db";
import type { FamilyTree } from "@/lib/types";
import { FamilyTreeCanvas } from "@/components/family-tree-canvas";

interface Props {
  id: string;
}

export function FamilyTreeEditorPage({ id }: Props) {
  const tree = useLiveQuery<FamilyTree | undefined>(
    () => db.familyTrees.get(id),
    [id]
  );

  const handleSave = async (
    patch: Partial<Pick<FamilyTree, "nodes" | "edges" | "graphSaveGen" | "title">>
  ) => {
    await updateFamilyTree(id, patch);
  };

  if (tree === undefined) {
    // Loading
    return (
      <div className="h-screen flex items-center justify-center text-muted-foreground text-sm">
        Yükleniyor…
      </div>
    );
  }

  if (tree === null) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">Ağaç bulunamadı.</p>
        <Link href="/trees" className="text-primary text-sm underline underline-offset-2">
          Listeye dön
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      {/* Page header */}
      <header className="flex items-center gap-3 px-4 py-3 border-b border-border/60 bg-card/90 backdrop-blur-md shrink-0">
        <Link
          href="/trees"
          className="text-muted-foreground hover:text-foreground transition-colors"
          title="Listeye dön"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div
          className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: "color-mix(in oklch, var(--c-character) 15%, transparent)" }}
        >
          <GitMerge className="h-4 w-4" style={{ color: "var(--c-character)" }} />
        </div>
        <TitleEditor tree={tree} onSave={handleSave} />
        <div className="text-xs text-muted-foreground ml-auto shrink-0">
          {tree.nodes.length} kişi · {tree.edges.length} bağ
        </div>
      </header>

      {/* Canvas */}
      <div className="flex-1 min-h-0">
        <FamilyTreeCanvas key={tree.id} tree={tree} onSave={handleSave} />
      </div>
    </div>
  );
}

/* ─── Inline title editor ─────────────────────────────────────────────────── */

function TitleEditor({
  tree,
  onSave,
}: {
  tree: FamilyTree;
  onSave: (patch: Partial<FamilyTree>) => Promise<void>;
}) {
  const [editing, setEditing] = React.useState(false);
  const [value, setValue] = React.useState(tree.title);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setValue(tree.title);
  }, [tree.title]);

  React.useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  const commit = async () => {
    const t = value.trim() || "İsimsiz Ağaç";
    setValue(t);
    setEditing(false);
    if (t !== tree.title) await onSave({ title: t });
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") {
            setValue(tree.title);
            setEditing(false);
          }
        }}
        className="font-semibold text-sm bg-transparent border-b border-primary outline-none min-w-[160px] max-w-[320px]"
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      className="font-semibold text-sm hover:text-primary transition-colors text-left"
      title="Adı düzenle"
    >
      {tree.title}
    </button>
  );
}
