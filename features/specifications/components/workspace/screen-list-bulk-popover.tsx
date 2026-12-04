"use client";

import { useId, useMemo, useRef, useState } from "react";
import {
  CheckIcon,
  FolderInputIcon,
  PlusIcon,
  UserRoundIcon,
  XIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import type {
  CollectionRead,
  ScreenListBatch,
  ScreenListGroupCreate,
  ScreenListEdit,
  ScreenListMember,
  ScreenListRow,
} from "@/lib/api/generated/model";
import { screenGroupPaths } from "../../lib/screen-list-clipboard";
import {
  saveScreenListRows,
  isUncertainScreenSave,
  screenSaveCheckMessage,
  type ScreenListFailure,
} from "../../lib/screen-list-bulk";
import { specificationCode } from "../../lib/specification";
import {
  changedMembershipMessage,
  hasUnconfirmedMembershipRemoval,
} from "../../lib/design-memberships";
import { DesignBulkTargets } from "./design-bulk-targets";
import { createScreenListGroup, readScreenRows } from "../../lib/workspace";
import { ScreenOwnerOptions } from "./screen-list-popovers";

type Props = {
  mode: "group" | "owner";
  projectId: number;
  rows: ScreenListRow[];
  groups: CollectionRead[];
  members: ScreenListMember[];
  memberStatus?: string;
  disabled: boolean;
  allowOpen: () => boolean;
  onProgress: (saved: number, failed: number[]) => Promise<void>;
  onGroupsChanged: () => Promise<unknown>;
  onBusy: (busy: boolean) => void;
  focusFallback: () => void;
};

export function ScreenListBulkPopover(props: Props) {
  const { mode, allowOpen, disabled } = props;
  const group = mode === "group";
  const [open, setOpen] = useState(false);
  const [working, setWorking] = useState(false);
  const [snapshot, setSnapshot] = useState<ScreenListRow[]>([]);
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (working) return;
        if (next) {
          if (!allowOpen()) return;
          setSnapshot(props.rows);
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="sm" disabled={disabled}>
          {group ? <FolderInputIcon /> : <UserRoundIcon />}
          {group ? "グループ" : "担当者"}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={8}
        aria-label={group ? "グループを変更" : "担当者を変更"}
        className="max-h-(--radix-popover-content-available-height) w-[min(320px,calc(100vw-16px))] overflow-auto p-3"
        onEscapeKeyDown={(event) => {
          if (working) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (working) event.preventDefault();
        }}
      >
        {open && (
          <BulkFields
            {...props}
            rows={snapshot}
            setBusy={(value) => {
              setWorking(value);
              props.onBusy(value);
            }}
            close={() => setOpen(false)}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}

function BulkFields({
  mode,
  projectId,
  rows,
  groups,
  members,
  memberStatus,
  setBusy,
  onGroupsChanged,
  onProgress,
  focusFallback,
  close,
}: Omit<Props, "allowOpen" | "onBusy" | "disabled"> & {
  setBusy: (value: boolean) => void;
  close: () => void;
}) {
  const group = mode === "group";
  const [chosen, setChosen] = useState<string>();
  const [owner, setOwner] = useState<number | null>();
  const [replace, setReplace] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const groupSearch = useRef<HTMLInputElement>(null);
  const modeId = useId();
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<CollectionRead>();
  const [name, setName] = useState("");
  const [parent, setParent] = useState("");
  const [error, setError] = useState<Error>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState<ScreenListFailure[]>([]);
  const unresolved = failed.filter((item) => item.unknown);
  const retryable = failed.filter((item) => !item.unknown);
  const [checkError, setCheckError] = useState<string>();
  const [savedIds, setSavedIds] = useState<number[]>([]);
  const uncertain = isUncertainScreenSave(error);
  const createRequest = useRef<ScreenListGroupCreate>(undefined);
  const busy = useRef(false);
  const candidates = useMemo(
    () =>
      created && !groups.some((group) => group.id === created.id)
        ? [...groups, created]
        : groups,
    [groups, created],
  );
  const paths = useMemo(() => screenGroupPaths(candidates), [candidates]);
  const owners = new Set(rows.map((row) => row.assignee?.id ?? null));
  const ownerLabel =
    owners.size > 1
      ? "複数の担当者"
      : (rows[0]?.assignee?.name ?? "未割り当て");
  const edits = rows.flatMap<ScreenListEdit>((row) => {
    if (!group) {
      return owner !== undefined && (row.assignee?.id ?? null) !== owner
        ? [{ id: row.id, version: row.version, assignee_id: owner }]
        : [];
    }
    if (!chosen) return [];
    const before = row.groups.map((item) => item.id);
    const after = replace ? [chosen] : [...new Set([...before, chosen])];
    if (
      before.length === after.length &&
      before.every((id) => after.includes(id))
    )
      return [];
    return [{ id: row.id, version: row.version, group_ids: after }];
  });
  const lost =
    group && replace && chosen
      ? rows.reduce(
          (count, row) =>
            count + row.groups.filter((item) => item.id !== chosen).length,
          0,
        )
      : 0;
  const tooMany = edits.some((edit) => (edit.group_ids?.length ?? 0) > 40);
  function editFor(row: ScreenListRow) {
    if (!group) {
      return owner !== undefined
        ? { id: row.id, version: row.version, assignee_id: owner }
        : undefined;
    }
    if (!chosen) return;
    const before = row.groups.map((item) => item.id);
    return {
      id: row.id,
      version: row.version,
      group_ids: replace ? [chosen] : [...new Set([...before, chosen])],
    };
  }
  async function readFailed(items: ScreenListFailure[]) {
    const ids = items.flatMap((item) => item.request.edits[0]?.id ?? []);
    const loaded: ScreenListRow[] = [];
    for (let start = 0; start < ids.length; start += 100) {
      loaded.push(
        ...(await readScreenRows(projectId, {
          ids: ids.slice(start, start + 100),
        })),
      );
    }
    return new Map(loaded.map((item) => [item.id, item]));
  }
  async function reconcile() {
    if (busy.current || !unresolved.length) return;
    busy.current = true;
    setPending(true);
    setBusy(true);
    setCheckError(undefined);
    try {
      const current = await readFailed(unresolved);
      const confirmed = [...savedIds];
      const remaining = failed.flatMap((item) => {
        if (!item.unknown) return [item];
        const edit = item.request.edits[0];
        if (!edit?.id || !edit.version) return [item];
        const actual = current.get(edit.id);
        if (!actual) return [item];
        const groups = actual.groups.map((entry) => entry.id);
        const matches = edit.group_ids
          ? groups.length === edit.group_ids.length &&
            groups.every((id) => edit.group_ids?.includes(id))
          : (actual.assignee?.id ?? null) === edit.assignee_id;
        if (actual.version > edit.version && matches) {
          confirmed.push(actual.id);
          return [];
        }
        if (actual.version === edit.version) {
          return [
            {
              ...item,
              unknown: false,
              message: "保存前の版を確認しました。同じ要求で再試行できます。",
            },
          ];
        }
        return [item];
      });
      setSavedIds(confirmed);
      setFailed(remaining);
      await onProgress(
        confirmed.length,
        remaining.map((item) => item.request.edits[0].id!),
      );
      if (!remaining.length) {
        close();
        requestAnimationFrame(focusFallback);
      }
    } catch {
      setCheckError("現在の版を照合できませんでした。");
    } finally {
      busy.current = false;
      setPending(false);
      setBusy(false);
    }
  }
  const run = async (requests: ScreenListBatch[], refreshConflicts = false) => {
    if (busy.current || !requests.length) return;
    busy.current = true;
    setPending(true);
    setBusy(true);
    setCheckError(undefined);
    try {
      const rejected: ScreenListFailure[] = [];
      if (refreshConflicts) {
        const conflicts = retryable.filter((item) => item.status === 409);
        const latest = await readFailed(conflicts);
        const approvedMemberships = new Map(
          rows.map((row) => [row.id, row.groups.map((item) => item.id)]),
        );
        requests = requests.flatMap((request) => {
          const original = request.edits[0];
          const current = original.id ? latest.get(original.id) : undefined;
          if (
            current &&
            group &&
            replace &&
            chosen &&
            hasUnconfirmedMembershipRemoval(
              current.groups.map((item) => item.id),
              approvedMemberships.get(current.id) ?? [],
              chosen,
            )
          ) {
            rejected.push({
              request,
              status: 409,
              unknown: false,
              message: changedMembershipMessage,
            });
            return [];
          }
          const next = current && editFor(current);
          return next
            ? [{ request_id: crypto.randomUUID(), edits: [next] }]
            : [request];
        });
      }
      const result = await saveScreenListRows(projectId, requests);
      const failures = [...unresolved, ...rejected, ...result.failed];
      setFailed(failures);
      const confirmed = [...savedIds, ...result.savedIds];
      setSavedIds(confirmed);
      await onProgress(
        confirmed.length,
        failures.map((item) => item.request.edits[0].id!),
      );
      if (!failures.length) {
        close();
        requestAnimationFrame(focusFallback);
      }
    } catch {
      setCheckError("再試行する画面の版を取得できませんでした。");
    } finally {
      busy.current = false;
      setPending(false);
      setBusy(false);
    }
  };
  const create = async () => {
    if (busy.current || !name.trim()) return;
    const draft = { name: name.trim(), parent_id: parent || null };
    const previous = createRequest.current;
    const request =
      previous &&
      previous.name === draft.name &&
      previous.parent_id === draft.parent_id
        ? previous
        : { ...draft, request_id: crypto.randomUUID() };
    createRequest.current = request;
    busy.current = true;
    setPending(true);
    setBusy(true);
    setError(undefined);
    try {
      const result = await createScreenListGroup(projectId, request);
      setCreated(result);
      setChosen(result.id);
      setCreating(false);
      setName("");
      setSearch("");
      createRequest.current = undefined;
      await onGroupsChanged();
      requestAnimationFrame(() => groupSearch.current?.focus());
    } catch (error) {
      setError(
        error instanceof Error ? error : new Error("処理に失敗しました。"),
      );
    } finally {
      busy.current = false;
      setPending(false);
      setBusy(false);
    }
  };
  return (
    <div className="flex min-w-0 flex-col gap-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">
          {group ? "グループを変更" : "担当者を変更"}
        </h3>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={pending}
          aria-label="変更を取り消す"
          title="変更を取り消す"
          onClick={close}
        >
          <XIcon />
        </Button>
      </div>
      <DesignBulkTargets
        unit="画面"
        rows={rows.map((row) => ({
          id: row.id,
          title: row.title,
          kind: "screen",
        }))}
      />
      {!failed.length && (
        <fieldset disabled={pending} className="flex min-w-0 flex-col gap-2">
          {group ? (
            <>
              <Command shouldFilter={false} className="border">
                <CommandInput
                  aria-label="グループを検索"
                  placeholder="グループを検索"
                  value={search}
                  onValueChange={setSearch}
                />
                <CommandList className="max-h-52">
                  <CommandEmpty>一致するグループがありません。</CommandEmpty>
                  <CommandGroup>
                    {candidates
                      .filter((item) =>
                        `${paths.get(item.id)} ${item.id}`
                          .normalize("NFKC")
                          .toLowerCase()
                          .includes(
                            search.trim().normalize("NFKC").toLowerCase(),
                          ),
                      )
                      .map((item) => {
                        const path = paths.get(item.id) ?? item.name;
                        const duplicate = candidates.some(
                          (other) =>
                            other.id !== item.id &&
                            paths.get(other.id) === path,
                        );
                        return (
                          <CommandItem
                            key={item.id}
                            value={item.id}
                            onSelect={() => {
                              setChosen(item.id);
                              setConfirmReplace(false);
                            }}
                          >
                            <span
                              className="min-w-0 flex-1 truncate"
                              title={path}
                            >
                              {path}
                              {duplicate && ` (${item.id.slice(0, 8)})`}
                            </span>
                            {chosen === item.id && (
                              <CheckIcon aria-label="選択済み" />
                            )}
                          </CommandItem>
                        );
                      })}
                  </CommandGroup>
                </CommandList>
              </Command>
              {creating ? (
                <div className="flex flex-col gap-2 border-y py-2">
                  <label className="grid gap-1 text-xs">
                    グループ名{" "}
                    <Input
                      value={name}
                      readOnly={uncertain}
                      autoFocus
                      maxLength={200}
                      onKeyDown={(event) => {
                        if (
                          event.key === "Enter" &&
                          !event.nativeEvent.isComposing &&
                          event.keyCode !== 229
                        ) {
                          event.preventDefault();
                          void create();
                        }
                      }}
                      onChange={(event) => setName(event.target.value)}
                    />
                  </label>
                  <label className="grid gap-1 text-xs">
                    親グループ{" "}
                    <select
                      className="h-8 min-w-0 rounded border bg-background px-2"
                      value={parent}
                      disabled={uncertain}
                      onChange={(event) => setParent(event.target.value)}
                    >
                      <option value="">なし</option>
                      {candidates.map((item) => (
                        <option key={item.id} value={item.id}>
                          {paths.get(item.id)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="flex justify-end gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setCreating(false)}
                    >
                      取消
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!name.trim() || pending}
                      onClick={() => void create()}
                    >
                      グループを作成
                    </Button>
                  </div>
                  <FormApiError
                    error={error}
                    fallbackMessage={error?.message}
                  />
                  {uncertain && (
                    <p role="status" className="text-xs text-muted-foreground">
                      {screenSaveCheckMessage}
                    </p>
                  )}
                </div>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="justify-start"
                  onClick={() => setCreating(true)}
                >
                  <PlusIcon /> 新しいグループ
                </Button>
              )}
              {created && (
                <p role="status" className="text-xs">
                  グループを作成しました。所属変更を取り消してもグループは残ります。
                </p>
              )}
              <fieldset className="flex gap-3 border-t pt-2 text-xs">
                <legend className="text-muted-foreground">既存の所属</legend>
                <label className="flex items-center gap-1">
                  <input
                    type="radio"
                    name={modeId}
                    checked={!replace}
                    onChange={() => setReplace(false)}
                  />
                  追加
                </label>
                <label className="flex items-center gap-1">
                  <input
                    type="radio"
                    name={modeId}
                    checked={replace}
                    onChange={() => {
                      setReplace(true);
                      setConfirmReplace(false);
                    }}
                  />
                  置き換え
                </label>
              </fieldset>
              {replace && lost > 0 && (
                <label className="flex items-start gap-2 text-xs text-(--status-warning-fg)">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={confirmReplace}
                    onChange={(event) =>
                      setConfirmReplace(event.target.checked)
                    }
                  />
                  {edits.length}画面から既存の所属を{lost}件外すことを確認した
                </label>
              )}
              {tooMany && (
                <p role="alert" className="text-xs text-destructive">
                  所属は1画面につき40グループまでです。
                </p>
              )}
            </>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">現在 {ownerLabel}</p>
              <div className="rounded-md border">
                <ScreenOwnerOptions
                  options={members}
                  selected={owner}
                  status={memberStatus}
                  onSelect={setOwner}
                  identifySameNames
                />
              </div>
            </>
          )}
          <p className="text-xs text-muted-foreground">
            {edits.length
              ? `${edits.length}画面を変更します。`
              : "変更する画面はありません。"}
          </p>
        </fieldset>
      )}
      {!!failed.length && (
        <div role="alert" className="flex flex-col gap-1 text-xs">
          <strong>
            成功 {savedIds.length}件 / 失敗 {retryable.length}件 / 不明{" "}
            {unresolved.length}件
          </strong>
          {!!savedIds.length && (
            <details>
              <summary className="cursor-pointer">更新済みの画面ID</summary>
              <p className="max-h-28 overflow-auto">
                {savedIds
                  .map((id) => specificationCode({ id, kind: "screen" }))
                  .join("、")}
              </p>
            </details>
          )}
          <ul className="max-h-40 overflow-auto text-destructive">
            {failed.map((item) => (
              <li className="wrap-anywhere" key={item.request.request_id}>
                {specificationCode({
                  id: item.request.edits[0].id!,
                  kind: "screen",
                })}{" "}
                {item.unknown
                  ? "結果不明。保存済みの版を照合してください。"
                  : item.message}
              </li>
            ))}
          </ul>
        </div>
      )}
      {checkError && (
        <p role="alert" className="text-xs text-destructive">
          {checkError}
        </p>
      )}
      {!!unresolved.length && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => void reconcile()}
        >
          結果を照合
        </Button>
      )}
      <Button
        type="button"
        size="sm"
        disabled={
          pending ||
          (failed.length > 0 && retryable.length === 0) ||
          (!failed.length &&
            (!edits.length ||
              tooMany ||
              creating ||
              (replace && lost > 0 && !confirmReplace)))
        }
        onClick={() =>
          void run(
            failed.length
              ? retryable.map((item) => item.request)
              : edits.map((edit) => ({
                  request_id: crypto.randomUUID(),
                  edits: [edit],
                })),
            failed.length > 0,
          )
        }
      >
        {pending
          ? "処理中…"
          : failed.length
            ? "失敗した画面を再試行"
            : `${edits.length}件に適用`}
      </Button>
    </div>
  );
}
