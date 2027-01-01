import { implementationFilter } from "../../lib/implementation-status";
import { designPage } from "@/features/specifications/lib/design-view";
import { useSearchParams } from "next/navigation";
import {
  useDeferredValue,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import {
  canCreateDocument,
  canUpdateDocument,
} from "@/features/auth/utils/authorization";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import type { DesignNode } from "@/lib/api/generated/model";
import { type Kind } from "../../lib/specification";
import { designDetailHref } from "../../lib/design-navigation";
import { useScreenViewPreference } from "../../lib/screen-view-preference";
import { readScreenListPage } from "../../lib/screen-list-location";

export type DesignDetail = {
  id: number;
  kind: Kind;
  role: ReturnType<typeof useCurrentProjectRole>;
};

export type DesignBrowserProps = {
  projectId: number;
  kind: Kind;
  initialGroup: string;
  initialView: string;
  expanded: boolean;
  unclassified: boolean;
  focusScreen?: number;
  detail?: DesignDetail;
  onNavigate: (updates: Record<string, string>) => void;
  workspaceGuardRef: MutableRefObject<(() => boolean) | null>;
};

export function useDesignLocation(props: DesignBrowserProps) {
  const { detail, projectId, initialGroup, kind, initialView } = props;
  const detailId = detail?.id;
  const { canCreate, canEdit } = useDesignAccess(projectId, detail);
  const browserParams = useSearchParams();

  const setBrowser = (updates: Record<string, string>, push = false) => {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const href = `${window.location.pathname}?${next}`;
    if (push) window.history.pushState(null, "", href);
    else window.history.replaceState(null, "", href);
  };
  const group = initialGroup;

  const setId = browserParams.get("set") ?? "";
  const setSetId = (set: string) =>
    setBrowser({ set, page: "", table: "" }, true);
  const q = kind === "screen" ? "" : (browserParams.get("q") ?? "");
  const searching = useRef(false);
  const setQ = (q: string) => {
    setBrowser({ q, page: "", table: "" }, !searching.current);
    searching.current = true;
  };
  const namespace = browserParams.get("namespace") ?? "";
  const setNamespace = (namespace: string) =>
    setBrowser({ namespace, page: "", table: "" });
  const state = browserParams.get("state") ?? "";
  const implementation =
    implementationFilter(browserParams.get("implementation")) ?? "";
  const apiId = Number(browserParams.get("api")) || undefined;
  const tableId = Number(browserParams.get("table")) || undefined;
  const schema = useDeferredValue(namespace);
  const search = useDeferredValue(q);
  const page = designPage(browserParams.get("page"));
  const setPage = (value: number) =>
    setBrowser({ page: value === 1 ? "" : String(value), table: "" }, true);

  const logical = browserParams.get("links") === "logical";
  const neighborhood = browserParams.get("scope") === "nearby";
  const direction = browserParams.get("direction") ?? "both";
  const hops = browserParams.get("hops") === "2" ? 2 : 1;

  const classification = browserParams.get("apiClassification");
  const apiSort =
    classification === "tag" ||
    classification === "group" ||
    classification === "set"
      ? classification
      : "path";
  const showEmptyGroups = browserParams.get("emptyDesignGroups") === "1";
  const databaseSort =
    browserParams.get("dbClassification") === "group" ? "group" : "schema";
  const order =
    browserParams.get("designSort") === "descending"
      ? "descending"
      : "ascending";
  const setOrder = (next: string) =>
    setBrowser({ designSort: next === "ascending" ? "" : next }, true);

  const dictionaryQuery = browserParams.get("columnQuery") ?? "";
  const dictionarySearch = useDeferredValue(dictionaryQuery);

  const view =
    kind === "api" && (!initialView || initialView === "tree")
      ? "list"
      : initialView || "diagram";

  const dictionaryAll =
    kind === "database" &&
    view === "dictionary" &&
    browserParams.get("dictionary") === "all";
  const pageSize = dictionaryAll ? 12 : 50;
  const isScreen = kind === "screen";
  const screenView = detailId
    ? "list"
    : view === "list" || view === "layouts"
      ? view
      : "diagram";
  const screenGraph = isScreen && screenView === "diagram";

  const detailHref = (id: number, columnId?: string) =>
    designDetailHref(
      projectId,
      id,
      view,
      browserParams,
      columnId
        ? { tab: "columns", focus: `content/columns/${columnId}/physical_name` }
        : undefined,
    );
  const dictionaryHref = (node: DesignNode, column?: string) => {
    const context = new URLSearchParams(browserParams);
    context.set("table", String(node.id));
    return designDetailHref(
      projectId,
      node.id,
      view,
      context,
      column
        ? { tab: "columns", focus: `content/columns/${column}/physical_name` }
        : undefined,
    );
  };

  function finishSearch() {
    searching.current = false;
  }
  return {
    screenGraph,
    group,
    isScreen,
    screenView,
    browserParams,
    detailId,
    setId,
    search,
    schema,
    state,
    implementation,
    page,
    view,
    dictionaryAll,
    pageSize,
    logical,
    tableId,
    apiId,
    hops,
    direction,
    neighborhood,
    setBrowser,
    detailHref,
    canEdit,
    setPage,
    setQ,
    setSetId,
    setNamespace,
    namespace,
    canCreate,
    order,
    setOrder,
    q,
    finishSearch,
    apiSort,
    databaseSort,
    showEmptyGroups,
    dictionaryQuery,
    dictionarySearch,
    dictionaryHref,
  } as const;
}

export function useScreenHistory(
  location: ReturnType<typeof useDesignLocation>,
  props: DesignBrowserProps,
) {
  const { screenGraph, group, isScreen, screenView, browserParams, detailId } =
    location;
  const { focusScreen, expanded, unclassified, projectId } = props;
  const [lastDiagram, setLastDiagram] = useState({
    group: "",
    screen: undefined as number | undefined,
    expanded: false,
  });
  const [lastList, setLastList] = useState({
    group: "",
    unclassified: false,
    visited: false,
  });
  if (
    screenGraph &&
    (lastDiagram.group !== group ||
      lastDiagram.screen !== focusScreen ||
      lastDiagram.expanded !== expanded)
  )
    setLastDiagram({ group, screen: focusScreen, expanded });
  if (
    isScreen &&
    screenView === "list" &&
    (!lastList.visited ||
      lastList.group !== group ||
      lastList.unclassified !== unclassified)
  )
    setLastList({ group, unclassified, visited: true });
  const diagramGroup = screenGraph ? group : lastDiagram.group;
  const screenId = screenGraph ? focusScreen : lastDiagram.screen;
  const diagramExpanded = screenGraph ? expanded : lastDiagram.expanded;
  const collapsed = isScreen && !diagramGroup && !screenId && !diagramExpanded;
  const listGroup = screenView === "list" ? group : lastList.group;
  const listUnclassified =
    screenView === "list" ? unclassified : lastList.unclassified;
  const [searchPreference, setScreenSearch] = useScreenViewPreference<string>(
    projectId,
    "list-search",
    "",
  );
  const [listPagePreference, setListPage] = useScreenViewPreference<number>(
    projectId,
    "list-page",
    1,
  );
  const screenSearchLocation = browserParams.toString();
  const [screenSearchEdit, setScreenSearchEdit] = useState<{
    location: string;
    value: string;
  }>();
  if (screenSearchEdit && screenSearchEdit.location !== screenSearchLocation)
    setScreenSearchEdit(undefined);
  const activeScreenSearch =
    screenSearchEdit?.location === screenSearchLocation
      ? screenSearchEdit.value
      : undefined;
  const screenSearchInput =
    activeScreenSearch ??
    browserParams.get("q")?.slice(0, 200) ??
    searchPreference;
  const listPage =
    activeScreenSearch === undefined
      ? readScreenListPage(browserParams.get("page"), listPagePreference)
      : 1;
  const screenSearch = useDeferredValue(screenSearchInput);
  useEffect(() => {
    if (
      !isScreen ||
      detailId ||
      screenView !== "list" ||
      activeScreenSearch === undefined
    )
      return;
    const timer = window.setTimeout(() => {
      const url = new URL(window.location.href);
      if (
        url.searchParams.toString() !== screenSearchLocation ||
        (url.searchParams.get("q") === activeScreenSearch &&
          url.searchParams.get("page") === "1")
      )
        return;
      url.searchParams.set("q", activeScreenSearch);
      url.searchParams.set("page", "1");
      window.history.replaceState(null, "", url);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [
    activeScreenSearch,
    detailId,
    isScreen,
    screenSearchLocation,
    screenView,
  ]);

  function changeScreenSearch(value: string) {
    setScreenSearchEdit({
      location: screenSearchLocation,
      value,
    });
    setListPage(1);
    setScreenSearch(value);
  }

  return {
    diagramGroup,
    screenId,
    collapsed,
    screenSearchInput,
    listPage,
    listGroup,
    listUnclassified,
    diagramExpanded,
    setListPage,
    lastList,
    screenSearch,
    changeScreenSearch,
  } as const;
}

function useDesignAccess(projectId: number, detail: DesignDetail | undefined) {
  const listRole = useCurrentProjectRole(projectId, !detail);
  const { currentProjectRole } = detail?.role ?? listRole;
  const canCreate = canCreateDocument(currentProjectRole);
  const canEdit = canUpdateDocument(currentProjectRole);

  return { canCreate, canEdit };
}
