"use client";
import { useMemo, useState } from "react";
import {
  sankey as d3Sankey,
  sankeyLinkHorizontal,
  type SankeyNode,
  type SankeyLink,
} from "d3-sankey";

interface SankeyData {
  nodes: { name: string }[];
  links: { source: number; target: number; value: number }[];
}

interface SankeyChartProps {
  data: SankeyData;
  width?: number;
  height?: number;
}

type SNode = SankeyNode<{ name: string }, object>;
type SLink = SankeyLink<{ name: string }, object>;

const COLORS = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#f97316",
  "#06b6d4",
  "#84cc16",
  "#6366f1",
  "#d946ef",
];

function getColor(index: number): string {
  return COLORS[index % COLORS.length];
}

export function SankeyChart({ data, width = 900, height = 500 }: SankeyChartProps) {
  const [tooltip, setTooltip] = useState<{
    x: number;
    y: number;
    text: string;
  } | null>(null);

  const { nodes, links } = useMemo(() => {
    if (!data.nodes.length || !data.links.length) {
      return { nodes: [] as SNode[], links: [] as SLink[] };
    }

    const sankeyGenerator = d3Sankey<{ name: string }, object>()
      .nodeId((d: any) => d.index)
      .nodeWidth(20)
      .nodePadding(16)
      .extent([
        [1, 1],
        [width - 1, height - 6],
      ]);

    const graph = sankeyGenerator({
      nodes: data.nodes.map((n) => ({ ...n })),
      links: data.links.map((l) => ({ ...l })),
    });

    return {
      nodes: graph.nodes as SNode[],
      links: graph.links as SLink[],
    };
  }, [data, width, height]);

  if (data.nodes.length === 0 || data.links.length === 0) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-500 text-sm">
        No cash flow data for this month.
      </div>
    );
  }

  const pathGenerator = sankeyLinkHorizontal();

  return (
    <div className="relative">
      <svg
        width={width}
        height={height}
        className="w-full"
        viewBox={`0 0 ${width} ${height}`}
      >
        {/* Links */}
        {links.map((link, i) => {
          const sourceNode = link.source as SNode;
          const d = pathGenerator(link as any);
          return (
            <path
              key={i}
              d={d || ""}
              fill="none"
              stroke={getColor(sourceNode.index ?? i)}
              strokeOpacity={0.4}
              strokeWidth={Math.max(1, link.width ?? 1)}
              onMouseEnter={(e) =>
                setTooltip({
                  x: e.clientX,
                  y: e.clientY,
                  text: `${(link.source as SNode).name} \u2192 ${(link.target as SNode).name}: $${(link.value ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}`,
                })
              }
              onMouseLeave={() => setTooltip(null)}
              className="cursor-pointer hover:stroke-opacity-70 transition-all"
            />
          );
        })}

        {/* Nodes */}
        {nodes.map((node, i) => {
          const x0 = node.x0 ?? 0;
          const y0 = node.y0 ?? 0;
          const x1 = node.x1 ?? 0;
          const y1 = node.y1 ?? 0;
          const nodeHeight = y1 - y0;

          return (
            <g key={i}>
              <rect
                x={x0}
                y={y0}
                width={x1 - x0}
                height={Math.max(1, nodeHeight)}
                fill={getColor(i)}
                rx={3}
                onMouseEnter={(e) => {
                  const nodeValue = node.value ?? 0;
                  setTooltip({
                    x: e.clientX,
                    y: e.clientY,
                    text: `${node.name}: $${nodeValue.toLocaleString("en-US", { minimumFractionDigits: 2 })}`,
                  });
                }}
                onMouseLeave={() => setTooltip(null)}
              />
              <text
                x={x0 < width / 2 ? x0 - 6 : x1 + 6}
                y={(y0 + y1) / 2}
                dy="0.35em"
                textAnchor={x0 < width / 2 ? "end" : "start"}
                className="fill-gray-300 text-xs"
              >
                {node.name}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Tooltip */}
      {tooltip && (
        <div
          className="fixed z-50 px-3 py-2 rounded-lg bg-gray-900 text-white text-xs shadow-lg pointer-events-none"
          style={{ left: tooltip.x + 12, top: tooltip.y - 10 }}
        >
          {tooltip.text}
        </div>
      )}
    </div>
  );
}
