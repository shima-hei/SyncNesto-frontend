"use client";

import { screenListOrder } from "@/features/specifications/lib/design-view";
import { guardCellComposition } from "@/lib/tables/cell-composition";
import { useGridColumnDrag } from "@/components/shared/grids/use-grid-column-drag";
import { GridColumnContextMenu } from "@/components/shared/grids/grid-column-context-menu";
import { OrderedGridColumnSettings } from "@/components/shared/grids/ordered-grid-column-settings";
import { GridColumnResizeHandle } from "@/components/shared/grids/grid-column-resize-handle";
import Link from "next/link";
import {
  DesignImplementationBadge,
  DesignImplementationMenu,
} from "./design-implementation-status";
import {
  implementationFilter,
  implementationFilterLabels,
} from "../../lib/implementation-status";
import { DesignStatusBadge } from "./design-status-badge";
import { GridContextMenuItem } from "@/components/shared/grids/grid-context-menu";
import { GridCellContextMenu } from "@/components/shared/grids/grid-cell-context-menu";
import { useSearchParams } from "next/navigation";
import {
  readScreenListSort,
  writeScreenListHistory,
} from "../../lib/screen-list-location";
import {
  useDesignListReturnKey,
  rememberDesignList,
  takeDesignListReturn,
} from "../../lib/design-list-return";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  GripVerticalIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  ArrowUpRightIcon,
  HistoryIcon,
  CheckIcon,
  EllipsisIcon,
  PlusIcon,
  XIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { DraftRestoreDialog } from "@/components/shared/dialogs/draft-restore-dialog";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { TaskAssignee } from "@/components/shared/display/task-assignee";
import { useFormDraft } from "@/hooks/use-form-draft";
import { createDraftScope } from "@/lib/draft/draft-key";
import { getConflictCurrent } from "@/lib/api/conflict";
import { ApiError } from "@/lib/api/error";
import {
  isUncertainScreenSave,
  screenSaveCheckMessage,
} from "../../lib/screen-list-bulk";
import { formatDateTime } from "@/lib/format/date";
import type {
  CollectionRead,
  DesignScreenListProjectsProjectIdDesignWorkspaceScreenListGetParams,
  ScreenListBatch,
  ScreenListEdit,
  ScreenListRow,
  SpecificationRead,
} from "@/lib/api/generated/model";
import { DesignListGrid } from "./design-list-grid";
import { DesignQuickAddRow } from "./design-quick-add-row";
import { GridSelectionToolbar } from "@/components/shared/grids/grid-toolbar";
import {
  GridDensityButton,
  useGridDensity,
} from "@/components/shared/grids/grid-density";
import { DesignWorkspaceHeader } from "./design-workspace-shell";
import { GridBulkBar } from "@/components/shared/grids/grid-bulk-bar";
import { GridFilterChip } from "@/components/shared/grids/grid-filter-panel";
import { cn } from "@/lib/utils";
import {
  getAdjacentGridCell,
  getGridRectangle,
  type GridAddress,
  type GridRange,
} from "@/lib/tables/grid-geometry";
import { useGridPointerRange } from "@/components/shared/grids/use-grid-pointer-range";
import {
  copyScreenList,
  mapScreenValues,
  parseScreenText,
  screenUpdateFields,
  type ScreenMapping,
} from "../../lib/screen-list-clipboard";
import {
  layoutScreenColumns,
  defaultScreenColumns,
  readScreenColumnSettings,
  screenColumns,
  screenColumnWidth,
  screenListSelectionWidth,
  type ScreenColumn as Column,
} from "../../lib/screen-list-columns";
import { useScreenViewPreference } from "../../lib/screen-view-preference";
import {
  specificationCode,
  screenListDetailHref,
  specificationHref,
  specificationKeys,
  statusLabels,
} from "../../lib/specification";
import {
  designKey,
  readScreenList,
  readScreenListMembers,
  saveScreenListEdits,
  screenKinds,
} from "../../lib/workspace";
import { DesignReviewRequestDialog } from "./design-review-requests";
import {
  moveScreenColumn,
  screenColumnOptions,
} from "./screen-column-settings";
import {
  emptyScreenListFilters,
  ScreenListFilters,
  type ScreenListFilterValues,
} from "./screen-list-filters";
import { ScreenListPending } from "./screen-list-pending";
import {
  ScreenListQuickOption,
  ScreenListQuickOptions,
  type QuickOptions,
  type QuickColumn,
} from "./screen-list-quick-options";
import {
  ScreenPasteForm,
  type ScreenPasteSource,
} from "./screen-list-paste-form";
import { ScreenListBulkPopover } from "./screen-list-bulk-popover";
import { ScreenDuplicateDialog } from "./screen-duplicate-dialog";
import { ClassifyScreensDialog } from "./classify-screens-dialog";
import {
  ScreenCellText,
  ScreenGroupOptions,
  ScreenOwnerOptions,
  ScreenReferencePopover,
} from "./screen-list-popovers";

type Filters =
  DesignScreenListProjectsProjectIdDesignWorkspaceScreenListGetParams;
type Sort = NonNullable<Filters["sort"]>;
type TextColumn = "title" | "route";
type ChoiceColumn = "assignee" | "groups" | "screen_kind";
type EditableColumn = TextColumn | ChoiceColumn;
type Edit = {
  id: number;
  version: number;
  column: TextColumn;
  value: string;
  original: string;
};
const isText = (column: Column): column is TextColumn =>
  column === "title" || column === "route";
const isChoice = (column: Column): column is ChoiceColumn =>
  column === "assignee" || column === "groups" || column === "screen_kind";
const sortable = new Set<Column>([
  "id",
  "title",
  "screen_kind",
  "route",
  "assignee",
  "status",
  "implementation_status",
  "updated_at",
]);
const emptyBatch: ScreenListBatch = { request_id: "", edits: [] };
const checkWidth = screenListSelectionWidth;
const quickOptionColumns: QuickColumn[] = ["screen_kind", "groups", "assignee"];

function mergeEdits(previous: ScreenListEdit[], incoming: ScreenListEdit[]) {
  const byId = new Map(
    previous.flatMap((edit, index) => (edit.id ? [[edit.id, index]] : [])),
  );
  const next = [...previous];
  for (const edit of incoming) {
    const index = edit.id ? byId.get(edit.id) : undefined;
    if (index === undefined) next.push(edit);
    else
      next[index] = { ...next[index], ...edit, version: next[index].version };
  }
  return next;
}

function isComposing(event: KeyboardEvent<HTMLElement>) {
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

function code(id: number) {
  return specificationCode({ id, kind: "screen" });
}

function encodeScreenListFilters(value: ScreenListFilterValues) {
  const { screenKind, status, implementation, assignee, group } = value;
  return new URLSearchParams({
    screenKind,
    status,
    implementation,
    assignee,
    group,
  }).toString();
}

function readScreenListFilters(
  raw: string,
  unclassified: boolean,
): ScreenListFilterValues {
  const values = new URLSearchParams(raw);
  const screenKind = values.get("screenKind") ?? "";
  const status = values.get("status") ?? "";
  const assignee = values.get("assignee") ?? "";
  return {
    screenKind: Object.hasOwn(screenKinds, screenKind) ? screenKind : "",
    status: Object.hasOwn(statusLabels, status) ? status : "",
    implementation: implementationFilter(values.get("implementation")) ?? "",
    assignee:
      /^\d+$/.test(assignee) && Number(assignee) <= 2147483647 ? assignee : "",
    group: values.get("group") ?? "",
    unclassified,
  };
}

export function ScreenListTable({
  projectId,
  canEdit,
  canCreate,
  groups,
  groupId,
  unclassified,
  search,
  searchValue,
  onSearch,
  page,
  onPage,
  onCreate,
  created,
  onCreated,
  guardCreateDeparture,
  diagramReturn,
  navigationGuardRef,
  active,
}: {
  projectId: number;
  canEdit: boolean;
  canCreate: boolean;
  groups: CollectionRead[];
  groupId: string;
  unclassified: boolean;
  search: string;
  searchValue: string;
  onSearch: (search: string) => void;
  page: number;
  onPage: (page: number) => void;
  onCreate: () => void;
  created?: { id: number; title: string };
  onCreated: (row: { id: number; title: string }) => void;
  guardCreateDeparture?: () => boolean;
  diagramReturn?: ReactNode;
  navigationGuardRef: MutableRefObject<(() => boolean) | null>;
  active: boolean;
}) {
  const cache = useQueryClient();
  const { user } = useAuth();
  const params = useSearchParams();
  const [standardDensity, setDensity] = useGridDensity(
    projectId,
    "design-screen-list",
  );
  const {
    setSort,
    setDirection,
    setGrouped,
    sort,
    direction,
    grouped,
    filterValue,
    screenKind,
    status,
    assignee,
    filterGroup,
    currentLocation,
    applyFilters,
    clearFilters,
  } = useScreenListFilters(
    projectId,
    params,
    unclassified,
    searchValue,
    page,
    onPage,
  );
  const [serialized, setSerialized] = useScreenViewPreference<string>(
    projectId,
    "list-columns",
    "",
  );
  const settings = useMemo(
    () => readScreenColumnSettings(serialized),
    [serialized],
  );
  const [selected, setSelected] = useState(new Set<number>());
  const [quickExpanded, setQuickExpanded] = useState(false);
  const quickTrigger = useRef<HTMLButtonElement>(null);
  const [quickName, setQuickName] = useState("");
  const [quickOptions, setQuickOptions] = useState<QuickOptions>({});
  const quickNameInput = useRef<HTMLInputElement>(null);
  const [batch, setBatch] = useState<ScreenListBatch>(emptyBatch);
  const [paste, setPaste] = useState<
    (ScreenPasteSource & { key: string }) | null
  >(null);
  const pasteGuard = useRef<(() => boolean) | null>(null);
  const pasteOrigin = useRef<HTMLElement | null>(null);
  const [duplicate, setDuplicate] = useState<ScreenListRow>();
  const duplicateOrigin = useRef<HTMLElement | null>(null);
  const [copyFallback, setCopyFallback] = useState<string>();
  const searchInput = useRef<HTMLInputElement>(null);
  type Address = GridAddress<number, Column>;
  const [range, setRange] = useState<GridRange<number, Column>>();
  const rowAnchor = useRef<number>(undefined);
  const [notice, setNotice] = useState("");
  const [reviewSelection, setReviewSelection] = useState(false);
  const selectionMenu = useRef<HTMLButtonElement>(null);
  const [classification, setClassification] = useState<ScreenListRow[]>();
  const [bulkSaving, setBulkSaving] = useState(false);
  const [edit, setEdit] = useState<Edit>();
  const [choice, setChoice] = useState<{
    id: number;
    column: ChoiceColumn;
    version: number;
  }>();
  const [focusedCell, setFocusedCell] = useState("");
  const [cellError, setCellError] = useState<{
    request?: ScreenListBatch;
    error?: Error;
    message?: string;
    destination?: string;
  }>();
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const previousQuick = useRef<ScreenListBatch>(undefined);
  const [quickError, setQuickError] = useState<Error>();
  const quickUncertain = isUncertainScreenSave(quickError);
  const viewport = useRef<HTMLDivElement>(null);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [scroll, storeScroll] = useScreenViewPreference<string>(
    projectId,
    "list-scroll",
    "",
  );
  const scrollPosition = useRef(scroll);
  const returnStateKey = useDesignListReturnKey(projectId, "screen");
  const leavingList = useRef(false);
  const [resize, setResize] = useState<{ column: Column; width: number }>();
  const drafts = useFormDraft({
    userId: canEdit ? user?.id : undefined,
    scope: createDraftScope(
      "design-workspace",
      "screen-list",
      "update",
      projectId,
    ),
    values: batch,
    initialValues: emptyBatch,
    onRestore: setBatch,
  });

  const filters: Filters = {
    q: search.trim(),
    group_id: groupId || undefined,
    filter_group_id: groups.some((item) => item.id === filterGroup)
      ? filterGroup
      : undefined,
    unclassified: unclassified || undefined,
    page,
    page_size: 50,
    sort,
    direction,
    status: (status || undefined) as Filters["status"],
    implementation: implementationFilter(filterValue.implementation),
    screen_kind: (screenKind || undefined) as Filters["screen_kind"],
    assignee_id: assignee ? Number(assignee) : undefined,
  };
  const { listing, members, refresh } = useScreenListData(
    projectId,
    filters,
    active,
    canEdit,
    cache,
  );
  const save = useMutation({
    mutationFn: () => saveScreenListEdits(projectId, batch),
    onSuccess: async (result) => {
      await refresh();
      drafts.clearDraft();
      setBatch(emptyBatch);
      setNotice(`${result.length}行を保存しました。`);
    },
  });
  const stage = (edits: ScreenListEdit[]) => {
    const next = mergeEdits(batch.edits, edits);
    if (next.length > 100) return false;
    save.reset();
    setNotice("");
    setBatch({ request_id: crypto.randomUUID(), edits: next });
    return true;
  };
  const dirtyText = Boolean(edit && edit.original !== edit.value);
  const allowDeparture = useCallback(() => {
    if (busy.current || save.isPending || bulkSaving) return false;
    if (pasteGuard.current?.() === false) return false;
    if (
      (dirtyText || cellError || choice) &&
      !window.confirm("一覧の未保存のセル編集を取り消しますか？")
    )
      return false;
    setPaste(null);
    setEdit(undefined);
    setChoice(undefined);
    setCellError(undefined);
    return true;
  }, [bulkSaving, cellError, choice, dirtyText, save.isPending]);
  useEffect(() => {
    if (!active) return;
    navigationGuardRef.current = allowDeparture;
    return () => {
      if (navigationGuardRef.current === allowDeparture)
        navigationGuardRef.current = null;
    };
  }, [active, allowDeparture, navigationGuardRef]);
  useEffect(() => {
    if (!dirtyText && !cellError && !quickName && !busy.current) return;
    const guard = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirtyText, cellError, quickName, pending]);
  const guardLink = (
    event: { preventDefault: () => void },
    restoreTarget?: string,
  ) => {
    if (!allowDeparture() || guardCreateDeparture?.() === false)
      event.preventDefault();
    else if (restoreTarget && returnStateKey && viewport.current) {
      leavingList.current = true;
      rememberDesignList(returnStateKey, {
        scope: selectionKey,
        left: viewport.current.scrollLeft,
        top: viewport.current.scrollTop,
        selected: checked.map((row) => row.id),
        anchor: restoreTarget,
      });
    }
  };
  const changeFilter = (action: () => void) => {
    if (!allowDeparture()) return;
    clearSelection(true);
    action();
  };

  const rows = listing.data?.items ?? [];
  const memberOptions = members.data ?? [];
  const memberStatus = members.isError
    ? members.error instanceof ApiError && members.error.status === 403
      ? "担当者候補を閲覧する権限がありません。"
      : "担当者を取得できませんでした。"
    : members.isPending
      ? "担当者を読み込み中…"
      : undefined;
  const checked = rows.filter((row) => selected.has(row.id));
  const selectionKey = JSON.stringify({ ...filters, grouped });
  const [previousSelectionKey, setPreviousSelectionKey] =
    useState(selectionKey);
  if (previousSelectionKey !== selectionKey) {
    setPreviousSelectionKey(selectionKey);
    if (selected.size) {
      setNotice(`${selected.size}件の行選択を解除しました。`);
      setSelected(new Set());
    }
    setRange(undefined);
    setPaste(null);
  }
  useEffect(() => {
    if (
      active &&
      listing.data &&
      page > 1 &&
      !listing.data.items.length &&
      listing.data.total <= (page - 1) * 50
    ) {
      const next = Math.max(1, Math.ceil(listing.data.total / 50));
      const url = new URL(window.location.href);
      url.searchParams.set("page", String(next));
      window.history.replaceState(null, "", url);
      onPage(next);
    }
  }, [active, listing.data, onPage, page]);
  useLayoutEffect(() => {
    const element = viewport.current;
    if (!element || !active) return;
    const [left, top] = scrollPosition.current.split(",").map(Number);
    if (Number.isFinite(left)) element.scrollLeft = left;
    if (Number.isFinite(top)) element.scrollTop = top;
    const measure = () => setViewportWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [active, listing.isPending, listing.isError]);
  useEffect(() => {
    const element = viewport.current;
    if (
      !active ||
      !listing.data ||
      listing.isFetching ||
      listing.isError ||
      !returnStateKey ||
      leavingList.current ||
      !element
    )
      return;
    const list = listing.data.items;
    const frame = requestAnimationFrame(() => {
      if (leavingList.current) return;
      const previous = takeDesignListReturn(returnStateKey, selectionKey);
      if (!previous) return;
      const ids = new Set(previous.selected);
      setSelected(
        new Set(list.filter((row) => ids.has(row.id)).map((row) => row.id)),
      );
      scrollPosition.current = `${previous.left},${previous.top}`;
      element.scrollTo(previous.left, previous.top);
      const target = previous.anchor
        ? document.getElementById(previous.anchor)
        : null;
      if (target && element.contains(target))
        target.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [
    active,
    listing.data,
    listing.isError,
    listing.isFetching,
    returnStateKey,
    selectionKey,
  ]);

  const visibleSettings = settings.order.filter(
    (id) => !settings.hidden.includes(id),
  );
  const { widths, width: totalWidth } = layoutScreenColumns(
    visibleSettings,
    resize
      ? { ...settings.widths, [resize.column]: resize.width }
      : settings.widths,
    viewportWidth,
  );
  const widthOf = (id: Column) => widths.get(id) ?? screenColumns[id].width;
  const pinned = new Map<Column, number>();
  let nextOffset = checkWidth;
  for (const id of visibleSettings) {
    if (
      settings.fixed.includes(id) &&
      (!viewportWidth || nextOffset + widthOf(id) <= viewportWidth - 128)
    ) {
      pinned.set(id, nextOffset);
      nextOffset += widthOf(id);
    }
  }
  const visible = [
    ...pinned.keys(),
    ...visibleSettings.filter((id) => !pinned.has(id)),
  ];
  const editable = visible.filter(
    (id): id is EditableColumn => canEdit && (isText(id) || isChoice(id)),
  );
  const sticky = (id: Column, header = false) =>
    cn(
      pinned.has(id) && "sticky",
      pinned.has(id) && (header ? "z-20 bg-muted" : "z-[1] bg-background"),
    );
  const offset = (id: Column): CSSProperties => ({
    insetInlineStart: pinned.get(id),
  });

  const changeSettings = (next: typeof settings) => {
    setRange(undefined);
    // Preview rows and columns refer to the original paste, even after resizing.
    setSerialized(JSON.stringify(next));
  };
  const orderDrag = useGridColumnDrag<Column>((id, target) => {
    if (
      id === "id" ||
      target === "id" ||
      settings.fixed.includes(id) ||
      settings.fixed.includes(target)
    )
      return;
    const order = [...settings.order];
    const from = order.indexOf(id);
    const to = order.indexOf(target);
    if (from < 0 || to < 0 || from === to) return;
    order.splice(from, 1);
    order.splice(to, 0, id);
    changeSettings({ ...settings, order });
  });
  const updateWidth = (id: Column, width: number) =>
    changeSettings({
      ...settings,
      widths: { ...settings.widths, [id]: screenColumnWidth(width) },
    });
  const draftById = new Map(
    batch.edits.flatMap((item) => (item.id ? [[item.id, item]] : [])),
  );
  const cellId = (id: number, column: Column) =>
    `screen-list-${projectId}-${id}-${column}`;
  const focusCell = (id?: string) => {
    if (!id) return;
    requestAnimationFrame(() => document.getElementById(id)?.focus());
  };
  const finish = async (request: ScreenListBatch, destination?: string) => {
    if (busy.current || save.isPending) return;
    busy.current = true;
    setPending(true);
    setCellError(undefined);
    try {
      await saveScreenListEdits(projectId, request);
      await refresh();
      setEdit(undefined);
      setChoice(undefined);
      setNotice("変更を保存しました。");
      focusCell(destination);
    } catch (error) {
      setCellError({
        request,
        error:
          error instanceof Error ? error : new Error("保存できませんでした。"),
        destination,
      });
      focusCell(
        destination && edit ? cellId(edit.id, edit.column) : destination,
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  };
  const submitEdit = (destination?: string) => {
    if (!edit || busy.current) return;
    const value = edit.value.trim();
    if (edit.column === "title" && !value) {
      setCellError({ message: "画面名を入力してください。" });
      return;
    }
    if (value === edit.original) {
      setEdit(undefined);
      setCellError(undefined);
      focusCell(destination);
      return;
    }
    const row = rows.find((item) => item.id === edit.id);
    if (!row) return;
    const update = { id: edit.id, version: edit.version, [edit.column]: value };
    if (draftById.has(row.id)) {
      if (stage([update])) {
        setEdit(undefined);
        setCellError(undefined);
        focusCell(destination);
      }
      return;
    }
    void finish(
      cellError?.request ?? {
        request_id: crypto.randomUUID(),
        edits: [update],
      },
      destination,
    );
  };
  const updateChoice = (row: ScreenListRow, fields: ScreenListEdit) => {
    const version = choice?.id === row.id ? choice.version : row.version;
    const update = { id: row.id, version, ...fields };
    setChoice(undefined);
    if (draftById.has(row.id)) stage([update]);
    else
      void finish(
        { request_id: crypto.randomUUID(), edits: [update] },
        choice ? cellId(row.id, choice.column) : undefined,
      );
  };
  const activeQuickOptions = {
    ...quickOptions,
    group_ids: quickOptions.group_ids ?? (groupId ? [groupId] : []),
  };
  const updateQuickOptions = (values: QuickOptions) => {
    setQuickOptions((previous) => ({ ...previous, ...values }));
    previousQuick.current = undefined;
    setQuickError(undefined);
  };
  const addQuick = async () => {
    const title = quickName.trim();
    if (!title || busy.current || !canCreate) return;
    const edit = { title, ...activeQuickOptions };
    const previous = previousQuick.current;
    const request =
      previous &&
      (quickUncertain ||
        JSON.stringify(previous.edits[0]) === JSON.stringify(edit))
        ? previous
        : { request_id: crypto.randomUUID(), edits: [edit] };
    previousQuick.current = request;
    busy.current = true;
    setPending(true);
    setQuickError(undefined);
    try {
      const [result] = await saveScreenListEdits(projectId, request);
      await refresh();
      onCreated(result);
      setQuickName("");
      setQuickOptions({});
      previousQuick.current = undefined;
      requestAnimationFrame(() =>
        quickNameInput.current?.focus({ preventScroll: true }),
      );
    } catch (error) {
      setQuickError(
        error instanceof Error
          ? error
          : new Error("画面を追加できませんでした。"),
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  };
  const copyText = async (value: string, message = "コピーしました。") => {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(message);
    } catch {
      setCopyFallback(value);
      setNotice("クリップボードにコピーできませんでした。");
    }
  };
  const closePaste = () => {
    setPaste(null);
    requestAnimationFrame(() =>
      pasteOrigin.current?.focus({ preventScroll: true }),
    );
  };
  const openPaste = (source: ScreenPasteSource) => {
    pasteOrigin.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setPaste({ ...source, key: crypto.randomUUID() });
  };
  const clearSelection = (notify = false) => {
    if (notify && selected.size)
      setNotice(`${selected.size}件の行選択を解除しました。`);
    else if (notify && range) setNotice("セル範囲の選択を解除しました。");
    setSelected(new Set());
    rowAnchor.current = undefined;
    setRange(undefined);
    if (paste?.mode !== "create") setPaste(null);
  };
  const openQuick = () => {
    setQuickExpanded(true);
    requestAnimationFrame(() =>
      quickNameInput.current?.focus({ preventScroll: true }),
    );
  };
  const closeQuick = () => {
    if (
      busy.current ||
      ((quickName.trim() || Object.keys(quickOptions).length) &&
        !window.confirm("クイック登録の入力を破棄しますか？"))
    )
      return;
    setQuickName("");
    setQuickOptions({});
    setQuickExpanded(false);
    setQuickError(undefined);
    previousQuick.current = undefined;
    requestAnimationFrame(() =>
      quickTrigger.current?.focus({ preventScroll: true }),
    );
  };
  const buckets = new Map<string, ScreenListRow[]>();
  for (const row of rows) {
    const bucket = grouped
      ? (row.groups.find((group) => group.id === groupId)?.name ??
        row.groups[0]?.name ??
        "未分類")
      : "";
    const entries = buckets.get(bucket) ?? [];
    entries.push(row);
    buckets.set(bucket, entries);
  }
  const ordered = [...buckets.values()].flat();
  const rowOrder = ordered.map((row) => row.id);
  const tab = ordered.some((row) =>
    visible.some((column) => cellId(row.id, column) === focusedCell),
  )
    ? focusedCell
    : ordered[0] && visible[0]
      ? cellId(ordered[0].id, visible[0])
      : "";
  const addressOf = (target: Element | null): Address | undefined => {
    const cell = target?.closest<HTMLElement>("td[data-screen-column]");
    const row = cell?.closest<HTMLElement>("tr[data-screen-row]");
    if (!cell || !row || !viewport.current?.contains(cell)) return;
    return {
      id: Number(row.dataset.screenRow),
      column: cell.dataset.screenColumn as Column,
    };
  };
  const setExtent = (anchor: Address, end: Address) => {
    if (dirtyText || bulkSaving || busy.current) return;
    setRange({ anchor, end });
  };
  const rectangle = getGridRectangle(rowOrder, visible, range);
  const cellCount = rectangle
    ? (rectangle.bottom - rectangle.top + 1) *
      (rectangle.right - rectangle.left + 1)
    : 0;
  function clipboardText(address: Address, useRange: boolean) {
    return useRange && rectangle
      ? copyScreenList(
          ordered.slice(rectangle.top, rectangle.bottom + 1),
          visible.slice(rectangle.left, rectangle.right + 1),
          false,
        )
      : copyScreenList(
          ordered.filter((row) => row.id === address.id),
          [address.column],
          false,
        );
  }
  const copyRows = () =>
    copyScreenList(
      ordered.filter((row) => selected.has(row.id)),
      visible,
      true,
    );
  const addressIds = (address: Address) => cellId(address.id, address.column);
  const { interceptDragClick, ...gridPointer } = useGridPointerRange({
    disabled: bulkSaving || dirtyText || pending,
    getAddress: addressOf,
    onRange: setExtent,
    focusCell: (address) =>
      document
        .getElementById(addressIds(address))
        ?.focus({ preventScroll: true }),
  });
  const pasteCells = (text: string, address: Address) => {
    if (!canEdit || !allowDeparture() || guardCreateDeparture?.() === false)
      return;
    const top = rectangle?.top ?? rowOrder.indexOf(address.id);
    const left = rectangle?.left ?? visible.indexOf(address.column);
    if (top < 0 || left < 0) return;
    if (!rectangle || cellCount === 1) {
      try {
        const input = parseScreenText(text, "\t", false);
        const row = ordered[top];
        const column = visible[left];
        if (
          input.length === 1 &&
          input[0].values.length === 1 &&
          input[0].values[0].trim() &&
          screenUpdateFields.has(column) &&
          column !== "groups"
        ) {
          const mapped = mapScreenValues(
            input[0],
            [column as ScreenMapping],
            { groups, members: memberOptions, blanks: "keep", membership: "" },
            row,
          );
          if (!mapped.errors.length) {
            if (mapped.changes.length) {
              if (isText(column))
                setEdit({
                  id: row.id,
                  version: row.version,
                  column,
                  value: input[0].values[0],
                  original: row[column],
                });
              void finish(
                { request_id: crypto.randomUUID(), edits: [mapped.data] },
                addressIds(address),
              );
            }
            return;
          }
        }
      } catch {
        // The preview presents the line-level parse error.
      }
    }
    openPaste({
      mode: "range",
      text,
      rows: ordered.slice(top),
      columns: visible.slice(left),
      size:
        rectangle && cellCount > 1
          ? [
              rectangle.bottom - rectangle.top + 1,
              rectangle.right - rectangle.left + 1,
            ]
          : undefined,
    });
  };
  const getOwner = (row: ScreenListRow) => {
    const draft = draftById.get(row.id);
    const owner =
      draft && "assignee_id" in draft ? draft.assignee_id : row.assignee?.id;
    return {
      id: owner,
      info:
        row.assignee?.id === owner
          ? row.assignee
          : memberOptions.find((item) => item.id === owner),
    };
  };
  const getGroups = (row: ScreenListRow) =>
    draftById.get(row.id)?.group_ids ?? row.groups.map((item) => item.id);
  const cellString = (row: ScreenListRow, column: TextColumn) =>
    draftById.get(row.id)?.[column] ?? row[column];
  const start = (row: ScreenListRow, column: EditableColumn) => {
    if (busy.current || save.isPending || cellError?.request) return;
    if (
      edit &&
      (edit.id !== row.id || edit.column !== column) &&
      edit.value !== edit.original
    ) {
      focusCell(cellId(edit.id, edit.column));
      setCellError({
        message: "入力中のセルを保存するか、Escで取り消してください。",
      });
      return;
    }
    setCellError(undefined);
    setRange(undefined);
    if (isText(column)) {
      const original = cellString(row, column);
      setEdit({
        id: row.id,
        column,
        version: row.version,
        value: original,
        original,
      });
    } else {
      setEdit(undefined);
      setChoice({ id: row.id, column, version: row.version });
    }
  };
  const keyDown = (
    event: KeyboardEvent<HTMLTableCellElement>,
    row: ScreenListRow,
    column: Column,
  ) => {
    if (event.defaultPrevented || guardCellComposition(event)) return;
    if (choice?.id === row.id && choice.column === column) return;
    const editing = edit?.id === row.id && edit.column === column;
    const target = event.target;
    if (
      target !== event.currentTarget &&
      !(editing && target instanceof HTMLInputElement)
    )
      return;
    const rowIndex = ordered.indexOf(row);
    const columnIndex = editable.indexOf(column as EditableColumn);
    const currentId = cellId(row.id, column);
    if (event.key === "Escape" && editing && !busy.current) {
      event.preventDefault();
      setEdit(undefined);
      setCellError(undefined);
      focusCell(currentId);
    } else if (event.key === "Enter" || (event.key === "F2" && !editing)) {
      event.preventDefault();
      if (editing) submitEdit(currentId);
      else if (column === "title" && event.key === "Enter")
        event.currentTarget.querySelector<HTMLAnchorElement>("a")?.click();
      else if (editable.includes(column as EditableColumn))
        start(row, column as EditableColumn);
      else if (event.key === "Enter")
        event.currentTarget.querySelector<HTMLElement>("a,button")?.click();
    } else if (event.key === "Tab" && editing) {
      const linear =
        rowIndex * editable.length + columnIndex + (event.shiftKey ? -1 : 1);
      const nextRow = ordered[Math.floor(linear / editable.length)];
      if (nextRow) {
        event.preventDefault();
        submitEdit(cellId(nextRow.id, editable[linear % editable.length]));
      } else submitEdit();
    } else if (!editing) {
      if (event.key === "Escape" && range) {
        event.preventDefault();
        event.stopPropagation();
        setRange(undefined);
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const end = getAdjacentGridCell(
        rowOrder,
        visible,
        { id: row.id, column },
        event.key,
      );
      if (end) {
        event.preventDefault();
        if (event.shiftKey)
          setExtent(range?.anchor ?? { id: row.id, column }, end);
        else setRange(undefined);
        document.getElementById(addressIds(end))?.focus();
      }
    }
  };

  const fromListHref = (id: number, tab?: string) =>
    screenListDetailHref(projectId, id, groupId, unclassified, tab, {
      get: (key) => currentLocation[key] ?? params.get(key),
    });
  const renderCell = (row: ScreenListRow, column: Column): ReactNode => {
    const detail = fromListHref(row.id);
    const label = `${screenColumns[column].label} ${code(row.id)}`;
    const draft = draftById.get(row.id);
    if (column === "id")
      return (
        <div className="flex min-w-0 items-center justify-between gap-0.5">
          <Link
            href={detail}
            onNavigate={(event) =>
              guardLink(event, `${cellId(row.id, "id")}-detail`)
            }
            id={`${cellId(row.id, "id")}-detail`}
            title={`${code(row.id)}の詳細を開く`}
            aria-label={`${code(row.id)}の詳細を開く`}
            prefetch={false}
            className="inline-flex min-w-0 items-center gap-0.5 whitespace-nowrap font-mono text-xs text-(--status-info-fg) hover:underline focus-visible:underline"
          >
            {code(row.id)}{" "}
            <ArrowUpRightIcon
              size={12}
              className="shrink-0"
              aria-hidden="true"
            />
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={bulkSaving}
                className="size-5 shrink-0 opacity-0 group-hover/cell:opacity-100 group-focus-within/cell:opacity-100"
                id={`${cellId(row.id, "id")}-menu`}
                aria-label={`${code(row.id)}の操作`}
              >
                <EllipsisIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem
                onSelect={() =>
                  void copyText(code(row.id), "画面IDをコピーしました。")
                }
              >
                画面IDをコピー
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() =>
                  void copyText(
                    new URL(detail, window.location.origin).href,
                    "画面リンクをコピーしました。",
                  )
                }
              >
                画面リンクをコピー
              </DropdownMenuItem>
              {canCreate && (
                <DropdownMenuItem
                  onSelect={() => {
                    if (!allowDeparture()) return;
                    duplicateOrigin.current = document.getElementById(
                      `${cellId(row.id, "id")}-menu`,
                    );
                    setDuplicate(row);
                  }}
                >
                  画面を複製…
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      );
    if (isText(column)) {
      const value = cellString(row, column);
      const activeEdit =
        edit?.id === row.id && edit.column === column ? edit : undefined;
      if (activeEdit)
        return (
          <Input
            aria-label={label}
            aria-invalid={Boolean(cellError)}
            autoFocus
            className="h-8 w-full min-w-0 px-1"
            value={activeEdit.value}
            maxLength={column === "title" ? 200 : 1000}
            readOnly={
              pending || Boolean(cellError?.request && !cellError.error)
            }
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => {
              setCellError(undefined);
              setEdit({ ...activeEdit, value: event.target.value });
            }}
          />
        );
      if (column === "title")
        return (
          <Link
            id={`${cellId(row.id, "title")}-detail`}
            href={detail}
            prefetch={false}
            onNavigate={(event) =>
              guardLink(event, `${cellId(row.id, "title")}-detail`)
            }
            className="block w-fit max-w-full truncate rounded-sm font-medium underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            title={value}
          >
            {value || "名称未設定"}
          </Link>
        );
      return (
        <div className="flex min-w-0 items-center gap-1">
          <span
            className={cn(
              "min-w-0 flex-1 truncate",
              column === "route" && "font-mono text-xs",
            )}
            title={value}
          >
            {value || "—"}
          </span>
          {column === "route" && value && (
            <ScreenCellText
              value={value}
              onCopy={(value) => void copyText(value)}
            >
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-6 shrink-0 opacity-0 group-hover/cell:opacity-100 group-focus-within/cell:opacity-100"
                aria-label={`${label}の全文`}
                onClick={(event) => event.stopPropagation()}
              >
                <EllipsisIcon />
              </Button>
            </ScreenCellText>
          )}
        </div>
      );
    }
    if (isChoice(column)) {
      const owner = getOwner(row);
      const assigned = getGroups(row);
      const selectedKind = draft?.screen_kind ?? row.screen_kind;
      const assignedGroups = groups.filter((item) =>
        assigned.includes(item.id),
      );
      const primaryGroup =
        assignedGroups.find((item) => item.id === groupId) ?? assignedGroups[0];
      const groupNames = primaryGroup
        ? [
            primaryGroup.name,
            ...assignedGroups
              .filter((item) => item.id !== primaryGroup.id)
              .map((item) => item.name),
          ]
        : [];
      const text =
        column === "groups"
          ? groupNames.join("、") || "未分類"
          : screenKinds[selectedKind];
      const display =
        column === "assignee" ? (
          <TaskAssignee user={owner.info} userId={owner.id} />
        ) : column === "groups" && groupNames.length > 1 ? (
          <span className="flex min-w-0 items-center gap-1.5" title={text}>
            <span className="truncate">{groupNames[0]}</span>
            <span className="shrink-0 text-xs text-muted-foreground">
              +{groupNames.length - 1}
            </span>
          </span>
        ) : (
          <span className="block truncate" title={text}>
            {text}
          </span>
        );
      if (!canEdit && column === "groups" && groupNames.length > 1)
        return (
          <ScreenCellText
            value={groupNames.join("\n")}
            onCopy={(value) => void copyText(value)}
          >
            <button
              type="button"
              className="block w-full min-w-0 text-start"
              aria-label={text}
            >
              {display}
            </button>
          </ScreenCellText>
        );
      if (!canEdit) return display;
      return (
        <Popover
          open={choice?.id === row.id && choice.column === column}
          onOpenChange={(open) => {
            if (open) start(row, column);
            else setChoice(undefined);
          }}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              tabIndex={-1}
              aria-label={label}
              className="flex h-8 w-full min-w-0 items-center overflow-hidden text-left"
              onClick={(event) => event.stopPropagation()}
            >
              {display}
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="w-[min(19rem,85vw)] p-0"
            aria-label={`${label}を編集`}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              focusCell(cellId(row.id, column));
            }}
          >
            {column === "assignee" ? (
              <ScreenOwnerOptions
                options={memberOptions}
                selected={owner.id ?? null}
                status={memberStatus}
                onSelect={(id) => {
                  if (id === (owner.id ?? null)) setChoice(undefined);
                  else updateChoice(row, { assignee_id: id });
                }}
              />
            ) : column === "groups" ? (
              <ScreenGroupOptions
                groups={groups}
                initial={assigned}
                onSave={(ids) => {
                  if (
                    ids.length === assigned.length &&
                    ids.every((id) => assigned.includes(id))
                  )
                    setChoice(undefined);
                  else updateChoice(row, { group_ids: ids });
                }}
              />
            ) : (
              <div className="max-h-64 overflow-auto p-1">
                {Object.entries(screenKinds).map(([key, text]) => (
                  <Button
                    key={key}
                    size="sm"
                    variant="ghost"
                    className="w-full justify-start"
                    onClick={() => {
                      if (key === selectedKind) setChoice(undefined);
                      else
                        updateChoice(row, {
                          screen_kind: key as ScreenListRow["screen_kind"],
                        });
                    }}
                  >
                    {text}
                    {key === selectedKind && <CheckIcon className="ml-auto" />}
                  </Button>
                ))}
              </div>
            )}
          </PopoverContent>
        </Popover>
      );
    }
    if (column === "related_apis" || column === "related_requirements") {
      if (
        column === "related_requirements" &&
        row.related_requirements_available === false
      )
        return (
          <span
            aria-label="関連要件の閲覧権限なし"
            title="関連要件の閲覧権限なし"
            className="text-xs text-muted-foreground"
          >
            閲覧不可
          </span>
        );
      return (
        <ScreenReferencePopover
          label={screenColumns[column].label}
          items={row[column]}
          triggerId={`${cellId(row.id, column)}-reference`}
          screen={
            column === "related_apis"
              ? { projectId, screenId: row.id }
              : undefined
          }
          guard={(event) =>
            guardLink(event, `${cellId(row.id, column)}-reference`)
          }
          href={(item) =>
            column === "related_apis"
              ? specificationHref(projectId, item.id)
              : `/projects/joined/${projectId}/requirements/${item.container_id}/items/${item.id}`
          }
        />
      );
    }
    if (column === "field_count") return row.field_count ?? 0;
    if (column === "pending_count")
      return (
        <ScreenListPending
          projectId={projectId}
          row={row}
          href={detail}
          navigate={(event) =>
            guardLink(event, `${cellId(row.id, "id")}-detail`)
          }
        />
      );
    if (column === "status")
      return (
        <div
          className="flex min-w-0 items-center gap-1"
          title={statusLabels[row.status]}
        >
          <DesignStatusBadge status={row.status} />
          <Button
            asChild
            variant="ghost"
            size="icon-sm"
            className="size-5 shrink-0"
          >
            <Link
              href={fromListHref(row.id, "history")}
              prefetch={false}
              id={`${cellId(row.id, "status")}-history`}
              onNavigate={(event) =>
                guardLink(event, `${cellId(row.id, "status")}-history`)
              }
              aria-label={`${code(row.id)}の版履歴`}
              title="版履歴"
            >
              <HistoryIcon />
            </Link>
          </Button>
        </div>
      );
    if (column === "implementation_status")
      return <DesignImplementationBadge status={row.implementation_status} />;
    return (
      <time
        dateTime={row.updated_at}
        className="block truncate text-xs text-muted-foreground"
      >
        {formatDateTime(row.updated_at)}
      </time>
    );
  };

  const filterLabels = [
    screenKind && {
      label: screenKinds[screenKind as ScreenListRow["screen_kind"]],
      clear: () => applyFilters({ ...filterValue, screenKind: "" }),
    },
    status && {
      label: statusLabels[status as ScreenListRow["status"]],
      clear: () => applyFilters({ ...filterValue, status: "" }),
    },
    filters.implementation && {
      label: implementationFilterLabels[filters.implementation],
      clear: () => applyFilters({ ...filterValue, implementation: "" }),
    },
    assignee && {
      label:
        assignee === "0"
          ? "未割り当て"
          : (memberOptions.find((item) => item.id === Number(assignee))?.name ??
            rows.find((row) => row.assignee?.id === Number(assignee))?.assignee
              ?.name ??
            "担当者指定"),
      clear: () => applyFilters({ ...filterValue, assignee: "" }),
    },
    filters.filter_group_id && {
      label:
        groups.find((item) => item.id === filterGroup)?.name ?? "機能グループ",
      clear: () => applyFilters({ ...filterValue, group: "" }),
    },
    unclassified && {
      label: "未分類のみ",
      clear: () => applyFilters({ ...filterValue, unclassified: false }),
    },
  ].filter((item): item is { label: string; clear: () => void } =>
    Boolean(item),
  );
  const groupName = groups.find((item) => item.id === groupId)?.name;
  const current = getConflictCurrent<SpecificationRead>(cellError?.error);
  const latestValue =
    current && edit?.id === current.id && current.content.type === "screen"
      ? edit.column === "title"
        ? current.title
        : (current.content.route ?? "")
      : undefined;
  const bulkResult = async (count: number, failed: number[]) => {
    setSelected(new Set(failed));
    setNotice(
      `成功 ${count}件${failed.length ? ` / 失敗 ${failed.length}件` : ""}`,
    );
    await refresh();
  };
  const closeDuplicate = () => {
    setDuplicate(undefined);
    requestAnimationFrame(() =>
      duplicateOrigin.current?.focus({ preventScroll: true }),
    );
  };
  const pasteComponent = paste ? (
    <ScreenPasteForm
      key={paste.key}
      guardRef={pasteGuard}
      projectId={projectId}
      source={paste}
      groups={groups}
      members={memberOptions}
      group={groupId}
      close={closePaste}
      href={fromListHref}
      onBusy={setBulkSaving}
      saved={(results, create) => {
        setNotice(
          `${results.length}画面を${create ? "下書きに登録" : "更新"}しました。`,
        );
        void refresh();
      }}
    />
  ) : null;
  const quickProps = {
    options: activeQuickOptions,
    groups,
    members: memberOptions,
    memberStatus,
    canAssign: canEdit,
    disabled: pending || quickUncertain,
    onChange: updateQuickOptions,
  };
  const hiddenQuickColumns = quickOptionColumns.filter(
    (column) => !visible.includes(column) && (column !== "assignee" || canEdit),
  );
  const quickActionColumn = visible.includes("status")
    ? "status"
    : visible.findLast(
        (column) =>
          column !== "title" &&
          !quickOptionColumns.includes(column as QuickColumn),
      );
  const columnSettings = {
    ...screenColumnOptions(settings, [...pinned.keys()], widths),
    onWidth: updateWidth,
    onVisibility(id: Column, visible: boolean) {
      changeFilter(() =>
        changeSettings({
          ...settings,
          hidden: visible
            ? settings.hidden.filter((column) => column !== id)
            : [...settings.hidden, id],
        }),
      );
    },
    onFixed(id: Column, fixed: boolean) {
      changeSettings({
        ...settings,
        fixed: fixed
          ? [...settings.fixed, id]
          : settings.fixed.filter((column) => column !== id),
      });
    },
    onMove(id: Column, direction: -1 | 1) {
      changeSettings(moveScreenColumn(settings, id, direction));
    },
    reset: () => changeFilter(() => changeSettings(defaultScreenColumns)),
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <section
        className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-3 pt-0"
        aria-label="画面一覧の編集"
      >
        <DesignWorkspaceHeader
          className="-mx-3"
          title="画面一覧"
          summary={listing.data ? `${listing.data.total}画面` : undefined}
          actions={
            <>
              {diagramReturn}
              {canCreate && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (allowDeparture()) openPaste({ mode: "create" });
                  }}
                >
                  一括登録
                </Button>
              )}
              {canCreate && (
                <Button
                  size="sm"
                  onClick={() => {
                    if (allowDeparture()) onCreate();
                  }}
                >
                  <PlusIcon /> 画面追加
                </Button>
              )}
            </>
          }
        />
        <DraftRestoreDialog
          open={active && !!drafts.pendingDraft}
          onRestore={drafts.restoreDraft}
          onDiscard={drafts.discardDraft}
        />
        <GridSelectionToolbar
          selected={checked.length > 0}
          search={
            <>
              <Input
                ref={searchInput}
                aria-label="画面一覧を検索"
                placeholder="画面ID・名前・URLで検索"
                value={searchValue}
                disabled={pending || save.isPending || bulkSaving}
                maxLength={200}
                className="h-8 min-w-32 flex-1"
                onChange={(event) =>
                  changeFilter(() => onSearch(event.target.value))
                }
              />
              <ScreenListFilters
                value={filterValue}
                count={filterLabels.length}
                groups={groups}
                owners={
                  canEdit
                    ? memberOptions
                    : [
                        ...new Map(
                          rows.flatMap((row) =>
                            row.assignee
                              ? [[row.assignee.id, row.assignee] as const]
                              : [],
                          ),
                        ).values(),
                      ]
                }
                onChange={(filter) => {
                  if (!allowDeparture()) return;
                  clearSelection(true);
                  applyFilters(filter);
                }}
              />
            </>
          }
          selection={
            <GridBulkBar count={checked.length} hideIdle>
              {canEdit &&
                (["group", "owner"] as const).map((mode) => (
                  <ScreenListBulkPopover
                    key={mode}
                    mode={mode}
                    projectId={projectId}
                    rows={checked}
                    groups={groups}
                    members={memberOptions}
                    memberStatus={memberStatus}
                    disabled={!!batch.edits.length || bulkSaving || pending}
                    allowOpen={allowDeparture}
                    onBusy={setBulkSaving}
                    onProgress={bulkResult}
                    onGroupsChanged={refresh}
                    focusFallback={() =>
                      searchInput.current?.focus({ preventScroll: true })
                    }
                  />
                ))}
              {canEdit && (
                <DesignImplementationMenu
                  bulk="ghost"
                  projectId={projectId}
                  ids={checked.map((row) => row.id)}
                  disabled={!!batch.edits.length || bulkSaving || pending}
                  allowOpen={allowDeparture}
                  onBusy={setBulkSaving}
                />
              )}
              <Button
                variant="ghost"
                size="sm"
                disabled={bulkSaving}
                onClick={() =>
                  void copyText(
                    copyRows(),
                    `${checked.length}行をコピーしました。`,
                  )
                }
              >
                行をコピー
              </Button>
              {canEdit && (
                <>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        ref={selectionMenu}
                        disabled={bulkSaving}
                        aria-label="選択行のその他の操作"
                        title="選択行のその他の操作"
                      >
                        <EllipsisIcon />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      <DropdownMenuItem
                        onSelect={() => {
                          if (allowDeparture()) setClassification(checked);
                        }}
                      >
                        分類候補を確認
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => {
                          if (allowDeparture()) setReviewSelection(true);
                        }}
                      >
                        レビュー・承認を依頼
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => {
                          if (allowDeparture()) openPaste({ mode: "id" });
                        }}
                      >
                        ID指定で一括更新
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <DesignReviewRequestDialog
                    projectId={projectId}
                    defaults={checked.map((row) => ({
                      ...row,
                      kind: "screen",
                    }))}
                    controlled={{
                      open: reviewSelection,
                      onOpenChange: setReviewSelection,
                      restoreFocus: () => selectionMenu.current?.focus(),
                    }}
                  />
                </>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto"
                disabled={bulkSaving}
                onClick={() => {
                  setNotice(`${checked.length}件の行選択を解除しました。`);
                  setSelected(new Set());
                  rowAnchor.current = undefined;
                }}
              >
                <XIcon /> 行選択を解除
              </Button>
            </GridBulkBar>
          }
        >
          <Button
            size="sm"
            variant={grouped ? "secondary" : "outline"}
            aria-pressed={grouped}
            onClick={() =>
              changeFilter(() => {
                writeScreenListHistory(currentLocation, {
                  grouped: grouped ? "0" : "1",
                });
                setGrouped(!grouped);
              })
            }
          >
            {grouped && <CheckIcon />} グループ化
          </Button>
          <OrderedGridColumnSettings {...columnSettings} />
          <GridDensityButton standard={standardDensity} onChange={setDensity} />
          {canEdit && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="一覧のその他の操作"
                >
                  <EllipsisIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onSelect={() => {
                    if (allowDeparture()) openPaste({ mode: "id" });
                  }}
                >
                  ID指定で一括更新
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </GridSelectionToolbar>
        <GridBulkBar
          count={0}
          hideIdle
          idle={checked.length ? undefined : notice || undefined}
          afterActions={
            groupName || filterLabels.length ? (
              <>
                {groupName && (
                  <span
                    className="max-w-56 truncate rounded bg-muted px-1.5 py-0.5 text-foreground"
                    title={groupName}
                  >
                    機能グループ {groupName} の直接所属
                  </span>
                )}
                {groupName && filterLabels.length > 0 && <span>かつ</span>}
                {filterLabels.map(({ label, clear }, index) => (
                  <GridFilterChip
                    key={index}
                    label={label}
                    clearLabel={`${label}のフィルタを解除`}
                    onClear={() => changeFilter(clear)}
                  />
                ))}
                {filterLabels.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-xs"
                    onClick={() => changeFilter(clearFilters)}
                  >
                    フィルタをすべて解除
                  </Button>
                )}
              </>
            ) : undefined
          }
        />
        {notice && checked.length > 0 && (
          <span role="status" className="sr-only">
            {notice}
          </span>
        )}
        {batch.edits.length > 0 && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs">
            <span>
              {batch.edits
                .filter((item) => !item.id)
                .map((item) => item.title)
                .join("、")}
            </span>
            <Button
              size="sm"
              disabled={save.isPending || pending}
              onClick={() => save.mutate()}
            >
              {batch.edits.length}行を保存
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={save.isPending}
              onClick={() => {
                drafts.clearDraft();
                setBatch(emptyBatch);
                save.reset();
              }}
            >
              変更を取り消す
            </Button>
            <FormApiError error={save.error} />
          </div>
        )}
        {cellError && (
          <div
            className="flex shrink-0 flex-wrap items-center gap-2 text-sm"
            role="alert"
          >
            {cellError.message && (
              <span className="text-destructive">{cellError.message}</span>
            )}
            {cellError.error ? <FormApiError error={cellError.error} /> : null}
            {current ? (
              <>
                {latestValue !== undefined && (
                  <span
                    className="min-w-0 max-w-full truncate"
                    title={latestValue}
                  >
                    最新の値 {latestValue || "未設定"}
                  </span>
                )}
                {latestValue !== undefined && edit && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (
                        !window.confirm(
                          "確認した最新版に入力内容を適用しますか？",
                        )
                      )
                        return;
                      void finish(
                        {
                          request_id: crypto.randomUUID(),
                          edits: [
                            {
                              id: current.id,
                              version: current.version,
                              [edit.column]: edit.value.trim(),
                            },
                          ],
                        },
                        cellError.destination,
                      );
                    }}
                  >
                    最新版に適用
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void refresh()}
                >
                  最新の一覧を読み込む
                </Button>
              </>
            ) : (
              cellError.request && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    void finish(cellError.request!, cellError.destination)
                  }
                >
                  再試行
                </Button>
              )
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setCellError(undefined);
                setEdit(undefined);
              }}
            >
              編集を取り消す
            </Button>
          </div>
        )}
        {created && (
          <p
            role="status"
            className="min-w-0 shrink-0 truncate text-sm"
            title={created.title}
          >
            {created.title}を下書きに追加しました。{" "}
            <Link
              className="text-primary underline"
              href={fromListHref(created.id)}
              onNavigate={guardLink}
            >
              {code(created.id)}を開く
            </Link>
          </p>
        )}
        {pending && (
          <p role="status" className="shrink-0 text-xs text-muted-foreground">
            保存中…
          </p>
        )}
        {quickError && (
          <div className="shrink-0 text-xs" role="alert">
            <p className="text-destructive">
              画面を追加できませんでした。入力内容を保持しています。
            </p>
            <FormApiError error={quickError} />
            {quickUncertain && <p role="status">{screenSaveCheckMessage}</p>}
          </div>
        )}
        {listing.isError ? (
          <DataLoadError
            error={listing.error}
            resourceName="画面一覧"
            isRetrying={listing.isFetching}
            onRetry={() => void listing.refetch()}
          />
        ) : (
          <GridCellContextMenu
            wrapGrid={(content) => (
              <GridColumnContextMenu {...columnSettings}>
                {content}
              </GridColumnContextMenu>
            )}
            grid={{
              rows: rowOrder,
              columns: visible,
              rect: rectangle,
              scope: JSON.stringify([
                projectId,
                selectionKey,
                rowOrder,
                visible,
              ]),
              getAddress: addressOf,
              clipboardText,
            }}
            columnLabel={(key) => screenColumns[key].label}
            copy={(text) => void copyText(text)}
            beforeCopy={({ address }) => (
              <>
                <GridContextMenuItem
                  onSelect={() =>
                    document
                      .getElementById(`${cellId(address.id, "id")}-detail`)
                      ?.click()
                  }
                >
                  詳細を開く
                </GridContextMenuItem>
                <GridContextMenuItem
                  onSelect={() =>
                    void copyText(
                      new URL(fromListHref(address.id), window.location.origin)
                        .href,
                      "画面リンクをコピーしました。",
                    )
                  }
                >
                  画面リンクをコピー
                </GridContextMenuItem>
              </>
            )}
            afterCopy={({ address }) => {
              const row = ordered.find((item) => item.id === address.id);
              return (
                row &&
                canEdit &&
                address.column === "title" && (
                  <GridContextMenuItem
                    afterClose
                    onSelect={() => start(row, "title")}
                  >
                    画面名を編集
                  </GridContextMenuItem>
                )
              );
            }}
          >
            <DesignListGrid
              label="画面一覧の表"
              table={{ className: "table-fixed", style: { width: totalWidth } }}
              viewport={{
                className: "mt-2",
                ref: viewport,
                style: { scrollPaddingInlineStart: nextOffset },
                onScroll: (event) => {
                  if (
                    !active ||
                    !event.currentTarget.clientHeight ||
                    listing.isPending
                  )
                    return;
                  const value = `${event.currentTarget.scrollLeft},${event.currentTarget.scrollTop}`;
                  scrollPosition.current = value;
                  storeScroll(value);
                },
                ...gridPointer,
                onClickCapture: (event) => {
                  if (interceptDragClick(event)) return;
                  if (
                    !event.shiftKey ||
                    !(event.target instanceof Element) ||
                    event.target.closest("input,select,textarea")
                  )
                    return;
                  const end = addressOf(event.target);
                  if (!end) return;
                  event.preventDefault();
                  event.stopPropagation();
                  const active = addressOf(document.getElementById(tab));
                  setExtent(range?.anchor ?? active ?? end, end);
                  focusCell(addressIds(end));
                },
                onCopy: (event) => {
                  if (
                    event.target instanceof Element &&
                    event.target.closest("input,textarea,[contenteditable]")
                  )
                    return;
                  if (window.getSelection()?.toString()) return;
                  const active = addressOf(event.target as Element);
                  const copyChecked =
                    checked.length > 0 && !(active && rectangle);
                  const text = copyChecked
                    ? copyRows()
                    : active
                      ? clipboardText(active, true)
                      : rectangle && range
                        ? clipboardText(range.anchor, true)
                        : null;
                  if (text === null) return;
                  event.preventDefault();
                  event.clipboardData.setData("text/plain", text);
                  setNotice(
                    copyChecked
                      ? `${checked.length}行をコピーしました。`
                      : `${cellCount || 1}セルをコピーしました。`,
                  );
                },
                onPaste: (event) => {
                  if (
                    !(event.target instanceof Element) ||
                    event.target.closest(
                      "input,textarea,[contenteditable],[role=dialog]",
                    )
                  )
                    return;
                  const address = addressOf(event.target);
                  if (!address || !canEdit || bulkSaving) return;
                  const text = event.clipboardData.getData("text/plain");
                  if (!event.clipboardData.types.includes("text/plain")) return;
                  event.preventDefault();
                  pasteCells(text, address);
                },
              }}
            >
              <caption className="sr-only">
                画面設計一覧。列見出しのボタンで並べ替えできます。
              </caption>
              <colgroup>
                <col style={{ width: checkWidth }} />
                {visible.map((id) => (
                  <col key={id} style={{ width: widthOf(id) }} />
                ))}
              </colgroup>
              <thead className="sticky top-0 z-10 bg-muted text-xs">
                <tr className="h-9">
                  <th
                    scope="col"
                    className="sticky left-0 z-30 border-b bg-muted text-center"
                  >
                    <input
                      type="checkbox"
                      aria-label="表示ページのすべての行を選択"
                      disabled={!rows.length || bulkSaving}
                      checked={
                        rows.length > 0 && checked.length === rows.length
                      }
                      onChange={(event) => {
                        rowAnchor.current = undefined;
                        setSelected(
                          event.target.checked
                            ? new Set(rows.map((row) => row.id))
                            : new Set(),
                        );
                      }}
                    />
                  </th>
                  {visible.map((id) => (
                    <th
                      key={id}
                      scope="col"
                      style={offset(id)}
                      className={cn(
                        "relative border-b px-2 pr-3 text-start font-medium",
                        id !== "id" && !settings.fixed.includes(id) && "pl-4",
                        sticky(id, true),
                      )}
                      data-screen-column-header={id}
                      data-grid-column-header={id}
                      {...(id !== "id" && !settings.fixed.includes(id)
                        ? orderDrag.target(id)
                        : {})}
                      aria-sort={
                        sort === id
                          ? direction === "asc"
                            ? "ascending"
                            : "descending"
                          : undefined
                      }
                    >
                      {id !== "id" && !settings.fixed.includes(id) && (
                        <span
                          aria-hidden
                          className="absolute top-1/2 left-0.5 -translate-y-1/2 cursor-grab text-muted-foreground opacity-50 hover:opacity-100"
                          {...orderDrag.handle(id, screenColumns[id].label)}
                        >
                          <GripVerticalIcon className="size-3" />
                        </span>
                      )}
                      {sortable.has(id) ? (
                        <button
                          type="button"
                          className="flex h-8 w-full min-w-0 items-center gap-1 text-left"
                          title={screenColumns[id].label}
                          onClick={() =>
                            changeFilter(() => {
                              const next =
                                sort === id && direction === "asc"
                                  ? "desc"
                                  : "asc";
                              writeScreenListHistory(currentLocation, {
                                screenSort: id,
                                screenDirection: next,
                                page: "1",
                              });
                              setDirection(next);
                              setSort(id as Sort);
                              onPage(1);
                            })
                          }
                        >
                          <span className="truncate">
                            {screenColumns[id].label}
                          </span>
                          {id === sort &&
                            (direction === "asc" ? (
                              <ArrowUpIcon size={13} className="shrink-0" />
                            ) : (
                              <ArrowDownIcon size={13} className="shrink-0" />
                            ))}
                        </button>
                      ) : (
                        <span
                          className="block truncate"
                          title={screenColumns[id].label}
                        >
                          {screenColumns[id].label}
                        </span>
                      )}
                      <GridColumnResizeHandle
                        label={screenColumns[id].label}
                        width={widthOf(id)}
                        autoSize
                        clamp={screenColumnWidth}
                        onResize={(width) => updateWidth(id, width)}
                        onPreview={(width) =>
                          setResize(
                            width === undefined
                              ? undefined
                              : { column: id, width },
                          )
                        }
                      />
                    </th>
                  ))}
                </tr>
              </thead>
              {[...buckets].map(([name, entries]) => (
                <tbody key={name}>
                  {grouped && (
                    <tr>
                      <th
                        className="bg-muted/60 px-2 py-1 text-xs font-medium"
                        scope="rowgroup"
                        colSpan={visible.length + 1}
                      >
                        {name} · {entries.length}件
                      </th>
                    </tr>
                  )}
                  {entries.map((row) => (
                    <tr
                      key={row.id}
                      data-screen-row={row.id}
                      className={standardDensity ? "h-11" : "h-8"}
                    >
                      <td
                        className={cn(
                          "sticky left-0 z-[2] border-b bg-background text-center",
                          selected.has(row.id) && "bg-(--status-info-bg)",
                        )}
                      >
                        <input
                          type="checkbox"
                          aria-label={`${row.title}を選択`}
                          checked={selected.has(row.id)}
                          disabled={bulkSaving}
                          onChange={(event) => {
                            const checked = event.target.checked;
                            const origin = rowAnchor.current;
                            const shift =
                              event.nativeEvent instanceof MouseEvent &&
                              event.nativeEvent.shiftKey;
                            const index = rowOrder.indexOf(row.id);
                            const anchor = origin
                              ? rowOrder.indexOf(origin)
                              : -1;
                            const ids =
                              shift && anchor >= 0
                                ? rowOrder.slice(
                                    Math.min(index, anchor),
                                    Math.max(index, anchor) + 1,
                                  )
                                : [row.id];
                            rowAnchor.current = row.id;
                            setSelected((previous) => {
                              const next = new Set(previous);
                              for (const id of ids) {
                                if (checked) next.add(id);
                                else next.delete(id);
                              }
                              return next;
                            });
                          }}
                        />
                      </td>
                      {visible.map((column) => {
                        const id = cellId(row.id, column);
                        const writable = editable.includes(
                          column as EditableColumn,
                        );
                        const rowIndex = rowOrder.indexOf(row.id);
                        const colIndex = visible.indexOf(column);
                        const inRange =
                          rectangle &&
                          rowIndex >= rectangle.top &&
                          rowIndex <= rectangle.bottom &&
                          colIndex >= rectangle.left &&
                          colIndex <= rectangle.right;
                        return (
                          <td
                            key={column}
                            id={id}
                            style={offset(column)}
                            data-screen-column={column}
                            tabIndex={tab === id ? 0 : -1}
                            data-screen-range={inRange ? "selected" : undefined}
                            className={cn(
                              "group/cell border-b border-b-border/75 border-l border-l-border/45 px-2 align-middle whitespace-nowrap",
                              sticky(column),
                              column === "id" && "px-1",
                              selected.has(row.id) && "bg-(--status-info-bg)",
                              draftById.has(row.id) && "bg-primary/5",
                              inRange &&
                                "bg-(--status-info-bg) outline outline-offset-[-1px] outline-(--status-info-fg)/25",
                              "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                              rectangle && "select-none",
                              writable &&
                                "cursor-text hover:bg-accent/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                              isChoice(column) && writable && "cursor-pointer",
                            )}
                            onFocus={(event) => {
                              if (event.target === event.currentTarget)
                                setFocusedCell(id);
                            }}
                            onClick={(event) => {
                              if (
                                !writable ||
                                bulkSaving ||
                                (edit?.id === row.id &&
                                  edit.column === column) ||
                                (event.target instanceof Element &&
                                  event.target.closest(
                                    "input, a, button, [role=dialog]",
                                  ))
                              )
                                return;
                              start(row, column as EditableColumn);
                            }}
                            onKeyDown={(event) => keyDown(event, row, column)}
                          >
                            <div className="min-w-0 overflow-hidden">
                              {renderCell(row, column)}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              ))}
              {!rows.length && (
                <tbody>
                  <tr>
                    <td
                      colSpan={visible.length + 1}
                      className="py-4 text-sm text-muted-foreground"
                    >
                      <div className="sticky left-0 inline-flex min-w-0 max-w-[min(24rem,65vw)] flex-wrap items-center gap-2 px-3">
                        {listing.isPending ? (
                          <span role="status">画面を読み込み中…</span>
                        ) : (
                          <>
                            <span>
                              {search || filterLabels.length || groupId
                                ? "表示条件に一致する画面はありません。"
                                : "画面が登録されていません。"}
                            </span>
                            {(search || filterLabels.length > 0) && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  changeFilter(() => {
                                    clearFilters();
                                    onSearch("");
                                  })
                                }
                              >
                                検索・フィルタを解除
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                </tbody>
              )}
              {canCreate && (
                <DesignQuickAddRow
                  open={quickExpanded}
                  label="画面を追加"
                  columns={visible.length + 1}
                  triggerRef={quickTrigger}
                  onOpen={openQuick}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Escape" &&
                      !event.defaultPrevented &&
                      !isComposing(event)
                    ) {
                      event.preventDefault();
                      closeQuick();
                    }
                  }}
                >
                  <tr className="h-11" data-screen-quick-row>
                    <td className="sticky left-0 z-[2] border-t bg-muted text-center">
                      {hiddenQuickColumns.length > 0 ? (
                        <ScreenListQuickOptions
                          {...quickProps}
                          columns={hiddenQuickColumns}
                        />
                      ) : (
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          aria-label="クイック登録を閉じる"
                          title="クイック登録を閉じる"
                          onClick={closeQuick}
                        >
                          <XIcon />
                        </Button>
                      )}
                    </td>
                    {visible.map((column) => (
                      <td
                        key={column}
                        style={offset(column)}
                        data-screen-quick-column={column}
                        className={cn(
                          "border-t border-l border-l-border/55 px-2",
                          pinned.has(column) && "sticky z-[1] bg-muted",
                        )}
                      >
                        {column === "title" ? (
                          <Input
                            ref={quickNameInput}
                            value={quickName}
                            maxLength={200}
                            aria-label="新しい画面名"
                            placeholder="画面名を入力…"
                            className="h-8 w-full min-w-0"
                            readOnly={pending || quickUncertain}
                            onChange={(event) => {
                              previousQuick.current = undefined;
                              setQuickError(undefined);
                              setQuickName(event.target.value);
                            }}
                            onKeyDown={(event) => {
                              if (
                                guardCellComposition(event) ||
                                event.key !== "Enter"
                              )
                                return;
                              event.preventDefault();
                              void addQuick();
                            }}
                          />
                        ) : column === quickActionColumn ? (
                          <Button
                            size="sm"
                            className="h-7 max-w-full gap-1 px-1.5 text-xs"
                            aria-label="クイック登録で画面を追加"
                            disabled={
                              !quickName.trim() ||
                              pending ||
                              save.isPending ||
                              bulkSaving
                            }
                            onClick={() => void addQuick()}
                          >
                            <PlusIcon /> 追加
                          </Button>
                        ) : column === "id" ? (
                          hiddenQuickColumns.length ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="px-1.5 text-xs text-muted-foreground"
                              onClick={closeQuick}
                              aria-label="クイック登録を閉じる"
                            >
                              <XIcon /> 新規
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              新規
                            </span>
                          )
                        ) : quickOptionColumns.includes(
                            column as QuickColumn,
                          ) ? (
                          <ScreenListQuickOption
                            {...quickProps}
                            column={column as QuickColumn}
                          />
                        ) : null}
                      </td>
                    ))}
                  </tr>
                </DesignQuickAddRow>
              )}
            </DesignListGrid>
          </GridCellContextMenu>
        )}
        {listing.data && listing.data.total > 50 && (
          <DataPagination
            page={page}
            total={listing.data.total}
            pageSize={50}
            currentCount={rows.length}
            onPageChange={(next) =>
              changeFilter(() => {
                if (viewport.current) viewport.current.scrollTop = 0;
                writeScreenListHistory(currentLocation, { page: String(next) });
                onPage(next);
              })
            }
          />
        )}
        {cellCount > 0 && (
          <p role="status" className="shrink-0 text-xs text-muted-foreground">
            {cellCount}セルを選択中 · Ctrl/⌘+C コピー
            {canEdit ? " · Ctrl/⌘+V 貼り付け" : ""}
          </p>
        )}
        {classification && (
          <ClassifyScreensDialog
            projectId={projectId}
            rows={classification}
            groups={groups}
            allowPartial
            suggestionsOnly
            onClose={() => setClassification(undefined)}
            onSaved={async (count) => {
              setSelected(new Set());
              setNotice(`${count}画面の所属を保存しました。`);
              await refresh();
            }}
          />
        )}
        {paste?.mode !== "range" && pasteComponent}
        {duplicate && (
          <ScreenDuplicateDialog
            projectId={projectId}
            row={duplicate}
            groups={groups}
            members={memberOptions}
            close={(refreshList) => {
              closeDuplicate();
              if (refreshList) void refresh();
            }}
            saved={(row) => {
              onCreated(row);
              closeDuplicate();
              void refresh();
            }}
          />
        )}
        <ManualCopyDialog
          copyFallback={copyFallback}
          setCopyFallback={setCopyFallback}
        />
      </section>
      {paste?.mode === "range" && pasteComponent}
    </div>
  );
}

function useScreenListFilters(
  projectId: number,
  params: ReturnType<typeof useSearchParams>,
  unclassified: boolean,
  searchValue: string,
  page: number,
  onPage: (page: number) => void,
) {
  const [preferredSort, setSort] = useScreenViewPreference<Sort>(
    projectId,
    "list-sort",
    "id",
  );
  const [preferredDirection, setDirection] = useScreenViewPreference<
    "asc" | "desc"
  >(projectId, "list-direction", "asc");
  const [preferredGrouping, setGrouped] = useScreenViewPreference<boolean>(
    projectId,
    "list-grouped",
    false,
  );
  const sort = readScreenListSort(params.get("screenSort"), preferredSort);
  const { direction, grouped } = screenListOrder(
    params,
    preferredDirection,
    preferredGrouping,
  );
  const [preferredKind, setScreenKind] = useScreenViewPreference<string>(
    projectId,
    "list-kind",
    "",
  );
  const [preferredStatus, setStatus] = useScreenViewPreference<string>(
    projectId,
    "list-status",
    "",
  );
  const [preferredImplementation, setImplementation] =
    useScreenViewPreference<string>(projectId, "list-implementation", "");
  const [preferredAssignee, setAssignee] = useScreenViewPreference<string>(
    projectId,
    "list-assignee",
    "",
  );
  const [preferredGroup, setFilterGroup] = useScreenViewPreference<string>(
    projectId,
    "list-filter-group",
    "",
  );
  const historyFilters = params.get("screenFilters");
  const filterValue: ScreenListFilterValues =
    historyFilters === null
      ? {
          screenKind: preferredKind,
          status: preferredStatus,
          implementation: implementationFilter(preferredImplementation) ?? "",
          assignee: preferredAssignee,
          group: preferredGroup,
          unclassified,
        }
      : readScreenListFilters(historyFilters, unclassified);
  const { screenKind, status, assignee, group: filterGroup } = filterValue;
  const currentLocation: Record<string, string> = {
    q: searchValue,
    page: String(page),
    screenSort: sort,
    screenDirection: direction,
    grouped: grouped ? "1" : "0",
    screenFilters: encodeScreenListFilters(filterValue),
  };
  function applyFilters(next: ScreenListFilterValues) {
    writeScreenListHistory(currentLocation, {
      page: "1",
      screenFilters: encodeScreenListFilters(next),
      unclassified: next.unclassified ? "1" : null,
    });
    setScreenKind(next.screenKind);
    setStatus(next.status);
    setImplementation(next.implementation);
    setAssignee(next.assignee);
    setFilterGroup(next.group);
    onPage(1);
  }
  const clearFilters = () => applyFilters(emptyScreenListFilters);

  return {
    setSort,
    setDirection,
    setGrouped,
    sort,
    direction,
    grouped,
    filterValue,
    screenKind,
    status,
    assignee,
    filterGroup,
    currentLocation,
    applyFilters,
    clearFilters,
  };
}

function useScreenListData(
  projectId: number,
  filters: Filters,
  active: boolean,
  canEdit: boolean,
  cache: ReturnType<typeof useQueryClient>,
) {
  const listing = useQuery({
    queryKey: [...designKey(projectId), "screen-list", filters],
    queryFn: ({ signal }) => readScreenList(projectId, filters, { signal }),
    retry: false,
    enabled: active,
  });
  const members = useQuery({
    queryKey: [...designKey(projectId), "screen-list-members"],
    queryFn: ({ signal }) => readScreenListMembers(projectId, { signal }),
    enabled: active && canEdit,
  });
  const refresh = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: designKey(projectId) }),
      cache.invalidateQueries({ queryKey: specificationKeys.all(projectId) }),
    ]);
  };

  return { listing, members, refresh };
}

function ManualCopyDialog({
  copyFallback,
  setCopyFallback,
}: {
  copyFallback: string | undefined;
  setCopyFallback: (value: undefined) => void;
}) {
  return (
    <Dialog
      open={copyFallback !== undefined}
      onOpenChange={(open) => {
        if (!open) setCopyFallback(undefined);
      }}
    >
      <DialogContent className="max-h-[85dvh] grid-cols-[minmax(0,1fr)] overflow-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>手動でコピー</DialogTitle>
          <DialogDescription>
            選択されたテキストを Ctrl/⌘+C でコピーしてください。
          </DialogDescription>
        </DialogHeader>
        <Textarea
          aria-label="コピーする内容"
          className="max-h-[48dvh] min-w-0 overflow-auto whitespace-pre"
          readOnly
          value={copyFallback ?? ""}
          rows={6}
          autoFocus
          onFocus={(event) => event.target.select()}
        />
        <DialogFooter>
          <Button onClick={() => setCopyFallback(undefined)}>閉じる</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
