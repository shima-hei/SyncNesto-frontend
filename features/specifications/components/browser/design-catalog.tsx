import {
  type DesignBrowserProps,
  type useDesignLocation,
  type useScreenHistory,
} from "./design-location";

import { useEffect, useState } from "react";
import {
  hashKey,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { ApiError } from "@/lib/api/error";
import type {
  DesignEdge,
  DesignNode,
  PlacementInput,
} from "@/lib/api/generated/model";
import {
  specificationKeys,
  statusLabels,
  type Kind,
} from "../../lib/specification";
import {
  designKey,
  readDesignCollections,
  readDesignDiagram,
  savePlacements,
  saveScreenEdgePlacement,
} from "../../lib/workspace";
import type { ManualRoute } from "../../lib/orthogonal-route";
import { readDesignGraph } from "../../lib/screen-graph";
import { useScreenViewPreference } from "../../lib/screen-view-preference";
import { DesignTreeStatus } from "../workspace/design-tree-feedback";

export function useDesignCatalog(
  props: DesignBrowserProps,
  location: ReturnType<typeof useDesignLocation>,
  historyView: ReturnType<typeof useScreenHistory>,
) {
  const { projectId, kind } = props;
  const {
    setId,
    isScreen,
    group,
    search,
    schema,
    state,
    implementation,
    page,
    view,
    dictionaryAll,
    pageSize,
    detailId,
    logical,
  } = location;
  const { diagramGroup, screenId, collapsed } = historyView;
  const cache = useQueryClient();

  const [previewNodes] = useScreenViewPreference<boolean>(
    projectId,
    "preview",
    false,
  );

  const refresh = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: designKey(projectId) }),
      cache.invalidateQueries({ queryKey: specificationKeys.all(projectId) }),
    ]);
  };
  const { collections, groupStatus, groups, sets, selectedSet } =
    useDesignCollections(projectId, kind, setId);
  const graphKey = [
    ...designKey(projectId),
    kind,
    isScreen ? diagramGroup : group,
    setId,
    isScreen ? null : search,
    schema,
    state,
    isScreen ? null : implementation,
    isScreen ? null : page,
    isScreen || view === "diagram",
    dictionaryAll,
    screenId,
    isScreen && !collapsed && previewNodes,
  ] as const;
  const graph = useQuery({
    queryKey: graphKey,
    queryFn: ({ signal }) => {
      const params = {
        kind,
        group_id:
          group === "unclassified"
            ? undefined
            : screenId
              ? undefined
              : (isScreen ? diagramGroup : group) || undefined,
        unclassified: group === "unclassified" || undefined,
        screen_id: screenId,
        thumbnails: isScreen && !collapsed && previewNodes,
        collection_id: setId || undefined,
        include_references: isScreen || view === "diagram",
        q: isScreen ? undefined : search,
        namespace: kind === "database" ? schema : undefined,
        state:
          !isScreen && Object.hasOwn(statusLabels, state)
            ? (state as DesignNode["status"])
            : undefined,
        implementation: isScreen ? undefined : implementation || undefined,
        page: isScreen ? 1 : page,
        page_size: pageSize,
        dictionary_columns: dictionaryAll || undefined,
      };
      return isScreen || view === "diagram"
        ? readDesignGraph(projectId, params, signal)
        : readDesignDiagram(projectId, params, { signal });
    },
    retry: false,
    enabled: isScreen || (!detailId && view !== "output"),
  });
  const graphAccessDenied =
    graph.error instanceof ApiError && [401, 403].includes(graph.error.status);

  const nodes = graph.data?.nodes ?? [];
  const outsidePage = new Set(graph.data?.reference_ids ?? []);
  const matches = nodes.filter(
    (node) =>
      !outsidePage.has(node.id) &&
      (!group ||
        (group === "unclassified"
          ? !node.group_ids?.length
          : node.group_ids?.includes(group))) &&
      (!setId || node.collection_id === setId),
  );
  const matchingIds = new Set(matches.map((node) => node.id));
  const edgeList = (graph.data?.edges ?? []).filter(
    (item) =>
      (kind !== "database" ||
        item.kind === (logical ? "logical" : "foreign_key")) &&
      (matchingIds.has(item.source_id) || matchingIds.has(item.target_id)),
  );
  const referenceIds = new Set(
    edgeList
      .flatMap((item) => [item.source_id, item.target_id])
      .filter((value) => !matchingIds.has(value)),
  );
  const diagram = nodes.filter(
    (node) =>
      !node.placement?.hidden &&
      (matchingIds.has(node.id) || referenceIds.has(node.id)),
  );

  return {
    cache,
    refresh,
    graph,
    nodes,
    edgeList,
    diagram,
    groups,
    graphAccessDenied,
    matches,
    sets,
    referenceIds,
    selectedSet,
    groupStatus,
    graphKey,
    collections,
  } as const;
}

export function useDiagramSave(
  props: DesignBrowserProps,
  location: ReturnType<typeof useDesignLocation>,
  historyView: ReturnType<typeof useScreenHistory>,
  catalog: ReturnType<typeof useDesignCatalog>,
) {
  const { projectId, kind } = props;
  const { group, isScreen } = location;
  const { screenId, diagramGroup } = historyView;
  const { cache, refresh, graph } = catalog;
  const place = useMutation({
    mutationFn: async (positions: PlacementInput[]) => {
      const saved = await savePlacements(projectId, {
        group_id:
          group === "unclassified"
            ? undefined
            : screenId
              ? null
              : (isScreen ? diagramGroup : group) || null,
        screen_id: screenId,
        placements: positions,
      });
      await cache.invalidateQueries({
        queryKey: [...designKey(projectId), kind],
      });
      return saved;
    },
  });
  const routeSave = useMutation({
    mutationFn: ({
      edge,
      route,
    }: {
      edge: DesignEdge;
      route: ManualRoute | null;
    }) =>
      saveScreenEdgePlacement(projectId, {
        group_id:
          group === "unclassified"
            ? undefined
            : screenId
              ? null
              : (isScreen ? diagramGroup : group) || null,
        screen_id: screenId,
        source_id: edge.source_id,
        transition_id: edge.id,
        version: edge.route_placement?.version ?? 0,
        route,
      }),
    onSuccess: refresh,
    onError: () => void graph.refetch(),
  });
  const latestIsPlacement = place.submittedAt >= routeSave.submittedAt;
  const latestDiagramSave = latestIsPlacement ? place : routeSave;
  const { reset: resetDiagramSave } = latestDiagramSave;
  const [verifiedDiagramSave, setVerifiedDiagramSave] = useState(false);
  const diagramSaveState = latestDiagramSave.isPending
    ? "pending"
    : latestDiagramSave.isError
      ? mutationFailure(latestDiagramSave.error)
      : latestDiagramSave.isSuccess || verifiedDiagramSave
        ? "success"
        : "idle";
  const verifyDiagramSave =
    diagramSaveState === "unknown" || diagramSaveState === "conflict"
      ? async () => {
          const latest = await graph.refetch();
          if (!latest.isSuccess) return null;
          const placements = place.variables;
          const route = routeSave.variables;
          const applyWasConfirmed = latestIsPlacement
            ? Boolean(
                placements?.length &&
                placements.every((input) => {
                  const saved = latest.data.nodes.find(
                    (node) => node.id === input.specification_id,
                  )?.placement;
                  return (
                    saved?.x === input.x &&
                    saved.y === input.y &&
                    Boolean(saved.hidden) === Boolean(input.hidden)
                  );
                }),
              )
            : Boolean(
                route &&
                latest.data.edges.some(
                  (edge) =>
                    edge.id === route.edge.id &&
                    edge.source_id === route.edge.source_id &&
                    hashKey([edge.route_placement?.route ?? null]) ===
                      hashKey([route.route]),
                ),
              );
          resetDiagramSave();
          setVerifiedDiagramSave(applyWasConfirmed);
          return {
            applyWasConfirmed,
            kind: latestIsPlacement
              ? ("placement" as const)
              : ("route" as const),
          };
        }
      : undefined;
  useEffect(() => {
    if (diagramSaveState !== "success") return;
    const timer = window.setTimeout(() => {
      setVerifiedDiagramSave(false);
      resetDiagramSave();
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [diagramSaveState, resetDiagramSave]);
  const diagramSaveNotice = {
    state: diagramSaveState,
    verifying: graph.isFetching,
    onVerify: verifyDiagramSave,
  };

  return { verifyDiagramSave, place, routeSave, diagramSaveNotice } as const;
}

function useDesignCollections(projectId: number, kind: Kind, setId: string) {
  const collections = useQuery({
    queryKey: [...designKey(projectId), "collections"],
    queryFn: () => readDesignCollections(projectId),
  });
  const groupStatus =
    collections.isError || collections.isPending ? (
      <DesignTreeStatus query={collections} />
    ) : null;
  const groups =
    collections.data?.filter((item) => item.kind === "group") ?? [];
  const sets =
    collections.data?.filter(
      (item) => item.kind === (kind === "api" ? "api_set" : "db_model"),
    ) ?? [];
  const selectedSet = sets.find((item) => item.id === setId);

  return { collections, groupStatus, groups, sets, selectedSet };
}
