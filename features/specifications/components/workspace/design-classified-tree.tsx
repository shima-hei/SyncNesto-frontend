"use client";

import { ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useScreenViewPreference } from "../../lib/screen-view-preference";
import { DesignNodeList, type DesignExplorerNode } from "./design-node-list";

export type ClassificationBranch = {
  label: string;
  count: number;
  children: Map<string, ClassificationBranch>;
  nodes: DesignExplorerNode[];
};

export function buildClassification(
  nodes: DesignExplorerNode[],
  pathsFor: (node: DesignExplorerNode) => string[][],
): Map<string, ClassificationBranch> {
  const roots = new Map<string, ClassificationBranch>();
  for (const node of nodes) {
    for (const path of pathsFor(node)) {
      let siblings = roots;
      path.forEach((label, index) => {
        const branch = siblings.get(label) ?? {
          label,
          count: 0,
          children: new Map<string, ClassificationBranch>(),
          nodes: [],
        };
        branch.count++;
        if (index === path.length - 1) branch.nodes.push(node);
        siblings.set(label, branch);
        siblings = branch.children;
      });
    }
  }
  return roots;
}

export function DesignClassifiedTree({
  projectId,
  kind,
  classification,
  branches,
  detailHref,
  onSelect,
  selected,
}: {
  projectId: number;
  kind: "api" | "database";
  classification: string;
  branches: Map<string, ClassificationBranch>;
  detailHref?: (id: number) => string;
  onSelect: (id: number) => void;
  selected: Set<number>;
}) {
  const [stored, setStored] = useScreenViewPreference<string>(
    projectId,
    `classified-design-tree:${kind}:${classification}`,
    "",
  );
  const paths = stored.split("|").filter(Boolean);
  const expanded = new Set(paths);
  const tree = (items: Map<string, ClassificationBranch>, parent: string[]) => (
    <ul className="space-y-0.5">
      {[...items.values()]
        .sort((left, right) => left.label.localeCompare(right.label, "ja"))
        .map(({ label, count, children, nodes }) => {
          const path = [...parent, label];
          const key = encodeURIComponent(JSON.stringify(path));
          const open = expanded.has(key);
          return (
            <li key={key}>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-expanded={open}
                aria-label={`${label} ${count}件`}
                onClick={() =>
                  setStored(
                    (open
                      ? paths.filter((item) => item !== key)
                      : [...paths, key]
                    ).join("|"),
                  )
                }
                className="w-full min-w-0 justify-start gap-1 px-1"
              >
                <ChevronRightIcon className={cn(open && "rotate-90")} />
                <span className="truncate" title={label}>
                  {label}
                </span>
                <span className="ml-auto text-muted-foreground">{count}</span>
              </Button>
              {open && (
                <div className="ms-3 border-s ps-1">
                  {nodes.length > 0 && (
                    <DesignNodeList
                      nodes={nodes}
                      selected={selected}
                      detailHref={detailHref}
                      onSelect={onSelect}
                      sort="none"
                      groups={[]}
                      kind={kind}
                      preferIdentifier={kind === "database"}
                    />
                  )}
                  {children.size > 0 && tree(children, path)}
                </div>
              )}
            </li>
          );
        })}
    </ul>
  );
  return <div className="border-t pt-2">{tree(branches, [])}</div>;
}
