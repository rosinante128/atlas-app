"use client";
/**
 * RelationsPanel
 * ==============
 * Character-relations editor + family-tree visualizer.
 *
 * Two views:
 *   1. "Ağaç" — an SVG-based family tree (parents / self / children / siblings / spouses)
 *   2. "Liste" — grouped list of all relations with add / remove
 */
import * as React from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import {
  GitMerge,
  Plus,
  Trash2,
  X,
  List,
  Network,
} from "lucide-react";
import { db, addRelation, removeRelation } from "@/lib/db";
import {
  RELATION_KIND_CONFIG,
  FAMILY_KINDS,
  SOCIAL_KINDS,
  ALL_KINDS,
  buildRelationContext,
  getRelations,
  type Relation,
  type RelationKind,
  type RelationTarget,
} from "@/lib/relations";
import type { BaseEntity } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { EntityPickerDialog } from "./entity-picker-dialog";
import { toast } from "sonner";

/* ─────────────────────────────────────────────────────────────────────────── */
/* Types                                                                        */
/* ─────────────────────────────────────────────────────────────────────────── */

interface Props {
  entity: BaseEntity;
}

/* ─────────────────────────────────────────────────────────────────────────── */
/* Helper: entity href                                                          */
/* ─────────────────────────────────────────────────────────────────────────── */

function entityHref(t: RelationTarget): string {
  if (t.type === "custom" && t.collectionId) return `/c/${t.collectionId}/${t.id}`;
  return `/${t.type}/${t.id}`;
}

/* ─────────────────────────────────────────────────────────────────────────── */
/* Main component                                                               */
/* ─────────────────────────────────────────────────────────────────────────── */

export function RelationsPanel({ entity }: Props) {
  const [view, setView] = React.useState<"tree" | "list">("tree");
  const [addOpen, setAddOpen] = React.useState(false);
  const [pendingKind, setPendingKind] = React.useState<RelationKind>("ebeveyn");
  const [pickerOpen, setPickerOpen] = React.useState(false);

  const allEntities =
    useLiveQuery(() => db.entities.filter((e) => !e.archived).toArray(), []) ?? [];

  const ownRelations = getRelations(entity.fields as Record<string, unknown>);
  const ctx = React.useMemo(
    () => buildRelationContext(entity.id, allEntities),
    [entity.id, allEntities, entity.fields] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const hasAny =
    ctx.parents.length +
    ctx.children.length +
    ctx.siblings.length +
    ctx.spouses.length +
    ctx.social.length >
    0;

  const handleAdd = async (targetId: string, targetTitle: string) => {
    try {
      const safeTitle =
        typeof targetTitle === "string" && targetTitle.trim()
          ? targetTitle.trim()
          : "İsimsiz";
      await addRelation(entity.id, { targetId, targetTitle: safeTitle, kind: pendingKind });
      toast.success("İlişki eklendi");
    } catch {
      toast.error("İlişki eklenemedi");
    }
  };

  const handleRemove = async (rel: Relation) => {
    try {
      await removeRelation(entity.id, rel.id);
      toast("İlişki kaldırıldı");
    } catch {
      toast.error("Kaldırılamadı");
    }
  };

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="inline-flex rounded-md border border-border p-0.5 bg-muted">
          <ViewBtn active={view === "tree"} onClick={() => setView("tree")}>
            <Network className="h-3 w-3" /> Ağaç
          </ViewBtn>
          <ViewBtn active={view === "list"} onClick={() => setView("list")}>
            <List className="h-3 w-3" /> Liste
          </ViewBtn>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 px-2 text-xs gap-1"
          onClick={() => setAddOpen((p) => !p)}
        >
          <Plus className="h-3.5 w-3.5" />
          Ekle
        </Button>
      </div>

      {/* Add form */}
      {addOpen && (
        <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-2">
          <p className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground">
            Yeni İlişki
          </p>
          {/* Kind selector */}
          <div className="space-y-1">
            <p className="text-[10.5px] text-muted-foreground">Aile</p>
            <div className="flex flex-wrap gap-1">
              {FAMILY_KINDS.map((k) => (
                <KindChip key={k} kind={k} selected={pendingKind === k} onSelect={setPendingKind} />
              ))}
            </div>
            <p className="text-[10.5px] text-muted-foreground pt-0.5">Sosyal</p>
            <div className="flex flex-wrap gap-1">
              {SOCIAL_KINDS.map((k) => (
                <KindChip key={k} kind={k} selected={pendingKind === k} onSelect={setPendingKind} />
              ))}
            </div>
          </div>
          {/* Entity picker trigger */}
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="w-full h-8 text-xs rounded-md border border-dashed border-primary/50 text-primary hover:bg-primary/8 transition-colors flex items-center justify-center gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            Karakter seç…
          </button>
          <button
            type="button"
            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1"
            onClick={() => setAddOpen(false)}
          >
            <X className="h-3 w-3" /> Kapat
          </button>
        </div>
      )}

      {/* Content */}
      {!hasAny && !addOpen ? (
        <div className="text-xs text-muted-foreground text-center py-4 leading-relaxed">
          Henüz ilişki yok.
          <br />
          <button
            type="button"
            className="text-primary underline underline-offset-2 mt-1"
            onClick={() => setAddOpen(true)}
          >
            İlk ilişkiyi ekle
          </button>
        </div>
      ) : view === "tree" ? (
        <FamilyTreeView ctx={ctx} selfEntity={entity} />
      ) : (
        <RelationList ctx={ctx} ownRelations={ownRelations} onRemove={handleRemove} />
      )}

      {/* Entity picker dialog */}
      <EntityPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        excludeId={entity.id}
        onPick={(title, picked) => {
          if (picked) handleAdd(picked.id, picked.title ?? title);
          setPickerOpen(false);
          setAddOpen(false);
        }}
      />
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────── */
/* Family Tree — SVG overlay approach                                           */
/* ─────────────────────────────────────────────────────────────────────────── */

const NODE_W = 68;
const NODE_H = 56;
const H_SPACE = 14;  // gap between nodes in same row
const ROW_GAP = 40;  // vertical gap between rows

interface FamilyTreeViewProps {
  ctx: ReturnType<typeof buildRelationContext>;
  selfEntity: BaseEntity;
}

function FamilyTreeView({ ctx, selfEntity }: FamilyTreeViewProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const svgRef = React.useRef<SVGSVGElement>(null);
  const [, forceUpdate] = React.useReducer((x: number) => x + 1, 0);

  // Rows to show
  const rows: Array<{ id: "parents" | "self" | "children"; nodes: TreeNode[] }> = [];

  if (ctx.parents.length > 0) {
    rows.push({
      id: "parents",
      nodes: ctx.parents.map((p) => ({ ...p.entity, kind: p.relation.kind })),
    });
  }

  const selfNodes: TreeNode[] = [
    { id: selfEntity.id, title: selfEntity.title, type: selfEntity.type, emoji: selfEntity.emoji, kind: "self" },
    ...ctx.spouses.map((s) => ({ ...s.entity, kind: s.relation.kind })),
    ...ctx.siblings.map((s) => ({ ...s.entity, kind: s.relation.kind })),
  ];
  rows.push({ id: "self", nodes: selfNodes });

  if (ctx.children.length > 0) {
    rows.push({
      id: "children",
      nodes: ctx.children.map((c) => ({ ...c.entity, kind: c.relation.kind })),
    });
  }

  // Calculate canvas size
  const maxPerRow = Math.max(...rows.map((r) => r.nodes.length), 1);
  const canvasW = maxPerRow * (NODE_W + H_SPACE) - H_SPACE;
  const canvasH = rows.length * (NODE_H + ROW_GAP) - ROW_GAP;

  // Node positions
  function rowY(rowIdx: number) {
    return rowIdx * (NODE_H + ROW_GAP);
  }
  function nodeX(nodeIdx: number, totalInRow: number) {
    const rowW = totalInRow * (NODE_W + H_SPACE) - H_SPACE;
    const startX = (canvasW - rowW) / 2;
    return startX + nodeIdx * (NODE_W + H_SPACE);
  }
  function nodeCX(nodeIdx: number, totalInRow: number) {
    return nodeX(nodeIdx, totalInRow) + NODE_W / 2;
  }
  function nodeCY(rowIdx: number) {
    return rowY(rowIdx) + NODE_H / 2;
  }

  // Draw SVG lines after layout
  React.useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    // Clear
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    const selfRowIdx = rows.findIndex((r) => r.id === "self");
    const selfNodeIdx = rows[selfRowIdx]?.nodes.findIndex((n) => n.kind === "self") ?? 0;
    const selfCX = nodeCX(selfNodeIdx, rows[selfRowIdx]?.nodes.length ?? 1);
    const selfTop = rowY(selfRowIdx);
    const selfBottom = selfTop + NODE_H;
    const selfCY = nodeCY(selfRowIdx);

    const mkLine = (x1: number, y1: number, x2: number, y2: number, color = "var(--border)") => {
      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", String(x1));
      line.setAttribute("y1", String(y1));
      line.setAttribute("x2", String(x2));
      line.setAttribute("y2", String(y2));
      line.setAttribute("stroke", color);
      line.setAttribute("stroke-width", "1.5");
      line.setAttribute("stroke-linecap", "round");
      svg.appendChild(line);
    };

    const mkPath = (d: string, color = "var(--border)") => {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", d);
      path.setAttribute("stroke", color);
      path.setAttribute("stroke-width", "1.5");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("fill", "none");
      svg.appendChild(path);
    };

    // Parents → self
    const parentRow = rows.find((r) => r.id === "parents");
    if (parentRow) {
      const parentRowIdx = rows.findIndex((r) => r.id === "parents");
      const parentBottomY = rowY(parentRowIdx) + NODE_H;
      const midY = parentBottomY + ROW_GAP / 2;

      if (parentRow.nodes.length === 1) {
        // Single parent: straight line
        const px = nodeCX(0, 1);
        mkLine(px, parentBottomY, selfCX, selfTop, "oklch(0.62 0.19 262)");
      } else {
        // Multiple parents: each drops to midY, then horizontal bar, then drops to self
        const pCXs = parentRow.nodes.map((_, i) => nodeCX(i, parentRow.nodes.length));
        pCXs.forEach((px) => mkLine(px, parentBottomY, px, midY, "oklch(0.62 0.19 262)"));
        // Horizontal connector
        mkLine(Math.min(...pCXs), midY, Math.max(...pCXs), midY, "oklch(0.62 0.19 262)");
        // Drop to self
        mkLine(selfCX, midY, selfCX, selfTop, "oklch(0.62 0.19 262)");
      }
    }

    // Spouse connector (horizontal line to the right of self)
    const spouseNodes = rows[selfRowIdx]?.nodes.filter((n) => n.kind === "eş" || n.kind === "partner") ?? [];
    spouseNodes.forEach((_, si) => {
      const spIdx = rows[selfRowIdx].nodes.findIndex((n) => n.id === spouseNodes[si].id);
      const spCX = nodeCX(spIdx, rows[selfRowIdx].nodes.length);
      // Dashed horizontal line between self and spouse
      const spPath = document.createElementNS("http://www.w3.org/2000/svg", "line");
      spPath.setAttribute("x1", String(Math.min(selfCX, spCX) + NODE_W / 2));
      spPath.setAttribute("y1", String(selfCY));
      spPath.setAttribute("x2", String(Math.max(selfCX, spCX) - NODE_W / 2));
      spPath.setAttribute("y2", String(selfCY));
      spPath.setAttribute("stroke", "oklch(0.60 0.22 350)");
      spPath.setAttribute("stroke-width", "1.5");
      spPath.setAttribute("stroke-dasharray", "4 3");
      spPath.setAttribute("stroke-linecap", "round");
      svg.appendChild(spPath);
    });

    // Siblings (dashed line same row, left of self)
    const siblingNodes = rows[selfRowIdx]?.nodes.filter((n) => n.kind === "kardeş" || n.kind === "akraba") ?? [];
    siblingNodes.forEach((sib) => {
      const sibIdx = rows[selfRowIdx].nodes.findIndex((n) => n.id === sib.id);
      const sibCX = nodeCX(sibIdx, rows[selfRowIdx].nodes.length);
      const sibPath = document.createElementNS("http://www.w3.org/2000/svg", "line");
      sibPath.setAttribute("x1", String(Math.min(sibCX, selfCX) + NODE_W / 2));
      sibPath.setAttribute("y1", String(selfCY));
      sibPath.setAttribute("x2", String(Math.max(sibCX, selfCX) - NODE_W / 2));
      sibPath.setAttribute("y2", String(selfCY));
      sibPath.setAttribute("stroke", "oklch(0.60 0.17 262)");
      sibPath.setAttribute("stroke-width", "1.5");
      sibPath.setAttribute("stroke-dasharray", "3 3");
      sibPath.setAttribute("stroke-linecap", "round");
      svg.appendChild(sibPath);
    });

    // self → children
    const childRow = rows.find((r) => r.id === "children");
    if (childRow) {
      const childRowIdx = rows.findIndex((r) => r.id === "children");
      const childTopY = rowY(childRowIdx);
      const midY = selfBottom + ROW_GAP / 2;

      if (childRow.nodes.length === 1) {
        const cx = nodeCX(0, 1);
        mkPath(`M ${selfCX} ${selfBottom} L ${cx} ${childTopY}`, "oklch(0.62 0.19 262)");
      } else {
        const cCXs = childRow.nodes.map((_, i) => nodeCX(i, childRow.nodes.length));
        mkLine(selfCX, selfBottom, selfCX, midY, "oklch(0.62 0.19 262)");
        mkLine(Math.min(...cCXs), midY, Math.max(...cCXs), midY, "oklch(0.62 0.19 262)");
        cCXs.forEach((cx) => mkLine(cx, midY, cx, childTopY, "oklch(0.62 0.19 262)"));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, selfEntity.id, canvasW, canvasH]);

  // Force re-layout on mount
  React.useEffect(() => {
    requestAnimationFrame(forceUpdate);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative overflow-x-auto"
      style={{ minHeight: canvasH + 8 }}
    >
      <div className="relative mx-auto" style={{ width: canvasW, height: canvasH }}>
        {/* SVG connector lines */}
        <svg
          ref={svgRef}
          className="absolute inset-0 pointer-events-none"
          width={canvasW}
          height={canvasH}
        />

        {/* Nodes */}
        {rows.map((row, ri) =>
          row.nodes.map((node, ni) => {
            const x = nodeX(ni, row.nodes.length);
            const y = rowY(ri);
            return (
              <TreeNodeCard
                key={`${node.id}-${ni}`}
                node={node}
                x={x}
                y={y}
                w={NODE_W}
                h={NODE_H}
                isSelf={node.kind === "self"}
              />
            );
          })
        )}
      </div>
    </div>
  );
}

type TreeNode = RelationTarget & { kind: RelationKind | "self" };

function relationNodeTitle(node: TreeNode): string {
  const raw = typeof node.title === "string" ? node.title.trim() : "";
  return raw || "İsimsiz";
}

function TreeNodeCard({
  node,
  x,
  y,
  w,
  h,
  isSelf,
}: {
  node: TreeNode;
  x: number;
  y: number;
  w: number;
  h: number;
  isSelf: boolean;
}) {
  const displayTitle = relationNodeTitle(node);
  const cfg = isSelf ? null : RELATION_KIND_CONFIG[node.kind as RelationKind] ?? null;
  const accent = cfg?.color ?? "var(--c-character)";

  const inner = (
    <div
      className={cn(
        "absolute flex flex-col items-center justify-center gap-0.5 rounded-lg border transition-colors",
        "text-center cursor-pointer overflow-hidden",
        isSelf
          ? "border-[--accent] bg-[--accent]/12 shadow-sm font-semibold"
          : "border-border bg-card hover:bg-accent"
      )}
      style={
        {
          left: x,
          top: y,
          width: w,
          height: h,
          "--accent": "var(--c-character)",
        } as React.CSSProperties
      }
    >
      <div
        className="text-[18px] leading-none"
        aria-hidden
      >
        {node.emoji ?? "👤"}
      </div>
      <div
        className="text-[10px] font-medium leading-tight px-1 line-clamp-2"
        style={{ color: isSelf ? "var(--c-character)" : undefined }}
        title={displayTitle}
      >
        {displayTitle}
      </div>
      {!isSelf && cfg && (
        <div
          className="text-[9px] font-medium leading-none px-1 rounded-full"
          style={{ color: accent }}
        >
          {cfg.label}
        </div>
      )}
    </div>
  );

  if (isSelf) return inner;

  return (
    <Link
      href={entityHref(node)}
      className="absolute"
      style={{ left: x, top: y, width: w, height: h }}
      title={`${displayTitle} sayfasına git`}
    >
      <div className="w-full h-full flex flex-col items-center justify-center gap-0.5 rounded-lg border border-border bg-card hover:bg-accent transition-colors text-center overflow-hidden">
        <div className="text-[18px] leading-none" aria-hidden>
          {node.emoji ?? "👤"}
        </div>
        <div className="text-[10px] font-medium leading-tight px-1 line-clamp-2" title={displayTitle}>
          {displayTitle}
        </div>
        {cfg && (
          <div className="text-[9px] font-medium leading-none" style={{ color: accent }}>
            {cfg.label}
          </div>
        )}
      </div>
    </Link>
  );
}

/* ─────────────────────────────────────────────────────────────────────────── */
/* Relation list                                                                */
/* ─────────────────────────────────────────────────────────────────────────── */

function RelationList({
  ctx,
  ownRelations,
  onRemove,
}: {
  ctx: ReturnType<typeof buildRelationContext>;
  ownRelations: Relation[];
  onRemove: (r: Relation) => void;
}) {
  const groups = [
    { title: "Aile", entries: [...ctx.parents, ...ctx.children, ...ctx.siblings, ...ctx.spouses] },
    { title: "Sosyal", entries: ctx.social },
  ].filter((g) => g.entries.length > 0);

  if (groups.length === 0) return null;

  return (
    <div className="space-y-3">
      {groups.map((g) => (
        <div key={g.title}>
          <div className="text-[9px] uppercase tracking-widest font-semibold text-muted-foreground/70 mb-1.5">
            {g.title}
          </div>
          <div className="space-y-1">
            {g.entries.map(({ entity, relation }) => {
              const cfg =
                RELATION_KIND_CONFIG[relation.kind] ?? RELATION_KIND_CONFIG.diğer;
              const isOwn = !relation.id.startsWith("incoming:");
              const rowTitle =
                typeof entity.title === "string" && entity.title.trim()
                  ? entity.title.trim()
                  : "İsimsiz";
              return (
                <div
                  key={relation.id}
                  className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent/50 transition-colors group"
                >
                  <span
                    className="text-[10px] font-bold shrink-0 w-5 text-center"
                    style={{ color: cfg.color }}
                  >
                    {cfg.icon}
                  </span>
                  <Link
                    href={entityHref(entity)}
                    className="flex-1 min-w-0 text-xs font-medium hover:text-primary transition-colors truncate"
                  >
                    {rowTitle}
                  </Link>
                  <span
                    className="text-[9px] shrink-0"
                    style={{ color: cfg.color }}
                  >
                    {cfg.label}
                  </span>
                  {isOwn && (
                    <button
                      type="button"
                      title="Kaldır"
                      aria-label="İlişkiyi kaldır"
                      className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0 rounded p-0.5 hover:bg-destructive/15 text-destructive"
                      onClick={() => onRemove(relation)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────── */
/* Small helpers                                                                */
/* ─────────────────────────────────────────────────────────────────────────── */

function ViewBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "px-2 py-0.5 text-xs rounded inline-flex items-center gap-1 transition-colors",
        active ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}

function KindChip({
  kind,
  selected,
  onSelect,
}: {
  kind: RelationKind;
  selected: boolean;
  onSelect: (k: RelationKind) => void;
}) {
  const cfg = RELATION_KIND_CONFIG[kind];
  return (
    <button
      type="button"
      onClick={() => onSelect(kind)}
      className={cn(
        "px-2 py-0.5 rounded-full text-[10.5px] font-medium border transition-colors",
        selected
          ? "border-current"
          : "border-border text-muted-foreground hover:text-foreground hover:border-border"
      )}
      style={selected ? { color: cfg.color, borderColor: cfg.color, background: `color-mix(in oklch, ${cfg.color} 12%, transparent)` } : undefined}
    >
      {cfg.label}
    </button>
  );
}
