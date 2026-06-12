"use client";

import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  type EdgeProps,
} from "@xyflow/react";
import { cn } from "@/lib/utils";

export function FamilyTreeEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  label,
  data,
}: EdgeProps) {
  const horizontal = Boolean(data?.horizontal);
  const kind = typeof data?.kind === "string" ? data.kind : "";

  const [path, labelX, labelY] = horizontal
    ? getBezierPath({
        sourceX,
        sourceY,
        sourcePosition,
        targetX,
        targetY,
        targetPosition,
        curvature: 0.22,
      })
    : getSmoothStepPath({
        sourceX,
        sourceY,
        sourcePosition,
        targetX,
        targetY,
        targetPosition,
        borderRadius: 16,
        offset: 12,
      });

  const stroke = (style?.stroke as string) ?? "var(--border)";

  return (
    <>
      <BaseEdge
        id={`${id}-glow`}
        path={path}
        style={{
          ...style,
          stroke,
          strokeWidth: horizontal ? 8 : 9,
          opacity: 0.12,
          strokeDasharray: undefined,
        }}
        interactionWidth={0}
      />
      <BaseEdge
        id={id}
        path={path}
        style={style}
        className={cn(
          "family-tree-edge-line",
          kind && `family-tree-edge-line--${kind}`
        )}
      />
      {label ? (
        <EdgeLabelRenderer>
          <div
            className={cn(
              "family-tree-edge-label nodrag nopan",
              kind && `family-tree-edge-label--${kind}`
            )}
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px) scale(0.68)`,
            }}
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

export const familyTreeEdgeTypes = {
  familyTreeEdge: FamilyTreeEdge,
};
