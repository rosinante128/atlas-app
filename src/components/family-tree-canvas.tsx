"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  Controls,
  NodeToolbar,
  useReactFlow,
  Position,
  ConnectionMode,
  type Connection,
  type Node,
  type OnConnectStart,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Eye,
  GitBranch,
  Link2,
  Link2Off,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { nanoid } from "nanoid";
import { db } from "@/lib/db";
import {
  layoutAndAdapt,
  sanitizeGraph,
  inferConnectionEdge,
  hasEdge,
  parentChildEdges,
  makeTreeEdge,
  type FamilyTreeNodeData,
} from "@/lib/family-tree-flow";
import type { BaseEntity, FamilyTree, TreeEdge, TreeNode } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { EntityPickerDialog } from "./entity-picker-dialog";
import {
  familyTreeNodeTypes,
  nodeDisplayName,
} from "./family-tree-node";
import { familyTreeEdgeTypes } from "./family-tree-edge";
import { toast } from "sonner";

interface Props {
  tree: FamilyTree;
  onSave: (
    patch: Partial<Pick<FamilyTree, "nodes" | "edges" | "graphSaveGen">>
  ) => Promise<void>;
}

type ViewMode = "edit" | "view";

function FamilyTreeFlowInner({ tree, onSave }: Props) {
  const router = useRouter();
  const { fitView } = useReactFlow();

  const [mode, setMode] = React.useState<ViewMode>("edit");
  const [treeNodes, setTreeNodes] = React.useState<TreeNode[]>(tree.nodes);
  const [treeEdges, setTreeEdges] = React.useState<TreeEdge[]>(tree.edges);
  const [dirty, setDirty] = React.useState(false);

  const [addDialog, setAddDialog] = React.useState(false);
  const [menuNodeId, setMenuNodeId] = React.useState<string | null>(null);
  const [editingNodeId, setEditingNodeId] = React.useState<string | null>(null);
  const [quickAdd, setQuickAdd] = React.useState<{
    kind: "ebeveyn" | "eş" | "çocuk";
    label: string;
    name: string;
    emoji: string;
  } | null>(null);
  const [linkingNodeId, setLinkingNodeId] = React.useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [linkFromNodeId, setLinkFromNodeId] = React.useState<string | null>(null);
  const [connectSourceId, setConnectSourceId] = React.useState<string | null>(null);
  const [connectingActive, setConnectingActive] = React.useState(false);
  const [connectHoverId, setConnectHoverId] = React.useState<string | null>(null);

  const allEntities: BaseEntity[] =
    useLiveQuery(() => db.entities.filter((e) => !e.archived).toArray(), []) ?? [];
  const entityMap = React.useMemo(
    () => new Map(allEntities.map((e) => [e.id, e])),
    [allEntities]
  );

  const nodesRef = React.useRef(treeNodes);
  const edgesRef = React.useRef(treeEdges);
  const saveQueueRef = React.useRef(Promise.resolve());
  const saveGenRef = React.useRef(0);
  const connectingRef = React.useRef(false);
  nodesRef.current = treeNodes;
  edgesRef.current = treeEdges;

  React.useEffect(() => {
    const { nodes, edges } = sanitizeGraph(tree.nodes, tree.edges);
    nodesRef.current = nodes;
    edgesRef.current = edges;
    setTreeNodes(nodes);
    setTreeEdges(edges);
    setDirty(false);
    setMenuNodeId(null);
    setEditingNodeId(null);
    setQuickAdd(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tree.id]);

  type GraphUpdate =
    | { nodes: TreeNode[]; edges: TreeEdge[] }
    | ((prev: { nodes: TreeNode[]; edges: TreeEdge[] }) => {
        nodes: TreeNode[];
        edges: TreeEdge[];
      });

  const applyGraph = React.useCallback((update: GraphUpdate) => {
    const prev = { nodes: nodesRef.current, edges: edgesRef.current };
    const next = typeof update === "function" ? update(prev) : update;
    const { nodes, edges } = sanitizeGraph(next.nodes, next.edges);
    nodesRef.current = nodes;
    edgesRef.current = edges;
    setTreeNodes(nodes);
    setTreeEdges(edges);
    setDirty(true);
  }, []);

  const layout = React.useMemo(() => {
    const base = layoutAndAdapt(treeNodes, treeEdges, entityMap, {
      selectedId: menuNodeId,
      mode,
    });
    return {
      ...base,
      flowNodes: base.flowNodes.map((n) => ({
        ...n,
        data: {
          ...n.data,
          handlesVisible:
            connectingActive &&
            (n.id === connectSourceId || n.id === connectHoverId),
        },
      })),
    };
  }, [
    treeNodes,
    treeEdges,
    entityMap,
    menuNodeId,
    mode,
    connectingActive,
    connectSourceId,
    connectHoverId,
  ]);

  const graphSig = React.useMemo(
    () =>
      `${treeNodes.map((n) => n.id).join("\0")}|${treeEdges.map((e) => `${e.id}:${e.fromId}:${e.toId}`).join("\0")}`,
    [treeNodes, treeEdges]
  );

  const noop = React.useCallback(() => {}, []);

  React.useEffect(() => {
    if (!dirty) return;
    const gen = ++saveGenRef.current;
    const t = setTimeout(() => {
      saveQueueRef.current = saveQueueRef.current
        .then(async () => {
          if (gen !== saveGenRef.current) return;
          const nodes = nodesRef.current;
          const edges = edgesRef.current;
          await onSave({ nodes, edges, graphSaveGen: gen });
          if (gen !== saveGenRef.current) {
            setDirty(true);
            return;
          }
          setDirty(false);
        })
        .catch(() => {
          toast.error("Soy ağacı kaydedilemedi");
          setDirty(true);
        });
    }, 400);
    return () => clearTimeout(t);
  }, [dirty, graphSig, onSave]);

  React.useEffect(() => {
    if (layout.flowNodes.length === 0) return;
    const t = setTimeout(() => fitView({ padding: 0.2, duration: 250 }), 100);
    return () => clearTimeout(t);
  }, [graphSig, tree.id, fitView, layout.flowNodes.length]);

  const addEdgeToGraph = React.useCallback(
    (fromId: string, toId: string, kind: string, label?: string) => {
      if (fromId === toId) return false;
      if (hasEdge(edgesRef.current, fromId, toId, kind)) {
        toast.message("Bu bağ zaten var");
        return false;
      }
      applyGraph(({ nodes, edges }) => ({
        nodes,
        edges: [...edges, makeTreeEdge(fromId, toId, kind, label)],
      }));
      return true;
    },
    [applyGraph]
  );

  const handleQuickAdd = (parentId: string) => {
    if (!quickAdd || !quickAdd.name.trim()) return;
    const newNode: TreeNode = {
      id: nanoid(),
      name: quickAdd.name.trim(),
      emoji: quickAdd.emoji || "👤",
      x: 0,
      y: 0,
    };
    let edgeFrom = parentId;
    let edgeTo = newNode.id;
    let structKind = quickAdd.kind;
    if (quickAdd.kind === "ebeveyn") {
      structKind = "çocuk";
      edgeFrom = newNode.id;
      edgeTo = parentId;
    }
    const userLabel = quickAdd.label.trim();
    const label = userLabel && userLabel !== structKind ? userLabel : undefined;

    applyGraph(({ nodes, edges }) => {
      let nextEdges = [...edges];
      if (structKind === "çocuk") {
        nextEdges = [
          ...nextEdges,
          ...parentChildEdges(edgeFrom, edgeTo, edges, label),
        ];
      } else {
        if (!hasEdge(edges, edgeFrom, edgeTo, structKind)) {
          nextEdges.push(makeTreeEdge(edgeFrom, edgeTo, structKind, label));
        }
      }
      return {
        nodes: [...nodes, newNode],
        edges: nextEdges,
      };
    });
    setQuickAdd(null);
    setMenuNodeId(null);
  };

  const endConnecting = React.useCallback(() => {
    connectingRef.current = false;
    setConnectingActive(false);
    setConnectSourceId(null);
    setConnectHoverId(null);
  }, []);

  const onConnectStart: OnConnectStart = React.useCallback((_event, params) => {
    connectingRef.current = true;
    setConnectingActive(true);
    setConnectSourceId(params.nodeId ?? null);
  }, []);

  const onConnectEnd = React.useCallback(() => {
    endConnecting();
  }, [endConnecting]);

  const onNodeMouseEnter = React.useCallback(
    (_: React.MouseEvent, node: Node<FamilyTreeNodeData>) => {
      if (connectingRef.current) setConnectHoverId(node.id);
    },
    []
  );

  const onNodeMouseLeave = React.useCallback(
    (_: React.MouseEvent, node: Node<FamilyTreeNodeData>) => {
      setConnectHoverId((prev) => (prev === node.id ? null : prev));
    },
    []
  );

  const onConnect = React.useCallback(
    (connection: Connection) => {
      const inferred = inferConnectionEdge({
        source: connection.source!,
        target: connection.target!,
        sourceHandle: connection.sourceHandle,
        targetHandle: connection.targetHandle,
      });
      if (!inferred) return;
      if (addEdgeToGraph(inferred.fromId, inferred.toId, inferred.kind)) {
        toast.success("Bağ eklendi");
      }
      endConnecting();
    },
    [addEdgeToGraph, endConnecting]
  );

  const isValidConnection = React.useCallback(
    (edgeOrConn: Connection | { source?: string | null; target?: string | null; sourceHandle?: string | null; targetHandle?: string | null }) => {
      const source = edgeOrConn.source;
      const target = edgeOrConn.target;
      if (!source || !target) return false;
      if (source === target) return false;
      const inferred = inferConnectionEdge({
        source,
        target,
        sourceHandle: edgeOrConn.sourceHandle,
        targetHandle: edgeOrConn.targetHandle,
      });
      if (!inferred) return false;
      return !hasEdge(edgesRef.current, inferred.fromId, inferred.toId, inferred.kind);
    },
    []
  );

  const startConnectMode = React.useCallback((nodeId: string) => {
    setLinkFromNodeId(nodeId);
    setQuickAdd(null);
    setMenuNodeId(nodeId);
  }, []);

  const confirmConnectLink = React.useCallback(
    (fromId: string, toId: string, kind: string, label?: string) => {
      let from = fromId;
      let to = toId;
      let edgeKind = kind;
      if (kind === "ebeveyn") {
        edgeKind = "çocuk";
        from = toId;
        to = fromId;
      }
      if (edgeKind === "çocuk") {
        applyGraph(({ nodes, edges }) => ({
          nodes,
          edges: [...edges, ...parentChildEdges(from, to, edges, label)],
        }));
        toast.success("Bağ eklendi");
        setLinkFromNodeId(null);
        setMenuNodeId(null);
        return;
      }
      if (addEdgeToGraph(from, to, edgeKind, label)) {
        toast.success("Bağ eklendi");
        setLinkFromNodeId(null);
        setMenuNodeId(null);
      }
    },
    [addEdgeToGraph, applyGraph]
  );

  const deleteNode = (id: string) => {
    applyGraph(({ nodes, edges }) => ({
      nodes: nodes.filter((n) => n.id !== id),
      edges: edges.filter((e) => e.fromId !== id && e.toId !== id),
    }));
    setMenuNodeId(null);
  };

  const updateNode = (id: string, p: Partial<TreeNode>) => {
    applyGraph(({ nodes, edges }) => ({
      nodes: nodes.map((n) => (n.id === id ? { ...n, ...p } : n)),
      edges,
    }));
  };

  const onNodeClick = React.useCallback(
    (_: React.MouseEvent, node: Node<FamilyTreeNodeData>) => {
      const linked = node.data.linked;
      if (mode === "view") {
        if (linked) {
          const href =
            linked.type === "custom" && linked.collectionId
              ? `/c/${linked.collectionId}/${linked.id}`
              : `/${linked.type}/${linked.id}`;
          router.push(href);
        }
        return;
      }
      setMenuNodeId((p) => (p === node.id ? null : node.id));
      setQuickAdd(null);
      setLinkFromNodeId(null);
      setEditingNodeId(null);
    },
    [mode, router]
  );

  const onPaneClick = React.useCallback(() => {
    setMenuNodeId(null);
    setQuickAdd(null);
    setLinkFromNodeId(null);
    endConnecting();
    setEditingNodeId(null);
  }, [endConnecting]);

  const onEdgesDelete = React.useCallback(
    (deleted: { id: string }[]) => {
      const ids = new Set(deleted.map((e) => e.id));
      applyGraph(({ nodes, edges }) => ({
        nodes,
        edges: edges.filter((e) => !ids.has(e.id)),
      }));
    },
    [applyGraph]
  );

  const menuNode = treeNodes.find((n) => n.id === menuNodeId);
  const editNode = treeNodes.find((n) => n.id === editingNodeId);

  return (
    <div className="flex flex-col h-full family-tree-shell">
      <div className="family-tree-toolbar flex items-center gap-2 px-4 py-2 border-b border-border/60 shrink-0">
        <div className="inline-flex rounded-lg border border-border/70 p-0.5 bg-muted/50 backdrop-blur-sm">
          {(["edit", "view"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setMenuNodeId(null);
              }}
              className={cn(
                "px-2.5 py-1 text-xs rounded-md inline-flex items-center gap-1.5 transition-all duration-200",
                mode === m
                  ? "bg-background shadow-sm text-foreground scale-[1.02]"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {m === "edit" ? <Pencil className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              {m === "edit" ? "Düzenle" : "Görünüm"}
            </button>
          ))}
        </div>

        {mode === "edit" && (
          <>
            <div className="w-px h-5 bg-border" />
            <Button
              type="button"
              size="sm"
              className="h-7 px-3 text-xs gap-1.5 rounded-lg shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98]"
              onClick={() => setAddDialog(true)}
            >
              <Plus className="h-3.5 w-3.5" /> Kişi Ekle
            </Button>
            <span className="text-[10px] text-muted-foreground/70 hidden sm:inline family-tree-hint">
              Bağ: noktaya tıkla veya sürükle
            </span>
          </>
        )}

        <div className="flex-1" />

        {dirty && (
          <span className="text-[10px] text-muted-foreground/60 flex items-center gap-1.5 family-tree-saving">
            <span className="family-tree-saving-dot" />
            kaydediliyor…
          </span>
        )}
      </div>

      <div className="flex-1 min-h-0 relative family-tree-canvas">
        <div className="family-tree-vignette pointer-events-none" aria-hidden />
        {treeNodes.length === 0 ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 pointer-events-none select-none">
            <div className="family-tree-empty-icon text-7xl">🌳</div>
            <div className="text-center space-y-1.5 family-tree-empty-copy">
              <p className="text-sm font-semibold text-muted-foreground/70">Henüz kimse eklenmedi</p>
              <p className="text-xs text-muted-foreground/45">Yukarıdaki &quot;Kişi Ekle&quot; ile başla</p>
            </div>
          </div>
        ) : (
          <ReactFlow
            nodes={layout.flowNodes}
            edges={layout.flowEdges}
            onNodesChange={noop}
            onEdgesChange={noop}
            onConnect={mode === "edit" ? onConnect : undefined}
            onConnectStart={mode === "edit" ? onConnectStart : undefined}
            onConnectEnd={mode === "edit" ? onConnectEnd : undefined}
            onNodeMouseEnter={mode === "edit" ? onNodeMouseEnter : undefined}
            onNodeMouseLeave={mode === "edit" ? onNodeMouseLeave : undefined}
            isValidConnection={mode === "edit" ? isValidConnection : undefined}
            connectionMode={ConnectionMode.Loose}
            connectionLineStyle={{
              stroke: "var(--primary)",
              strokeWidth: 2.5,
              opacity: 1,
            }}
            connectionLineContainerStyle={{ zIndex: 1000 }}
            nodeTypes={familyTreeNodeTypes}
            edgeTypes={familyTreeEdgeTypes}
            onNodeClick={onNodeClick}
            onPaneClick={onPaneClick}
            onEdgesDelete={mode === "edit" ? onEdgesDelete : undefined}
            nodesDraggable={false}
            nodesConnectable={mode === "edit"}
            elementsSelectable={mode === "edit"}
            edgesFocusable={mode === "edit"}
            connectOnClick={mode === "edit"}
            connectionRadius={28}
            fitView
            minZoom={0.35}
            maxZoom={1.5}
            proOptions={{ hideAttribution: true }}
            className={cn(
              "family-tree-flow bg-transparent",
              connectingActive && "family-tree-flow--connecting"
            )}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={22}
              size={1.2}
              color="color-mix(in oklch, var(--border) 65%, transparent)"
            />
            <Controls showInteractive={false} className="family-tree-controls" />
          </ReactFlow>
        )}

        {menuNode && mode === "edit" && editingNodeId !== menuNode.id && (
          <NodeToolbar nodeId={menuNode.id} isVisible position={Position.Bottom} offset={12}>
            <ActionMenu
              node={menuNode}
              linked={menuNode.entityId ? entityMap.get(menuNode.entityId) : undefined}
              existingNodes={treeNodes}
              connectMode={linkFromNodeId === menuNode.id}
              quickAdd={quickAdd}
              onSetQuickAdd={setQuickAdd}
              onConfirmAdd={() => handleQuickAdd(menuNode.id)}
              onStartConnect={() => startConnectMode(menuNode.id)}
              onConfirmConnect={(toId, kind, label) =>
                confirmConnectLink(menuNode.id, toId, kind, label)
              }
              onCancelConnect={() => setLinkFromNodeId(null)}
              onEdit={() => {
                setEditingNodeId(menuNode.id);
                setMenuNodeId(null);
              }}
              onDelete={() => deleteNode(menuNode.id)}
              onLinkEntity={() => {
                setLinkingNodeId(menuNode.id);
                setPickerOpen(true);
                setMenuNodeId(null);
              }}
              onUnlinkEntity={() => {
                updateNode(menuNode.id, { entityId: undefined });
                setMenuNodeId(null);
              }}
              onClose={() => {
                setMenuNodeId(null);
                setQuickAdd(null);
                setLinkFromNodeId(null);
              }}
            />
          </NodeToolbar>
        )}

        {editNode && mode === "edit" && (
          <NodeToolbar nodeId={editNode.id} isVisible position={Position.Bottom} offset={8}>
            <NodeEdit
              node={editNode}
              onCommit={(p) => {
                updateNode(editNode.id, p);
                setEditingNodeId(null);
              }}
              onCancel={() => setEditingNodeId(null)}
            />
          </NodeToolbar>
        )}
      </div>

      {addDialog && (
        <AddPersonDialog
          existingNodes={treeNodes}
          onConfirm={(name, emoji, connectToId, connectKind, connectLabel) => {
            const newNode: TreeNode = { id: nanoid(), name, emoji, x: 0, y: 0 };
            applyGraph(({ nodes, edges }) => {
              let nextEdges = edges;
              if (connectToId) {
                let fromId = connectToId;
                let toId = newNode.id;
                let kind = connectKind;
                if (connectKind === "ebeveyn") {
                  kind = "çocuk";
                  fromId = newNode.id;
                  toId = connectToId;
                }
                const label =
                  connectLabel && connectLabel !== kind ? connectLabel : undefined;
                if (kind === "çocuk") {
                  nextEdges = [
                    ...edges,
                    ...parentChildEdges(fromId, toId, edges, label),
                  ];
                } else if (!hasEdge(edges, fromId, toId, kind)) {
                  nextEdges = [...edges, makeTreeEdge(fromId, toId, kind, label)];
                }
              }
              return {
                nodes: [...nodes, newNode],
                edges: nextEdges,
              };
            });
            setAddDialog(false);
          }}
          onClose={() => setAddDialog(false)}
        />
      )}

      <EntityPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onPick={(_, entity) => {
          const safeTitle =
            typeof entity.title === "string" && entity.title.trim()
              ? entity.title.trim()
              : "İsimsiz";
          if (linkingNodeId) {
            updateNode(linkingNodeId, {
              entityId: entity.id,
              name: safeTitle,
              emoji: entity.emoji ?? "👤",
            });
          }
          setPickerOpen(false);
          setLinkingNodeId(null);
        }}
      />
    </div>
  );
}

export function FamilyTreeCanvas(props: Props) {
  return (
    <ReactFlowProvider>
      <FamilyTreeFlowInner {...props} />
    </ReactFlowProvider>
  );
}

/* ── ActionMenu ── */

interface ActionMenuProps {
  node: TreeNode;
  linked?: BaseEntity;
  existingNodes: TreeNode[];
  connectMode: boolean;
  quickAdd: { kind: "ebeveyn" | "eş" | "çocuk"; label: string; name: string; emoji: string } | null;
  onSetQuickAdd: (v: { kind: "ebeveyn" | "eş" | "çocuk"; label: string; name: string; emoji: string } | null) => void;
  onConfirmAdd: () => void;
  onStartConnect: () => void;
  onConfirmConnect: (toId: string, kind: string, label?: string) => void;
  onCancelConnect: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onLinkEntity: () => void;
  onUnlinkEntity: () => void;
  onClose: () => void;
}

const MENU_W = 210;

function ActionMenu({
  node,
  linked,
  existingNodes,
  connectMode,
  quickAdd,
  onSetQuickAdd,
  onConfirmAdd,
  onStartConnect,
  onConfirmConnect,
  onCancelConnect,
  onEdit,
  onDelete,
  onLinkEntity,
  onUnlinkEntity,
  onClose,
}: ActionMenuProps) {
  const nameRef = React.useRef<HTMLInputElement>(null);
  const [linkToId, setLinkToId] = React.useState("");
  const [linkKind, setLinkKind] = React.useState("çocuk");
  const [linkLabel, setLinkLabel] = React.useState("");

  const others = existingNodes.filter((n) => n.id !== node.id);

  React.useEffect(() => {
    if (quickAdd) setTimeout(() => nameRef.current?.focus(), 50);
  }, [quickAdd?.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const addBtns: {
    kind: "ebeveyn" | "eş" | "çocuk";
    label: string;
    defaultLabel: string;
    arrow: string;
    color: string;
  }[] = [
    { kind: "ebeveyn", label: "Üst", defaultLabel: "ebeveyn", arrow: "↑", color: "var(--c-character)" },
    { kind: "çocuk", label: "Alt", defaultLabel: "çocuk", arrow: "↓", color: "var(--c-character)" },
    { kind: "eş", label: "Ekle", defaultLabel: "eş", arrow: "↔", color: "oklch(0.60 0.22 350)" },
  ];

  const linkKindOptions = [
    { value: "çocuk", label: "Çocuk (ben ebeveynim)" },
    { value: "ebeveyn", label: "Ebeveyn (o üstüm)" },
    { value: "eş", label: "Eş / Partner" },
    { value: "kardeş", label: "Kardeş" },
  ];

  return (
    <div
      className="family-tree-menu rounded-xl border border-border/80 bg-card/95 backdrop-blur-md shadow-xl overflow-hidden pointer-events-auto"
      style={{ width: MENU_W }}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border bg-muted/30">
        <span className="text-base leading-none">{linked?.emoji ?? node.emoji ?? "👤"}</span>
        <div className="flex-1 min-w-0">
          <p className="text-[12px] font-semibold leading-tight truncate">{nodeDisplayName(node, linked)}</p>
          {(node.subtitle ?? linked?.subtitle) && (
            <p className="text-[9px] text-muted-foreground truncate">{linked?.subtitle ?? node.subtitle}</p>
          )}
        </div>
        <button type="button" onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors shrink-0">
          <X className="h-3 w-3" />
        </button>
      </div>

      {connectMode ? (
        <div className="px-3 py-2.5 space-y-2">
          <p className="text-[10px] text-muted-foreground leading-snug">
            Mevcut kişiye bağ kur — ortak çocuk için ebeveyn↔çocuk seç.
          </p>
          <select
            value={linkToId}
            onChange={(e) => setLinkToId(e.target.value)}
            className="w-full text-xs rounded-lg border border-border bg-muted/60 px-2.5 py-2 outline-none focus:border-primary"
          >
            <option value="">Kişi seç…</option>
            {others.map((n) => (
              <option key={n.id} value={n.id}>
                {n.emoji ?? "👤"} {nodeDisplayName(n)}
              </option>
            ))}
          </select>
          <select
            value={linkKind}
            onChange={(e) => setLinkKind(e.target.value)}
            className="w-full text-xs rounded-lg border border-border bg-muted/60 px-2.5 py-2 outline-none focus:border-primary"
          >
            {linkKindOptions.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={linkLabel}
            placeholder="özel etiket (isteğe bağlı)"
            spellCheck={false}
            onChange={(e) => setLinkLabel(e.target.value)}
            className="w-full h-8 text-[11px] rounded-lg border border-border bg-muted/60 px-2.5 outline-none focus:border-primary"
          />
          <div className="flex gap-1.5">
            <Button
              size="sm"
              className="flex-1 h-7 text-xs rounded-lg"
              disabled={!linkToId}
              onClick={() =>
                onConfirmConnect(linkToId, linkKind, linkLabel.trim() || undefined)
              }
            >
              Bağla
            </Button>
            <button
              type="button"
              onClick={onCancelConnect}
              className="h-7 w-7 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:bg-accent"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : quickAdd ? (
        <div className="px-3 py-2.5 space-y-2">
          <input
            ref={nameRef}
            type="text"
            value={quickAdd.name}
            placeholder="İsim gir…"
            spellCheck={false}
            onChange={(e) => onSetQuickAdd({ ...quickAdd, name: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter") onConfirmAdd();
              if (e.key === "Escape") onSetQuickAdd(null);
            }}
            className="w-full h-8 text-[12px] rounded-lg border border-border bg-muted/60 px-2.5 outline-none focus:border-primary font-medium transition-colors"
          />
          <div className="flex items-center gap-1.5 rounded-lg border border-border bg-muted/60 px-2.5 py-1.5 focus-within:border-primary transition-colors">
            <Pencil className="h-2.5 w-2.5 text-muted-foreground/50 shrink-0" />
            <input
              type="text"
              value={quickAdd.label}
              placeholder="bağ türü…"
              spellCheck={false}
              onChange={(e) => onSetQuickAdd({ ...quickAdd, label: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") onConfirmAdd();
                if (e.key === "Escape") onSetQuickAdd(null);
              }}
              className="flex-1 text-[11px] bg-transparent outline-none placeholder:text-muted-foreground/40 italic text-muted-foreground"
            />
          </div>
          <div className="flex gap-1.5">
            <Button size="sm" onClick={onConfirmAdd} disabled={!quickAdd.name.trim()} className="flex-1 h-7 text-xs rounded-lg">
              Ekle
            </Button>
            <button
              type="button"
              onClick={() => onSetQuickAdd(null)}
              className="h-7 w-7 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:bg-accent transition-colors shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="p-2 space-y-1.5">
          <div className="grid grid-cols-3 gap-1">
            {addBtns.map(({ kind, label, defaultLabel, arrow, color }) => (
              <button
                key={kind}
                type="button"
                onClick={() => onSetQuickAdd({ kind, label: defaultLabel, name: "", emoji: "👤" })}
                className="flex flex-col items-center gap-0.5 rounded-lg py-2 border border-border hover:bg-accent transition-colors"
                style={{ color }}
              >
                <span className="text-sm font-bold leading-none">{arrow}</span>
                <span className="text-[9px] font-semibold">{label}</span>
              </button>
            ))}
          </div>
          <div className="h-px bg-border mx-0.5" />
          <button
            type="button"
            onClick={onStartConnect}
            className="w-full flex items-center justify-center gap-1.5 rounded-lg py-2 border border-border hover:bg-accent transition-colors text-[var(--c-character)]"
          >
            <GitBranch className="h-3 w-3" />
            <span className="text-[10px] font-semibold">Mevcut kişiye bağ kur</span>
          </button>
          <div className="h-px bg-border mx-0.5" />
          <div className="grid grid-cols-3 gap-1">
            <Aib title="Düzenle" onClick={onEdit}>
              <Pencil className="h-3 w-3" />
              <span className="text-[9px]">Düzenle</span>
            </Aib>
            {linked ? (
              <Aib title="Bağlantıyı kaldır" color="var(--c-character)" onClick={onUnlinkEntity}>
                <Link2Off className="h-3 w-3" />
                <span className="text-[9px]">Ayır</span>
              </Aib>
            ) : (
              <Aib title="Karaktere bağla" color="var(--c-character)" onClick={onLinkEntity}>
                <Link2 className="h-3 w-3" />
                <span className="text-[9px]">Bağla</span>
              </Aib>
            )}
            <Aib title="Sil" color="var(--destructive)" onClick={onDelete}>
              <Trash2 className="h-3 w-3" />
              <span className="text-[9px]">Sil</span>
            </Aib>
          </div>
        </div>
      )}
    </div>
  );
}

function NodeEdit({
  node,
  onCommit,
  onCancel,
}: {
  node: TreeNode;
  onCommit: (p: Partial<TreeNode>) => void;
  onCancel: () => void;
}) {
  const [name, setName] = React.useState(node.name);
  const [emoji, setEmoji] = React.useState(node.emoji ?? "👤");
  const [subtitle, setSub] = React.useState(node.subtitle ?? "");
  const [desc, setDesc] = React.useState(node.description ?? "");
  const ref = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    ref.current?.focus();
  }, []);
  const commit = () =>
    onCommit({
      name: name.trim() || "İsimsiz",
      emoji,
      subtitle: subtitle.trim() || undefined,
      description: desc.trim() || undefined,
    });

  return (
    <div
      className="rounded-xl border-2 border-primary bg-card shadow-xl p-2.5 flex flex-col gap-1.5 pointer-events-auto"
      style={{ width: 220 }}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex gap-1.5 items-center">
        <input
          type="text"
          value={emoji}
          onChange={(e) => setEmoji(e.target.value)}
          maxLength={2}
          className="w-8 text-center text-base bg-muted rounded-md border border-border outline-none focus:border-primary"
        />
        <input
          ref={ref}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="flex-1 text-sm bg-muted rounded-md border border-border px-2 py-1 outline-none focus:border-primary font-semibold"
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") onCancel();
          }}
        />
      </div>
      <input
        type="text"
        value={subtitle}
        onChange={(e) => setSub(e.target.value)}
        placeholder="Unvan / Rol…"
        className="text-xs bg-muted rounded-md border border-border px-2 py-1 outline-none focus:border-primary text-muted-foreground w-full"
      />
      <textarea
        value={desc}
        onChange={(e) => setDesc(e.target.value)}
        placeholder="Açıklama / Not…"
        rows={2}
        className="text-xs bg-muted rounded-md border border-border px-2 py-1 outline-none focus:border-primary text-muted-foreground w-full resize-none"
      />
      <div className="flex justify-end gap-1">
        <button type="button" onClick={onCancel} className="text-[10px] text-muted-foreground px-2 py-0.5 rounded hover:bg-accent">
          İptal
        </button>
        <button type="button" onClick={commit} className="text-[10px] text-primary-foreground bg-primary px-2 py-0.5 rounded font-semibold">
          Kaydet
        </button>
      </div>
    </div>
  );
}

function Aib({
  children,
  title,
  color,
  onClick,
}: {
  children: React.ReactNode;
  title: string;
  color?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className="flex flex-col items-center justify-center gap-0.5 rounded-lg py-2 border border-border text-muted-foreground hover:bg-accent transition-colors"
      style={color ? { color } : undefined}
    >
      {children}
    </button>
  );
}

function AddPersonDialog({
  existingNodes,
  onConfirm,
  onClose,
}: {
  existingNodes: TreeNode[];
  onConfirm: (name: string, emoji: string, connectToId: string | null, connectKind: string, connectLabel: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = React.useState("");
  const [emoji, setEmoji] = React.useState("👤");
  const [connectToId, setConnectToId] = React.useState("");
  const [connectKind, setConnectKind] = React.useState("çocuk");
  const [connectLabel, setConnectLabel] = React.useState("");
  const nameRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setTimeout(() => nameRef.current?.focus(), 50);
  }, []);

  const confirm = () => {
    if (!name.trim()) return;
    onConfirm(name.trim(), emoji || "👤", connectToId || null, connectKind, connectLabel);
  };

  const kindOptions = [
    { value: "çocuk", label: "Çocuk" },
    { value: "ebeveyn", label: "Ebeveyn" },
    { value: "eş", label: "Eş / Partner" },
    { value: "kardeş", label: "Kardeş" },
  ];

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.55)", backdropFilter: "blur(4px)" }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-card border border-border rounded-2xl shadow-2xl w-80 overflow-hidden">
        <div className="flex items-center justify-between px-4 pt-4 pb-3">
          <p className="text-sm font-semibold tracking-tight">Yeni Kişi</p>
          <button type="button" onClick={onClose} className="h-6 w-6 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-accent transition-colors">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="px-4 pb-4 space-y-2.5">
          <div className="flex gap-2 items-center">
            <input
              type="text"
              value={emoji}
              maxLength={2}
              onChange={(e) => setEmoji(e.target.value)}
              className="w-9 h-9 text-center text-lg rounded-lg border border-border bg-muted/60 outline-none focus:border-primary transition-colors shrink-0"
            />
            <input
              ref={nameRef}
              type="text"
              value={name}
              placeholder="İsim…"
              spellCheck={false}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") confirm();
                if (e.key === "Escape") onClose();
              }}
              className="flex-1 h-9 text-sm rounded-lg border border-border bg-muted/60 px-2.5 outline-none focus:border-primary font-medium transition-colors"
            />
          </div>
          {existingNodes.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground px-0.5">
                Bağlantı (isteğe bağlı)
              </p>
              <select
                value={connectToId}
                onChange={(e) => setConnectToId(e.target.value)}
                className="w-full text-xs rounded-lg border border-border bg-muted/60 px-2.5 py-2 outline-none focus:border-primary transition-colors"
              >
                <option value="">Bağlantısız</option>
                {existingNodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.emoji ?? "👤"} {nodeDisplayName(n)}
                  </option>
                ))}
              </select>
              {connectToId && (
                <>
                  <select
                    value={connectKind}
                    onChange={(e) => setConnectKind(e.target.value)}
                    className="w-full text-xs rounded-lg border border-border bg-muted/60 px-2.5 py-2 outline-none focus:border-primary transition-colors"
                  >
                    {kindOptions.map((k) => (
                      <option key={k.value} value={k.value}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1.5 rounded-lg border border-border bg-muted/60 px-2 py-1.5 focus-within:border-primary transition-colors">
                    <Pencil className="h-2.5 w-2.5 text-muted-foreground/50 shrink-0" />
                    <input
                      type="text"
                      value={connectLabel}
                      spellCheck={false}
                      placeholder="özel etiket (isteğe bağlı)…"
                      onChange={(e) => setConnectLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") confirm();
                      }}
                      className="flex-1 text-[11px] bg-transparent outline-none placeholder:text-muted-foreground/40 italic"
                    />
                  </div>
                </>
              )}
            </div>
          )}
          <Button type="button" className="w-full h-8 text-xs rounded-lg font-semibold" onClick={confirm} disabled={!name.trim()}>
            Ekle
          </Button>
        </div>
      </div>
    </div>
  );
}
