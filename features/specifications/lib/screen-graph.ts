import type {
  CollectionRead,
  DesignDiagram,
  DesignDiagramProjectsProjectIdDesignWorkspaceDiagramGetParams,
  DesignEdge,
  DesignNode,
} from "@/lib/api/generated/model";
import { readDesignDiagram, readScreenList } from "./workspace";
import { screenSearchId, unclassifiedTreePage } from "./screen-tree";

const graphPageSize = 100;
const maximumGraphPages = 5;

export async function readDesignGraph(
  projectId: number,
  params: DesignDiagramProjectsProjectIdDesignWorkspaceDiagramGetParams,
  signal?: AbortSignal,
): Promise<DesignDiagram & { displayedPrimary?: number }> {
  const getPage = (page: number) =>
    readDesignDiagram(
      projectId,
      {
        ...params,
        page,
        page_size: graphPageSize,
        include_references: true,
      },
      { signal },
    );
  const first = await getPage(1);
  const pageCount = Math.min(
    maximumGraphPages,
    Math.ceil(first.total / graphPageSize),
  );
  if (pageCount <= 1) return first;
  const rest = await Promise.all(
    Array.from({ length: pageCount - 1 }, (_, index) => getPage(index + 2)),
  );
  const nodes = new Map<number, DesignNode>();
  const primary = new Set<number>();
  const edges = new Map<string, DesignEdge>();
  for (const packet of [first, ...rest]) {
    const references = new Set(packet.reference_ids);
    for (const node of packet.nodes) {
      if (!references.has(node.id)) {
        primary.add(node.id);
        nodes.set(node.id, node);
      } else if (!primary.has(node.id)) nodes.set(node.id, node);
    }
    for (const edge of packet.edges)
      edges.set(`${edge.source_id}:${edge.id}`, edge);
  }
  return {
    ...first,
    nodes: [...nodes.values()].sort((left, right) => left.id - right.id),
    edges: [...edges.values()],
    reference_ids: [...nodes.keys()].filter((id) => !primary.has(id)),
    has_more_references: [first, ...rest].some(
      (packet) => packet.has_more_references,
    ),
    displayedPrimary: primary.size,
  };
}

export function groupOverview(
  nodes: DesignNode[],
  edges: DesignEdge[],
  collections: CollectionRead[],
  kind: "screen" | "database" = "screen",
) {
  const byId = new Map(collections.map((group) => [group.id, group]));
  function rootOf(id: string) {
    let group = byId.get(id);
    const seen = new Set<string>();
    while (
      group?.parent_id &&
      byId.has(group.parent_id) &&
      !seen.has(group.id)
    ) {
      seen.add(group.id);
      group = byId.get(group.parent_id);
    }
    return group?.id;
  }
  const keyIds = new Map(
    ["", ...[...byId.keys()].sort()].map((key, index) => [key, -(index + 1)]),
  );
  const keys = new Map<number, string>();
  const membership = new Map<number, number[]>();
  const summaries = new Map<
    number,
    { sample: DesignNode; count: number; pending: number }
  >();
  for (const node of nodes) {
    const roots = new Set(
      (node.group_ids ?? []).flatMap((key) =>
        kind === "database"
          ? byId.has(key)
            ? [key]
            : []
          : (rootOf(key) ?? []),
      ),
    );
    if (!roots.size) roots.add("");
    const assigned = [...roots].map((root) => {
      const id = keyIds.get(root)!;
      if (node.subtype !== "layout") {
        keys.set(id, root);
        summaries.set(id, {
          sample: node,
          count: (summaries.get(id)?.count ?? 0) + 1,
          pending:
            (summaries.get(id)?.pending ?? 0) + (node.pending_count ?? 0),
        });
      }
      return id;
    });
    membership.set(node.id, assigned);
  }
  const links = new Map<
    string,
    { edge: DesignEdge; transitions: DesignEdge[] }
  >();
  for (const edge of edges) {
    for (const source of membership.get(edge.source_id) ?? []) {
      for (const target of membership.get(edge.target_id) ?? []) {
        if (
          source === target ||
          !summaries.has(source) ||
          !summaries.has(target)
        )
          continue;
        const key = `${source}:${target}`;
        const existing = links.get(key);
        if (existing) existing.transitions.push(edge);
        else
          links.set(key, {
            edge: {
              ...edge,
              id: key,
              source_id: source,
              target_id: target,
              route_placement: null,
              mode: null,
            },
            transitions: [edge],
          });
      }
    }
  }
  return {
    groups: keys,
    nodes: [...summaries].map(([id, { sample, count, pending }]) => ({
      ...sample,
      id,
      title: byId.get(keys.get(id)!)?.name ?? "未分類",
      identifier: kind === "screen" ? `${count}画面` : `${count}テーブル`,
      pending_count: pending,
      field_labels: kind === "screen" && pending ? [`未確定 ${pending}件`] : [],
      placement: null,
    })),
    edges: [...links.values()].map(({ edge, transitions }) => ({
      ...edge,
      name:
        kind === "screen"
          ? `${transitions.length}件の遷移`
          : `${transitions.length}件の関係`,
    })),
    transitions: new Map(
      [...links].map(([key, value]) => [key, value.transitions]),
    ),
  };
}

export async function readScreenCandidates(
  projectId: number,
  query: string,
  signal?: AbortSignal,
) {
  const id = screenSearchId(query);
  const exact = id !== undefined;
  const result = await readDesignDiagram(
    projectId,
    {
      kind: "screen",
      q: exact ? undefined : query,
      screen_id: exact ? id : undefined,
      page_size: exact ? 1 : 30,
    },
    { signal },
  );
  return exact ? result.nodes.filter((node) => node.id === id) : result.nodes;
}

// An expanded branch has its own scope. The canvas can contain only one group,
// references to other groups, or a capped subset of all screens.
export async function readScreenTreePage(
  projectId: number,
  group: string,
  query: string,
  page: number,
  signal: AbortSignal,
) {
  if (!query && !group) {
    const data = await readScreenList(
      projectId,
      { unclassified: true, page, page_size: 50 },
      { signal },
    );
    return unclassifiedTreePage(data);
  }
  if (screenSearchId(query)) {
    const nodes = await readScreenCandidates(projectId, query, signal);
    return { nodes, total: nodes.length, next: undefined };
  }
  const pageSize = query ? 30 : 100;
  const data = await readDesignDiagram(
    projectId,
    {
      kind: "screen",
      group_id: group || undefined,
      q: query || undefined,
      page,
      page_size: pageSize,
    },
    { signal },
  );
  return {
    nodes: data.nodes,
    total: data.total,
    next: page * pageSize < data.total ? page + 1 : undefined,
  };
}
