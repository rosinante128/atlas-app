import type { Edge, Node } from "@xyflow/react";
import { RELATION_KIND_CONFIG } from "@/lib/relations";
import type { BaseEntity, TreeEdge, TreeNode } from "@/lib/types";

export const FT_NODE_MIN_W = 44;
export const FT_NODE_MAX_W = 128;
export const FT_NODE_MIN_H = 28;
export const FT_NODESEP = 48;
/** Eş çiftleri arası — bağ çizgisi + etiket için ekstra boşluk */
export const FT_COUPLE_GAP = 96;
export const FT_RANKSEP = 84;
export const FT_PAD = 64;

/** @deprecated layout uses per-node sizes; kept for any legacy refs */
export const FT_NODE_WIDTH = 96;
export const FT_NODE_HEIGHT = 36;

export type NodeBoxSize = { width: number; height: number };

function displayNameForSize(node: TreeNode, linked?: BaseEntity): string {
  const fromLinked = typeof linked?.title === "string" ? linked.title.trim() : "";
  const fromNode = typeof node.name === "string" ? node.name.trim() : "";
  return fromLinked || fromNode || "İsimsiz";
}

/** Metin içeriğine göre kutucuk boyutu tahmini. */
export function estimateNodeSize(node: TreeNode, linked?: BaseEntity): NodeBoxSize {
  const PAD_X = 14;
  const PAD_Y = 8;
  const CHAR_W = 7.2;
  const NAME_LINE_H = 15;
  const maxInner = FT_NODE_MAX_W - PAD_X * 2;

  const name = displayNameForSize(node, linked);
  const words = name.split(/\s+/).filter(Boolean);
  let lineW = 0;
  let maxLineW = 0;
  let lines = 1;

  for (const word of words.length ? words : [name]) {
    const ww = word.length * CHAR_W;
    if (lineW > 0 && lineW + CHAR_W + ww > maxInner) {
      maxLineW = Math.max(maxLineW, lineW);
      lineW = ww;
      lines += 1;
    } else {
      lineW = lineW > 0 ? lineW + CHAR_W + ww : ww;
    }
  }
  maxLineW = Math.max(maxLineW, lineW);
  lines = Math.min(3, Math.max(1, lines));

  const width = Math.min(
    FT_NODE_MAX_W,
    Math.max(FT_NODE_MIN_W, Math.ceil(maxLineW) + PAD_X * 2)
  );

  let height = PAD_Y * 2 + lines * NAME_LINE_H;
  if (node.subtitle?.trim() || linked?.subtitle?.trim()) height += 12;
  if (node.description?.trim()) height += 12;
  if (linked) height += 10;

  return {
    width,
    height: Math.max(FT_NODE_MIN_H, Math.ceil(height)),
  };
}

export function buildNodeSizeMap(
  nodes: TreeNode[],
  entityMap: Map<string, BaseEntity>
): Map<string, NodeBoxSize> {
  const map = new Map<string, NodeBoxSize>();
  for (const n of nodes) {
    const linked = n.entityId ? entityMap.get(n.entityId) : undefined;
    map.set(n.id, estimateNodeSize(n, linked));
  }
  return map;
}

export type FamilyTreeNodeData = {
  treeNode: TreeNode;
  linked?: BaseEntity;
  isSelected: boolean;
  mode: "edit" | "view";
  enterIndex: number;
  handlesVisible: boolean;
  boxWidth: number;
  boxHeight: number;
};

function isHorizontalKind(kind: string): boolean {
  return kind === "eş" || kind === "partner" || kind === "kardeş";
}

export function getSpouseId(nodeId: string, edges: TreeEdge[]): string | undefined {
  for (const e of edges) {
    if (e.kind !== "eş" && e.kind !== "partner") continue;
    if (e.fromId === nodeId) return e.toId;
    if (e.toId === nodeId) return e.fromId;
  }
  return undefined;
}

export function hasEdge(
  edges: TreeEdge[],
  fromId: string,
  toId: string,
  kind?: string
): boolean {
  return edges.some(
    (e) =>
      e.fromId === fromId &&
      e.toId === toId &&
      (kind == null || e.kind === kind)
  );
}

/** Infer parent/child or spouse edge from a React Flow handle connection. */
export function inferConnectionEdge(connection: {
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
}): { fromId: string; toId: string; kind: string } | null {
  const { source, target, sourceHandle, targetHandle } = connection;
  if (!source || !target || source === target) return null;

  const sh = sourceHandle ?? "bottom";
  const th = targetHandle ?? "top";

  const vertical =
    (sh === "bottom" && th === "top") ||
    (sh === "top" && th === "bottom");

  if (vertical) {
    const parentId = sh === "bottom" ? source : target;
    const childId = sh === "bottom" ? target : source;
    return { fromId: parentId, toId: childId, kind: "çocuk" };
  }

  const horizontal =
    sh === "right" ||
    th === "left" ||
    sh === "left" ||
    th === "right";

  if (horizontal) {
    return { fromId: source, toId: target, kind: "eş" };
  }

  return { fromId: source, toId: target, kind: "çocuk" };
}

/** Parent→child edges; auto-links spouse when present. */
export function parentChildEdges(
  parentId: string,
  childId: string,
  edges: TreeEdge[],
  label?: string
): TreeEdge[] {
  const out: TreeEdge[] = [];
  const push = (fromId: string, toId: string) => {
    if (hasEdge(edges, fromId, toId, "çocuk")) return;
    if (out.some((e) => e.fromId === fromId && e.toId === toId)) return;
    out.push({
      id: `${fromId}-${toId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fromId,
      toId,
      kind: "çocuk",
      label: label && label !== "çocuk" ? label : undefined,
    });
  };

  push(parentId, childId);
  const spouseId = getSpouseId(parentId, edges);
  if (spouseId) push(spouseId, childId);
  return out;
}

export function makeTreeEdge(
  fromId: string,
  toId: string,
  kind: string,
  label?: string
): TreeEdge {
  return {
    id: `${fromId}-${toId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fromId,
    toId,
    kind,
    label: label && label !== kind ? label : undefined,
  };
}

/** Drop duplicate ids, orphan edges, and duplicate edge ids before layout/save. */
export function sanitizeGraph(
  nodes: TreeNode[],
  edges: TreeEdge[]
): { nodes: TreeNode[]; edges: TreeEdge[] } {
  const seenNodeIds = new Set<string>();
  const cleanNodes: TreeNode[] = [];
  for (const n of nodes) {
    if (seenNodeIds.has(n.id)) continue;
    seenNodeIds.add(n.id);
    cleanNodes.push(n);
  }

  const nodeIds = new Set(cleanNodes.map((n) => n.id));
  const seenEdgeIds = new Set<string>();
  const cleanEdges: TreeEdge[] = [];
  for (const e of edges) {
    if (!nodeIds.has(e.fromId) || !nodeIds.has(e.toId)) continue;
    if (seenEdgeIds.has(e.id)) continue;
    seenEdgeIds.add(e.id);
    cleanEdges.push(e);
  }

  return { nodes: cleanNodes, edges: cleanEdges };
}

function edgeCaption(edge: TreeEdge): string {
  if (edge.label?.trim()) return edge.label.trim();
  const cfg = RELATION_KIND_CONFIG[edge.kind as keyof typeof RELATION_KIND_CONFIG];
  if (cfg?.label) return cfg.label;
  return edge.kind?.trim() ?? "";
}

type GraphMaps = {
  childrenOf: Map<string, string[]>;
  hasParent: Set<string>;
  spouseOf: Map<string, string>;
  siblingOf: Map<string, string[]>;
};

function buildGraphMaps(nodes: TreeNode[], edges: TreeEdge[]): GraphMaps {
  const childrenOf = new Map<string, string[]>();
  const hasParent = new Set<string>();
  const spouseOf = new Map<string, string>();
  const siblingOf = new Map<string, string[]>();

  const addChild = (parentId: string, childId: string) => {
    const list = childrenOf.get(parentId) ?? [];
    if (!list.includes(childId)) list.push(childId);
    childrenOf.set(parentId, list);
    hasParent.add(childId);
  };

  const addSibling = (a: string, b: string) => {
    const la = siblingOf.get(a) ?? [];
    if (!la.includes(b)) la.push(b);
    siblingOf.set(a, la);
    const lb = siblingOf.get(b) ?? [];
    if (!lb.includes(a)) lb.push(a);
    siblingOf.set(b, lb);
  };

  for (const e of edges) {
    if (e.kind === "çocuk") addChild(e.fromId, e.toId);
    else if (e.kind === "ebeveyn") addChild(e.toId, e.fromId);
    else if (e.kind === "eş" || e.kind === "partner") {
      spouseOf.set(e.fromId, e.toId);
      spouseOf.set(e.toId, e.fromId);
    } else if (e.kind === "kardeş") addSibling(e.fromId, e.toId);
  }

  for (const n of nodes) {
    if (!childrenOf.has(n.id)) childrenOf.set(n.id, []);
  }

  return { childrenOf, hasParent, spouseOf, siblingOf };
}

type SubtreeLayout = {
  positions: Map<string, { x: number; y: number }>;
  width: number;
  height: number;
};

function coupleMembers(nodeId: string, spouseOf: Map<string, string>, placed: Set<string>): string[] {
  const spouseId = spouseOf.get(nodeId);
  if (spouseId && !placed.has(spouseId)) return [nodeId, spouseId];
  return [nodeId];
}

function collectChildren(couple: string[], childrenOf: Map<string, string[]>): string[] {
  const childSet = new Set<string>();
  for (const pid of couple) {
    for (const cid of childrenOf.get(pid) ?? []) childSet.add(cid);
  }
  return [...childSet];
}

function layoutSubtree(
  nodeId: string,
  maps: GraphMaps,
  placed: Set<string>,
  sizes: Map<string, NodeBoxSize>
): SubtreeLayout {
  if (placed.has(nodeId)) {
    return { positions: new Map(), width: 0, height: 0 };
  }

  const nw = (id: string) => sizes.get(id)?.width ?? FT_NODE_MIN_W;
  const nh = (id: string) => sizes.get(id)?.height ?? FT_NODE_MIN_H;

  const couple = coupleMembers(nodeId, maps.spouseOf, placed);
  for (const id of couple) placed.add(id);

  const childIds = collectChildren(couple, maps.childrenOf);
  const positions = new Map<string, { x: number; y: number }>();

  let coupleWidth = 0;
  for (let i = 0; i < couple.length; i++) {
    coupleWidth += nw(couple[i]);
    if (i > 0) coupleWidth += FT_COUPLE_GAP;
  }
  const coupleHeight = Math.max(...couple.map(nh), FT_NODE_MIN_H);

  if (childIds.length === 0) {
    let x = 0;
    for (let i = 0; i < couple.length; i++) {
      const id = couple[i];
      positions.set(id, { x, y: 0 });
      x += nw(id);
      if (i < couple.length - 1) x += FT_COUPLE_GAP;
    }
    return { positions, width: coupleWidth, height: coupleHeight };
  }

  const childLayouts = childIds.map((cid) => layoutSubtree(cid, maps, placed, sizes));
  const childrenTotalWidth =
    childLayouts.reduce((sum, l) => sum + l.width, 0) +
    Math.max(0, childIds.length - 1) * FT_NODESEP;
  const childrenHeight = Math.max(...childLayouts.map((l) => l.height), FT_NODE_MIN_H);
  const totalWidth = Math.max(coupleWidth, childrenTotalWidth);
  const childrenY = coupleHeight + FT_RANKSEP;

  let coupleX = (totalWidth - coupleWidth) / 2;
  for (let i = 0; i < couple.length; i++) {
    const id = couple[i];
    positions.set(id, { x: coupleX, y: 0 });
    coupleX += nw(id);
    if (i < couple.length - 1) coupleX += FT_COUPLE_GAP;
  }

  let childX = (totalWidth - childrenTotalWidth) / 2;
  for (let i = 0; i < childIds.length; i++) {
    const layout = childLayouts[i];
    for (const [id, pos] of layout.positions) {
      positions.set(id, { x: pos.x + childX, y: pos.y + childrenY });
    }
    childX += layout.width + FT_NODESEP;
  }

  return {
    positions,
    width: totalWidth,
    height: childrenY + childrenHeight,
  };
}

/** Place siblings (kardeş) on the same row beside their anchor node. */
function alignSiblingRows(
  nodes: TreeNode[],
  positions: Map<string, { x: number; y: number }>,
  siblingOf: Map<string, string[]>,
  sizes: Map<string, NodeBoxSize>
): void {
  const nw = (id: string) => sizes.get(id)?.width ?? FT_NODE_MIN_W;

  for (const n of nodes) {
    const siblings = siblingOf.get(n.id) ?? [];
    if (siblings.length === 0) continue;
    const anchor = positions.get(n.id);
    if (!anchor) continue;

    const group = [n.id, ...siblings.filter((id) => positions.has(id))];
    const unique = [...new Set(group)];
    unique.sort((a, b) => (positions.get(a)?.x ?? 0) - (positions.get(b)?.x ?? 0));

    let x = anchor.x;
    for (const id of unique) {
      const p = positions.get(id);
      if (!p) continue;
      positions.set(id, { x, y: anchor.y });
      x += nw(id) + FT_NODESEP;
    }
  }
}

/** Generation-based family tree layout — couples side-by-side, children in a row below. */
export function applyDagreLayout(
  nodes: TreeNode[],
  edges: TreeEdge[],
  sizes: Map<string, NodeBoxSize>
): TreeNode[] {
  const nw = (id: string) => sizes.get(id)?.width ?? FT_NODE_MIN_W;

  if (nodes.length === 0) return nodes;

  if (edges.length === 0) {
    let x = FT_PAD;
    return nodes.map((n) => {
      const pos = { x, y: FT_PAD };
      x += nw(n.id) + FT_NODESEP;
      return { ...n, ...pos };
    });
  }

  const maps = buildGraphMaps(nodes, edges);
  const roots = nodes.filter((n) => !maps.hasParent.has(n.id));
  const startNodes = roots.length > 0 ? roots : nodes;

  const positions = new Map<string, { x: number; y: number }>();
  const placed = new Set<string>();
  let offsetX = FT_PAD;

  for (const root of startNodes) {
    if (placed.has(root.id)) continue;
    const layout = layoutSubtree(root.id, maps, placed, sizes);
    if (layout.width === 0) continue;

    for (const [id, pos] of layout.positions) {
      positions.set(id, { x: pos.x + offsetX, y: pos.y + FT_PAD });
    }
    offsetX += layout.width + FT_NODESEP * 2;
  }

  alignSiblingRows(nodes, positions, maps.siblingOf, sizes);

  for (const n of nodes) {
    if (!positions.has(n.id)) {
      positions.set(n.id, { x: offsetX, y: FT_PAD });
      offsetX += nw(n.id) + FT_NODESEP;
    }
  }

  return nodes.map((n) => {
    const p = positions.get(n.id)!;
    return { ...n, x: p.x, y: p.y };
  });
}

export function toFlowNodes(
  nodes: TreeNode[],
  entityMap: Map<string, BaseEntity>,
  sizes: Map<string, NodeBoxSize>,
  opts: { selectedId: string | null; mode: "edit" | "view" }
): Node<FamilyTreeNodeData>[] {
  return nodes.map((n, i) => {
    const box = sizes.get(n.id) ?? estimateNodeSize(n, n.entityId ? entityMap.get(n.entityId) : undefined);
    return {
      id: n.id,
      type: "familyTreeNode",
      position: { x: n.x, y: n.y },
      data: {
        treeNode: n,
        linked: n.entityId ? entityMap.get(n.entityId) : undefined,
        isSelected: opts.selectedId === n.id,
        mode: opts.mode,
        enterIndex: i,
        handlesVisible: false,
        boxWidth: box.width,
        boxHeight: box.height,
      },
      draggable: false,
      selectable: true,
      className: "family-tree-node-wrapper",
    };
  });
}

export function toFlowEdges(
  edges: TreeEdge[],
  nodes: TreeNode[],
  mode: "edit" | "view"
): Edge[] {
  const pos = new Map(nodes.map((n) => [n.id, n]));

  return edges.flatMap((e) => {
    const from = pos.get(e.fromId);
    const to = pos.get(e.toId);
    if (!from || !to) return [];

    const horizontal = isHorizontalKind(e.kind);
    const cfg = RELATION_KIND_CONFIG[e.kind as keyof typeof RELATION_KIND_CONFIG];
    const color = cfg?.color ?? "var(--border)";
    const dashed = e.kind === "eş" || e.kind === "partner";

    let sourceHandle = "bottom";
    let targetHandle = "top";

    if (horizontal) {
      if (from.x <= to.x) {
        sourceHandle = "right";
        targetHandle = "left";
      } else {
        sourceHandle = "left";
        targetHandle = "right";
      }
    } else if (e.kind === "ebeveyn") {
      sourceHandle = "top";
      targetHandle = "bottom";
    }

    const label = edgeCaption(e);

    return [
      {
        id: e.id,
        source: e.fromId,
        target: e.toId,
        type: "familyTreeEdge",
        sourceHandle,
        targetHandle,
        animated: false,
        label: label || undefined,
        style: {
          stroke: color,
          strokeWidth: horizontal ? 1.85 : 2,
          strokeDasharray: dashed ? "5 4" : undefined,
          strokeLinecap: "round" as const,
        },
        deletable: mode === "edit",
        data: {
          treeEdge: e,
          horizontal,
          kind: e.kind,
        },
      },
    ];
  });
}

export function layoutAndAdapt(
  nodes: TreeNode[],
  edges: TreeEdge[],
  entityMap: Map<string, BaseEntity>,
  opts: { selectedId: string | null; mode: "edit" | "view" }
): { nodes: TreeNode[]; edges: TreeEdge[]; flowNodes: Node<FamilyTreeNodeData>[]; flowEdges: Edge[] } {
  const { nodes: cleanNodes, edges: cleanEdges } = sanitizeGraph(nodes, edges);
  const sizes = buildNodeSizeMap(cleanNodes, entityMap);
  const laid = applyDagreLayout(cleanNodes, cleanEdges, sizes);
  return {
    nodes: laid,
    edges: cleanEdges,
    flowNodes: toFlowNodes(laid, entityMap, sizes, opts),
    flowEdges: toFlowEdges(cleanEdges, laid, opts.mode),
  };
}
