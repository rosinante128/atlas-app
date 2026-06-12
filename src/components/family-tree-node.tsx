"use client";

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { Link2 } from "lucide-react";
import type { BaseEntity, TreeNode } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { FamilyTreeNodeData } from "@/lib/family-tree-flow";

export function nodeDisplayName(node: TreeNode, linked?: BaseEntity): string {
  const fromLinked = typeof linked?.title === "string" ? linked.title.trim() : "";
  const fromNode = typeof node.name === "string" ? node.name.trim() : "";
  return fromLinked || fromNode || "İsimsiz";
}

export function FamilyTreeNodeCard({
  node,
  linked,
  isSelected,
  width,
  height,
}: {
  node: TreeNode;
  linked?: BaseEntity;
  isSelected: boolean;
  width: number;
  height: number;
}) {
  return (
    <div
      className={cn(
        "family-tree-node-card rounded-lg border flex flex-col items-center justify-center gap-0.5 px-2.5 py-1.5 cursor-pointer",
        isSelected
          ? "family-tree-node-card--selected border-primary"
          : "family-tree-node-card--idle",
        linked && !isSelected && "family-tree-node-card--linked"
      )}
      style={{ width, height, minWidth: width, minHeight: height }}
    >
      <div className="text-[11.5px] font-semibold text-center leading-snug w-full tracking-tight break-words">
        {nodeDisplayName(node, linked)}
      </div>
      {(node.subtitle ?? linked?.subtitle) && (
        <div className="text-[8.5px] text-muted-foreground/75 text-center truncate w-full leading-tight">
          {linked?.subtitle ?? node.subtitle}
        </div>
      )}
      {node.description && (
        <div className="text-[8px] text-muted-foreground/55 text-center line-clamp-1 w-full italic leading-tight">
          {node.description}
        </div>
      )}
      {linked && (
        <div className="text-[7.5px] text-[var(--c-character)] flex items-center gap-0.5 leading-none">
          <Link2 className="h-2 w-2" /> bağlı
        </div>
      )}
    </div>
  );
}

/** 4 bağ noktası: üst, alt, sol, sağ — sadece bağ kurarken görünür */
const HANDLES = [
  { id: "top", type: "target" as const, position: Position.Top, style: { top: -6 } },
  { id: "bottom", type: "source" as const, position: Position.Bottom, style: { bottom: -6 } },
  { id: "left", type: "target" as const, position: Position.Left, style: { left: -6 } },
  { id: "right", type: "source" as const, position: Position.Right, style: { right: -6 } },
];

export function FamilyTreeCustomNode({ data }: NodeProps<Node<FamilyTreeNodeData>>) {
  const connectable = data.mode === "edit";

  return (
    <div
      className="group relative family-tree-node-shell"
      style={{ animationDelay: `${Math.min(data.enterIndex, 14) * 45}ms` }}
    >
      {connectable &&
        HANDLES.map((h) => (
          <Handle
            key={h.id}
            id={h.id}
            type={h.type}
            position={h.position}
            isConnectable={connectable}
            isConnectableStart
            isConnectableEnd
            style={h.style}
            className={cn(
              "family-tree-handle",
              data.handlesVisible && "family-tree-handle--visible"
            )}
          />
        ))}
      <FamilyTreeNodeCard
        node={data.treeNode}
        linked={data.linked}
        isSelected={data.isSelected}
        width={data.boxWidth}
        height={data.boxHeight}
      />
    </div>
  );
}

export const familyTreeNodeTypes = {
  familyTreeNode: FamilyTreeCustomNode,
};
