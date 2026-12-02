"use client";

import Link from "next/link";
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
  ArrowDownIcon,
  ArrowUpIcon,
  ArrowUpRightIcon,
  CheckIcon,
  EllipsisIcon,
  PlusIcon,
  XIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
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
import { TaskAssignee } from "@/features/tasks/components/shared/task-assignee";
import { useFormDraft } from "@/hooks/use-form-draft";
import { createDraftScope } from "@/lib/draft/draft-key";
import { getConflictCurrent } from "@/lib/api/conflict";
import { formatDateTime } from "@/lib/format/date";
import type {
  CollectionRead,
  DesignScreenListProjectsProjectIdDesignWorkspaceScreenListGetParams,
  ScreenListBatch,
  ScreenListEdit,
  ScreenListRow,
  SpecificationRead,
} from "@/lib/api/generated/model";
import { cn } from "@/lib/utils";
import {
  saveScreenListRows,
  type ScreenListFailure,
} from "../../lib/screen-list-bulk";
import { copyScreenList } from "../../lib/screen-list-clipboard";
import {
  layoutScreenColumns,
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
import { ScreenColumnSettings } from "./screen-column-settings";
import { ScreenListFilters } from "./screen-list-filters";
import { ScreenListPending } from "./screen-list-pending";
import {
  ScreenListQuickOption,
  ScreenListQuickOptions,
  type QuickOptions,
  type QuickColumn,
} from "./screen-list-quick-options";
import { ScreenPasteForm } from "./screen-list-paste-form";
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
  "updated_at",
]);
const emptyBatch: ScreenListBatch = { request_id: "", edits: [] };
const checkWidth = screenListSelectionWidth;
const stateColors = {
  draft: "bg-(--status-neutral-fg)",
  in_review: "bg-(--status-info-fg)",
  changes_requested: "bg-(--status-warning-fg)",
  approved: "bg-(--status-success-fg)",
} as const;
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

export function ScreenListTable({
  projectId,
  canEdit,
  canCreate,
  groups,
  groupId,
  unclassified,
  onUnclassified,
  search,
  searchValue,
  onSearch,
  page,
  onPage,
  onCreate,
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
  onUnclassified: (value: boolean) => void;
  search: string;
  searchValue: string;
  onSearch: (search: string) => void;
  page: number;
  onPage: (page: number) => void;
  onCreate: () => void;
  diagramReturn?: ReactNode;
  navigationGuardRef: MutableRefObject<(() => boolean) | null>;
  active: boolean;
}) {
  const cache = useQueryClient();
  const { user } = useAuth();
  const [sort, setSort] = useScreenViewPreference<Sort>(
    projectId,
    "list-sort",
    "id",
  );
  const [direction, setDirection] = useScreenViewPreference<"asc" | "desc">(
    projectId,
    "list-direction",
    "asc",
  );
  const [grouped, setGrouped] = useScreenViewPreference<boolean>(
    projectId,
    "list-grouped",
    false,
  );
  const [screenKind, setScreenKind] = useScreenViewPreference<string>(
    projectId,
    "list-kind",
    "",
  );
  const [status, setStatus] = useScreenViewPreference<string>(
    projectId,
    "list-status",
    "",
  );
  const [assignee, setAssignee] = useScreenViewPreference<string>(
    projectId,
    "list-assignee",
    "",
  );
  const [filterGroup, setFilterGroup] = useScreenViewPreference<string>(
    projectId,
    "list-filter-group",
    "",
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
  const [quickName, setQuickName] = useState("");
  const [quickOptions, setQuickOptions] = useState<QuickOptions>({});
  const quickNameInput = useRef<HTMLInputElement>(null);
  const [batch, setBatch] = useState<ScreenListBatch>(emptyBatch);
  const [paste, setPaste] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [created, setCreated] = useState<{ id: number; title: string }>();
  const [reviewSelection, setReviewSelection] = useState(false);
  const selectionMenu = useRef<HTMLButtonElement>(null);
  const [classification, setClassification] = useState<ScreenListRow[]>();
  const [bulkOwner, setBulkOwner] = useState<ScreenListRow[]>();
  const [bulkChoice, setBulkChoice] = useState<number | null>();
  const [bulkFailed, setBulkFailed] = useState<ScreenListFailure[]>([]);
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
  const viewport = useRef<HTMLDivElement>(null);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [scroll, storeScroll] = useScreenViewPreference<string>(
    projectId,
    "list-scroll",
    "",
  );
  const scrollPosition = useRef(scroll);
  const [returnFocus, storeReturnFocus] = useScreenViewPreference<string>(
    projectId,
    "list-return-focus",
    "",
  );
  const departedFrom = useRef("");
  const [resize, setResize] = useState<{ column: Column; width: number }>();
  const drag = useRef<{
    column: Column;
    origin: number;
    width: number;
    next: number;
  }>(undefined);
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
    screen_kind: (screenKind || undefined) as Filters["screen_kind"],
    assignee_id: assignee ? Number(assignee) : undefined,
  };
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
    if (
      (dirtyText || cellError || choice) &&
      !window.confirm("一覧の未保存のセル編集を取り消しますか？")
    )
      return false;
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
    if (!allowDeparture()) event.preventDefault();
    else if (restoreTarget) {
      departedFrom.current = restoreTarget;
      storeReturnFocus(restoreTarget);
    }
  };
  const changeFilter = (action: () => void) => {
    if (!allowDeparture()) return;
    setSelected(new Set());
    action();
  };

  const rows = listing.data?.items ?? [];
  const memberOptions = members.data ?? [];
  const memberStatus = members.isError
    ? "担当者を取得できませんでした。"
    : members.isPending
      ? "担当者を読み込み中…"
      : undefined;
  const checked = rows.filter((row) => selected.has(row.id));
  const selectionKey = JSON.stringify(filters);
  const [previousSelectionKey, setPreviousSelectionKey] =
    useState(selectionKey);
  if (previousSelectionKey !== selectionKey) {
    setPreviousSelectionKey(selectionKey);
    if (selected.size) setSelected(new Set());
  }
  useEffect(() => {
    if (
      active &&
      listing.data &&
      page > 1 &&
      !listing.data.items.length &&
      listing.data.total <= (page - 1) * 50
    )
      onPage(Math.max(1, Math.ceil(listing.data.total / 50)));
  }, [active, listing.data, onPage, page]);
  useLayoutEffect(() => {
    const element = viewport.current;
    if (!element || !active) return;
    const [left, top] = scrollPosition.current.split(",").map(Number);
    if (Number.isFinite(left)) element.scrollLeft = left;
    if (Number.isFinite(top)) element.scrollTop = top;
    if (
      !listing.isPending &&
      returnFocus &&
      returnFocus !== departedFrom.current
    ) {
      const target = document.getElementById(returnFocus);
      if (target && element.contains(target))
        target.focus({ preventScroll: true });
      storeReturnFocus("");
    }
    const measure = () => setViewportWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [
    active,
    listing.isPending,
    listing.isError,
    returnFocus,
    storeReturnFocus,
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

  const changeSettings = (next: typeof settings) =>
    setSerialized(JSON.stringify(next));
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
      previous && JSON.stringify(previous.edits[0]) === JSON.stringify(edit)
        ? previous
        : { request_id: crypto.randomUUID(), edits: [edit] };
    previousQuick.current = request;
    busy.current = true;
    setPending(true);
    setQuickError(undefined);
    try {
      const [result] = await saveScreenListEdits(projectId, request);
      await refresh();
      setCreated(result);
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
      setNotice("クリップボードにコピーできませんでした。");
    }
  };
  const copy = () =>
    copyScreenList(
      checked,
      (row) => statusLabels[row.status],
      (row) => formatDateTime(row.updated_at),
      visible,
    );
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
  const tab = ordered.some((item) =>
    editable.some((key) => cellId(item.id, key) === focusedCell),
  )
    ? focusedCell
    : ordered[0] && editable[0]
      ? cellId(ordered[0].id, editable[0])
      : "";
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
    if (
      isComposing(event) ||
      !editable.includes(column as EditableColumn) ||
      event.defaultPrevented
    )
      return;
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
      else start(row, column as EditableColumn);
    } else if (event.key === "Tab" && editing) {
      const linear =
        rowIndex * editable.length + columnIndex + (event.shiftKey ? -1 : 1);
      const nextRow = ordered[Math.floor(linear / editable.length)];
      if (nextRow) {
        event.preventDefault();
        submitEdit(cellId(nextRow.id, editable[linear % editable.length]));
      }
    } else if (!editing) {
      const move = {
        ArrowLeft: [0, -1],
        ArrowRight: [0, 1],
        ArrowUp: [-1, 0],
        ArrowDown: [1, 0],
      }[event.key];
      if (!move) return;
      const nextRow = ordered[rowIndex + move[0]];
      const nextColumn = editable[columnIndex + move[1]];
      if (nextRow && nextColumn) {
        event.preventDefault();
        document.getElementById(cellId(nextRow.id, nextColumn))?.focus();
      }
    }
  };

  const fromListHref = (id: number, tab?: string) =>
    screenListDetailHref(projectId, id, groupId, unclassified, tab);
  const renderCell = (row: ScreenListRow, column: Column): ReactNode => {
    const detail = fromListHref(row.id);
    const label = `${screenColumns[column].label} ${code(row.id)}`;
    const draft = draftById.get(row.id);
    if (column === "id")
      return (
        <Link
          href={detail}
          onNavigate={(event) =>
            guardLink(event, `${cellId(row.id, "id")}-detail`)
          }
          id={`${cellId(row.id, "id")}-detail`}
          prefetch={false}
          className="block truncate font-mono text-xs text-(--status-info-fg) hover:underline focus-visible:underline"
        >
          {code(row.id)}
        </Link>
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
          {column === "title" && (
            <Link
              href={detail}
              aria-label={`${code(row.id)}の詳細を開く`}
              id={`${cellId(row.id, "title")}-detail`}
              onNavigate={(event) =>
                guardLink(event, `${cellId(row.id, "title")}-detail`)
              }
              prefetch={false}
              className="shrink-0 rounded p-0.5 text-(--status-info-fg) opacity-0 group-hover/cell:opacity-100 group-focus-within/cell:opacity-100 focus-visible:opacity-100"
            >
              <ArrowUpRightIcon size={15} />
            </Link>
          )}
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
        <Link
          href={fromListHref(row.id, "history")}
          prefetch={false}
          id={`${cellId(row.id, "status")}-history`}
          onNavigate={(event) =>
            guardLink(event, `${cellId(row.id, "status")}-history`)
          }
          title={`${statusLabels[row.status]} · 版履歴を確認`}
          className="flex min-w-0 items-center gap-1.5 hover:underline focus-visible:underline"
        >
          <span
            aria-hidden="true"
            className={cn(
              "size-1.5 shrink-0 rounded-full",
              stateColors[row.status],
            )}
          />
          <span className="truncate">{statusLabels[row.status]}</span>
        </Link>
      );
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
      clear: () => setScreenKind(""),
    },
    status && {
      label: statusLabels[status as ScreenListRow["status"]],
      clear: () => setStatus(""),
    },
    assignee && {
      label:
        assignee === "0"
          ? "未割り当て"
          : (memberOptions.find((item) => item.id === Number(assignee))?.name ??
            rows.find((row) => row.assignee?.id === Number(assignee))?.assignee
              ?.name ??
            "担当者指定"),
      clear: () => setAssignee(""),
    },
    filters.filter_group_id && {
      label:
        groups.find((item) => item.id === filterGroup)?.name ?? "機能グループ",
      clear: () => setFilterGroup(""),
    },
    unclassified && { label: "未分類のみ", clear: () => onUnclassified(false) },
  ].filter((item): item is { label: string; clear: () => void } =>
    Boolean(item),
  );
  const clearFilters = () => {
    setScreenKind("");
    setStatus("");
    setAssignee("");
    setFilterGroup("");
    onPage(1);
    if (unclassified) onUnclassified(false);
  };
  const groupName = groups.find((item) => item.id === groupId)?.name;
  const current = getConflictCurrent<SpecificationRead>(cellError?.error);
  const latestValue =
    current && edit?.id === current.id && current.content.type === "screen"
      ? edit.column === "title"
        ? current.title
        : (current.content.route ?? "")
      : undefined;
  const runBulk = async (requests: ScreenListBatch[]) => {
    if (busy.current) return;
    busy.current = true;
    setBulkSaving(true);
    try {
      const { failed, saved } = await saveScreenListRows(projectId, requests);
      setBulkFailed(failed);
      setNotice(`${saved}画面の担当者を更新しました。`);
      await refresh();
      if (!failed.length) {
        setBulkOwner(undefined);
        setSelected(new Set());
      }
    } finally {
      busy.current = false;
      setBulkSaving(false);
    }
  };

  const quickProps = {
    options: activeQuickOptions,
    groups,
    members: memberOptions,
    memberStatus,
    canAssign: canEdit,
    disabled: pending,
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
  return (
    <section
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-3 pt-0"
      aria-label="画面一覧の編集"
    >
      <header className="-mx-3 flex min-h-11 shrink-0 items-center gap-2 border-b px-3 py-1">
        <h1 className="text-sm font-semibold sm:text-lg">画面一覧</h1>
        <span className="text-xs text-muted-foreground">
          {listing.data ? `${listing.data.total}画面` : null}
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {diagramReturn}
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
        </div>
      </header>
      <DraftRestoreDialog
        open={active && !!drafts.pendingDraft}
        onRestore={drafts.restoreDraft}
        onDiscard={drafts.discardDraft}
      />
      {checked.length ? (
        <div className="flex min-h-8 shrink-0 flex-wrap items-center gap-1.5 text-xs">
          <strong>{checked.length}件を選択中</strong>
          <span className="text-muted-foreground">表示ページのみ</span>
          {canEdit && (
            <Button
              variant="outline"
              size="sm"
              disabled={!!batch.edits.length}
              onClick={() => {
                if (allowDeparture()) setClassification(checked);
              }}
            >
              グループ変更
            </Button>
          )}
          {canEdit && (
            <Button
              variant="outline"
              size="sm"
              disabled={!!batch.edits.length}
              onClick={() => {
                if (allowDeparture()) {
                  setBulkOwner(checked);
                  setBulkChoice(undefined);
                  setBulkFailed([]);
                }
              }}
            >
              担当者変更
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              void copyText(copy(), `${checked.length}行をコピーしました。`)
            }
          >
            コピー
          </Button>
          {canEdit && (
            <>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    ref={selectionMenu}
                    aria-label="選択行のその他の操作"
                  >
                    その他 <EllipsisIcon />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem
                    onSelect={() => {
                      if (allowDeparture()) setReviewSelection(true);
                    }}
                  >
                    レビュー・承認を依頼
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      if (allowDeparture()) setPaste("");
                    }}
                  >
                    複数行を貼り付け
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <DesignReviewRequestDialog
                projectId={projectId}
                defaults={checked.map((row) => ({ ...row, kind: "screen" }))}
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
            onClick={() => setSelected(new Set())}
          >
            <XIcon /> 解除
          </Button>
        </div>
      ) : (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Input
            aria-label="画面一覧を検索"
            placeholder="画面ID・名前・URLで検索"
            value={searchValue}
            disabled={pending || save.isPending || bulkSaving}
            maxLength={200}
            className="h-8 min-w-32 flex-1 sm:basis-1/3 sm:max-w-[32.5rem]"
            onChange={(event) =>
              changeFilter(() => onSearch(event.target.value))
            }
          />
          <ScreenListFilters
            value={{
              screenKind,
              status,
              assignee,
              group: filterGroup,
              unclassified,
            }}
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
            onApply={(filter) => {
              if (!allowDeparture()) return false;
              setSelected(new Set());
              setScreenKind(filter.screenKind);
              setStatus(filter.status);
              setAssignee(filter.assignee);
              setFilterGroup(filter.group);
              onPage(1);
              if (filter.unclassified !== unclassified)
                onUnclassified(filter.unclassified);
              return true;
            }}
          />
          <Button
            size="sm"
            variant={grouped ? "secondary" : "outline"}
            aria-pressed={grouped}
            onClick={() => changeFilter(() => setGrouped(!grouped))}
          >
            {grouped && <CheckIcon />} グループ化
          </Button>
          <ScreenColumnSettings
            settings={settings}
            fixed={[...pinned.keys()]}
            onChange={changeSettings}
            onChangeVisibility={(next) =>
              changeFilter(() => changeSettings(next))
            }
          />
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
                    if (allowDeparture()) setPaste("");
                  }}
                >
                  複数行を貼り付け
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      )}
      <div className="flex min-w-0 shrink-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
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
          <Button
            key={index}
            size="sm"
            variant="secondary"
            className="h-6 max-w-48 px-1.5 text-xs"
            aria-label={`${label}のフィルタを解除`}
            onClick={() =>
              changeFilter(() => {
                clear();
                onPage(1);
              })
            }
          >
            <span className="truncate">{label}</span>
            <XIcon />
          </Button>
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
        {canEdit && (
          <span>編集可能なセルをクリック · 画面IDから詳細を開く</span>
        )}
      </div>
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
              <Button variant="ghost" size="sm" onClick={() => void refresh()}>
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
      {notice && (
        <p role="status" className="shrink-0 text-xs text-muted-foreground">
          {notice}
        </p>
      )}
      {quickError && (
        <div className="shrink-0 text-xs" role="alert">
          <p className="text-destructive">
            画面を追加できませんでした。入力内容を保持しています。
          </p>
          <FormApiError error={quickError} />
        </div>
      )}
      {listing.isError ? (
        <DataLoadError
          resourceName="画面一覧"
          isRetrying={listing.isFetching}
          onRetry={() => void listing.refetch()}
        />
      ) : (
        <div
          ref={viewport}
          className="min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain rounded-md border"
          style={{ scrollPaddingInlineStart: nextOffset }}
          role="region"
          aria-label="画面一覧の表"
          tabIndex={0}
          onScroll={(event) => {
            if (
              !active ||
              !event.currentTarget.clientHeight ||
              listing.isPending
            )
              return;
            const value = `${event.currentTarget.scrollLeft},${event.currentTarget.scrollTop}`;
            scrollPosition.current = value;
            storeScroll(value);
          }}
          onCopy={(event) => {
            if (
              event.target instanceof HTMLInputElement ||
              window.getSelection()?.toString()
            )
              return;
            if (!checked.length) return;
            event.preventDefault();
            event.clipboardData.setData("text/plain", copy());
          }}
          onPaste={(event) => {
            if (
              event.target instanceof HTMLInputElement ||
              event.target instanceof HTMLTextAreaElement
            )
              return;
            const text = event.clipboardData.getData("text/plain");
            if (canEdit && /[\t\r\n]/.test(text) && allowDeparture()) {
              event.preventDefault();
              setPaste(text);
            }
          }}
        >
          <table
            className="table-fixed border-separate border-spacing-0 text-left text-sm"
            style={{ width: totalWidth }}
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
                    disabled={!rows.length}
                    checked={rows.length > 0 && checked.length === rows.length}
                    onChange={(event) =>
                      setSelected(
                        event.target.checked
                          ? new Set(rows.map((row) => row.id))
                          : new Set(),
                      )
                    }
                  />
                </th>
                {visible.map((id) => (
                  <th
                    key={id}
                    scope="col"
                    style={offset(id)}
                    className={cn(
                      "relative border-b px-2 pr-3 text-start font-medium",
                      sticky(id, true),
                    )}
                    data-screen-column-header={id}
                    aria-sort={
                      sort === id
                        ? direction === "asc"
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                  >
                    {sortable.has(id) ? (
                      <button
                        type="button"
                        className="flex h-8 w-full min-w-0 items-center gap-1 text-left"
                        title={screenColumns[id].label}
                        onClick={() =>
                          changeFilter(() => {
                            setDirection(
                              sort === id && direction === "asc"
                                ? "desc"
                                : "asc",
                            );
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
                    <div
                      role="separator"
                      tabIndex={0}
                      aria-orientation="vertical"
                      aria-valuenow={widthOf(id)}
                      aria-valuemin={72}
                      aria-valuemax={Math.max(640, widthOf(id))}
                      aria-label={`${screenColumns[id].label}をリサイズ`}
                      className="absolute inset-y-0 right-0 w-2 cursor-col-resize touch-none border-r border-border hover:border-ring focus-visible:outline-2 focus-visible:outline-ring"
                      onKeyDown={(event) => {
                        if (
                          event.key !== "ArrowLeft" &&
                          event.key !== "ArrowRight"
                        )
                          return;
                        event.preventDefault();
                        updateWidth(
                          id,
                          widthOf(id) + (event.key === "ArrowLeft" ? -8 : 8),
                        );
                      }}
                      onPointerDown={(event) => {
                        if (event.button !== 0) return;
                        event.preventDefault();
                        event.currentTarget.setPointerCapture(event.pointerId);
                        const width = widthOf(id);
                        drag.current = {
                          column: id,
                          origin: event.clientX,
                          width,
                          next: width,
                        };
                      }}
                      onPointerMove={(event) => {
                        if (drag.current?.column !== id) return;
                        drag.current.next = screenColumnWidth(
                          drag.current.width +
                            event.clientX -
                            drag.current.origin,
                        );
                        setResize({ column: id, width: drag.current.next });
                      }}
                      onPointerUp={() => {
                        if (drag.current?.column !== id) return;
                        updateWidth(id, drag.current.next);
                        drag.current = undefined;
                        setResize(undefined);
                      }}
                      onPointerCancel={() => {
                        drag.current = undefined;
                        setResize(undefined);
                      }}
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
                  <tr key={row.id} data-screen-row={row.id} className="h-11">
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
                        onChange={(event) =>
                          setSelected((previous) => {
                            const next = new Set(previous);
                            if (event.target.checked) next.add(row.id);
                            else next.delete(row.id);
                            return next;
                          })
                        }
                      />
                    </td>
                    {visible.map((column) => {
                      const id = cellId(row.id, column);
                      const writable = editable.includes(
                        column as EditableColumn,
                      );
                      return (
                        <td
                          key={column}
                          id={id}
                          style={offset(column)}
                          data-screen-column={column}
                          tabIndex={
                            writable ? (tab === id ? 0 : -1) : undefined
                          }
                          className={cn(
                            "group/cell border-b border-b-border/75 border-l border-l-border/45 px-2 align-middle whitespace-nowrap",
                            sticky(column),
                            selected.has(row.id) && "bg-(--status-info-bg)",
                            draftById.has(row.id) && "bg-primary/5",
                            writable &&
                              "cursor-text hover:bg-accent/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                            isChoice(column) && writable && "cursor-pointer",
                          )}
                          onFocus={(event) => {
                            if (
                              event.target === event.currentTarget &&
                              writable
                            )
                              setFocusedCell(id);
                          }}
                          onClick={(event) => {
                            if (
                              !writable ||
                              (edit?.id === row.id && edit.column === column) ||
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
              <tfoot className="sticky bottom-0 z-[3] bg-muted">
                <tr className="h-11" data-screen-quick-row>
                  <td className="sticky left-0 z-[2] border-t bg-muted text-center">
                    <ScreenListQuickOptions
                      {...quickProps}
                      columns={hiddenQuickColumns}
                    />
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
                          readOnly={pending}
                          onChange={(event) => {
                            previousQuick.current = undefined;
                            setQuickError(undefined);
                            setQuickName(event.target.value);
                          }}
                          onKeyDown={(event) => {
                            if (event.key !== "Enter" || isComposing(event))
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
                        <span className="text-xs text-muted-foreground">
                          新規
                        </span>
                      ) : quickOptionColumns.includes(column as QuickColumn) ? (
                        <ScreenListQuickOption
                          {...quickProps}
                          column={column as QuickColumn}
                        />
                      ) : null}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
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
              onPage(next);
            })
          }
        />
      )}
      {classification && (
        <ClassifyScreensDialog
          projectId={projectId}
          rows={classification}
          groups={groups}
          allowPartial
          onClose={() => setClassification(undefined)}
          onSaved={async (count) => {
            setSelected(new Set());
            setNotice(`${count}画面の所属を保存しました。`);
            await refresh();
          }}
        />
      )}
      {bulkOwner && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !bulkSaving) setBulkOwner(undefined);
          }}
        >
          <DialogContent className="max-h-[85dvh] overflow-auto">
            <DialogHeader>
              <DialogTitle>{bulkOwner.length}画面の担当者変更</DialogTitle>
              <DialogDescription>
                対象の画面と担当者を確認して確定してください。
              </DialogDescription>
            </DialogHeader>
            <p className="max-h-20 overflow-auto text-xs wrap-anywhere">
              {bulkOwner
                .map((row) => `${code(row.id)} ${row.title}`)
                .join("、")}
            </p>
            {bulkFailed.length > 0 ? (
              <ul className="text-sm text-destructive" role="alert">
                {bulkFailed.map(({ request, message }) => (
                  <li key={request.request_id}>
                    {code(request.edits[0].id!)}　{message}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-md border">
                <ScreenOwnerOptions
                  options={memberOptions}
                  selected={bulkChoice}
                  status={memberStatus}
                  onSelect={setBulkChoice}
                />
              </div>
            )}
            {bulkFailed.length === 0 && bulkChoice !== undefined && (
              <p className="text-sm">
                変更先{" "}
                {bulkChoice === null
                  ? "未割り当て"
                  : memberOptions.find((member) => member.id === bulkChoice)
                      ?.name}
              </p>
            )}
            <Button
              disabled={
                bulkSaving || (!bulkFailed.length && bulkChoice === undefined)
              }
              onClick={() =>
                void runBulk(
                  bulkFailed.length
                    ? bulkFailed.map(({ request }) => request)
                    : bulkOwner.map((row) => ({
                        request_id: crypto.randomUUID(),
                        edits: [
                          {
                            id: row.id,
                            version: row.version,
                            assignee_id: bulkChoice,
                          },
                        ],
                      })),
                )
              }
            >
              {bulkFailed.length ? "失敗した画面を再試行" : "担当者変更を確定"}
            </Button>
          </DialogContent>
        </Dialog>
      )}
      <Dialog
        open={paste !== null}
        onOpenChange={(open) => {
          if (!open) setPaste(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>画面一覧に複数行を貼り付け</DialogTitle>
            <DialogDescription>
              表を貼り付けて、追加または更新する行を確認します。
            </DialogDescription>
          </DialogHeader>
          {paste !== null && (
            <ScreenPasteForm
              text={paste}
              setText={setPaste}
              canCreate={canCreate}
              groups={groups}
              members={memberOptions}
              visibleRows={rows}
              selected={checked}
              defaultGroup={groupId}
              onStage={(edits) => {
                if (!stage(edits)) return false;
                setPaste(null);
                return true;
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
