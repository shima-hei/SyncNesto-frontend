"use client";

import { useId, useRef, useState } from "react";
import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  MutationFeedback,
  mutationFailure,
} from "@/components/shared/forms/mutation-feedback";
import type { CollectionRead, DesignNode } from "@/lib/api/generated/model";
import { specificationCode } from "../../lib/specification";
import { readMemberships, updateMemberships } from "../../lib/workspace";
import {
  changedMembershipMessage,
  hasUnconfirmedMembershipRemoval,
} from "../../lib/design-memberships";
import { DesignBulkTargets } from "./design-bulk-targets";

type Mode = "add" | "replace";
type Row = Pick<DesignNode, "id" | "title" | "version" | "group_ids" | "kind">;
type Outcome = {
  row: Row;
  desired: string[];
  status: "saved" | "failed" | "unknown";
  note?: string;
};
const same = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length && left.every((id) => right.includes(id));

export function DesignBulkGroups({
  projectId,
  rows,
  groups,
  refresh,
}: {
  projectId: number;
  rows: Row[];
  groups: CollectionRead[];
  refresh: () => Promise<unknown>;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [targets, setTargets] = useState<Row[]>([]);
  const [group, setGroup] = useState("");
  const [mode, setMode] = useState<Mode>("add");
  const [confirmedRemoval, setConfirmedRemoval] = useState(false);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const removals =
    mode === "replace" && group
      ? targets.reduce(
          (count, row) =>
            count + (row.group_ids ?? []).filter((id) => id !== group).length,
          0,
        )
      : 0;

  async function execute(input: Row[], reload: boolean) {
    if (
      busy.current ||
      !group ||
      !input.length ||
      (removals > 0 && !confirmedRemoval)
    )
      return;
    busy.current = true;
    setPending(true);
    setDone(0);
    setTotal(input.length);
    const approvedMemberships = new Map(
      targets.map((row) => [row.id, row.group_ids ?? []]),
    );

    try {
      for (const original of input) {
        let row = original;
        let desired = [group];
        let writeStarted = false;
        let status: Outcome["status"] = "saved";
        let note: string | undefined;
        try {
          if (reload) {
            const current = await readMemberships(projectId, row.id);
            row = { ...row, ...current };
          }
          desired =
            mode === "add"
              ? [...new Set([...(row.group_ids ?? []), group])]
              : [group];
          const addsUnconfirmedRemoval =
            reload &&
            mode === "replace" &&
            hasUnconfirmedMembershipRemoval(
              row.group_ids ?? [],
              approvedMemberships.get(row.id) ?? [],
              group,
            );
          if (addsUnconfirmedRemoval) {
            status = "failed";
            note = changedMembershipMessage;
          } else if (!same(row.group_ids ?? [], desired)) {
            writeStarted = true;
            await updateMemberships(projectId, row.id, {
              version: row.version,
              group_ids: desired,
            });
          }
        } catch (error) {
          const failure = mutationFailure(error);
          status = failure === "unknown" && writeStarted ? "unknown" : "failed";
          note =
            status === "unknown"
              ? "現在の所属を照合してください。"
              : failure === "conflict"
                ? "所属が更新されています。再試行前に最新版を読み込みます。"
                : "所属の更新に失敗しました。";
        }
        setOutcomes((current) => [
          ...current.filter((item) => item.row.id !== row.id),
          { row, desired, status, note },
        ]);
        setDone((current) => current + 1);
      }
      await refresh();
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function verifyUnknown() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    try {
      for (const item of outcomes.filter((item) => item.status === "unknown")) {
        try {
          const current = await readMemberships(projectId, item.row.id);
          const applied =
            current.version > item.row.version &&
            same(current.group_ids, item.desired);
          const unchanged =
            current.version === item.row.version &&
            same(current.group_ids, item.row.group_ids ?? []);
          if (applied || unchanged) {
            setOutcomes((previous) =>
              previous.map((outcome) =>
                outcome.row.id === item.row.id
                  ? {
                      ...outcome,
                      status: applied ? "saved" : "failed",
                      note: applied
                        ? "現在の所属で確認済み"
                        : "保存前の所属を確認しました。再試行できます。",
                    }
                  : outcome,
              ),
            );
          }
        } catch {
          // 読み取りに失敗した行は結果不明のまま保持する。
        }
      }
      await refresh();
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const failed = outcomes.filter((item) => item.status === "failed");
  const unknown = outcomes.filter((item) => item.status === "unknown");
  const saved = outcomes.length - failed.length - unknown.length;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (busy.current) return;
        setOpen(next);
        if (next) {
          setTargets(rows);
          setGroup("");
          setMode("add");
          setConfirmedRemoval(false);
          setOutcomes([]);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          hidden={!open && !rows.length}
          disabled={!open && (!rows.length || !groups.length)}
        >
          グループ変更
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-labelledby={`${id}-title`}
        className="grid w-80 max-w-[calc(100vw-1.5rem)] gap-2"
      >
        <div className="flex items-center justify-between gap-2">
          <PopoverTitle id={`${id}-title`}>
            {targets.length}件の所属を変更
          </PopoverTitle>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={pending}
            aria-label="閉じる"
            onClick={() => setOpen(false)}
          >
            <XIcon />
          </Button>
        </div>
        <DesignBulkTargets rows={targets} />
        <div className="grid gap-1 text-xs">
          <label htmlFor={`${id}-group`}>グループ</label>
          <select
            id={`${id}-group`}
            className="h-8 rounded border bg-background px-2 text-sm"
            value={group}
            disabled={pending || outcomes.length > 0}
            onChange={(event) => {
              setGroup(event.target.value);
              setConfirmedRemoval(false);
            }}
          >
            <option value="">選択してください</option>
            {groups.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1 text-xs">
          <label htmlFor={`${id}-mode`}>変更方法</label>
          <select
            id={`${id}-mode`}
            className="h-8 rounded border bg-background px-2 text-sm"
            value={mode}
            disabled={pending || outcomes.length > 0}
            onChange={(event) => {
              setMode(event.target.value === "replace" ? "replace" : "add");
              setConfirmedRemoval(false);
            }}
          >
            <option value="add">現在の所属に追加</option>
            <option value="replace">選択したグループに置き換え</option>
          </select>
        </div>
        {removals > 0 && !outcomes.length && (
          <label className="flex items-start gap-2 text-xs text-(--status-warning-fg)">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={confirmedRemoval}
              disabled={pending}
              onChange={(event) => setConfirmedRemoval(event.target.checked)}
            />
            既存の所属を{removals}件外すことを確認した
          </label>
        )}
        {pending && (
          <MutationFeedback
            state="pending"
            label={total ? `${done}/${total}件を処理` : "照合中"}
          />
        )}
        {outcomes.length > 0 && (
          <>
            <p role="status" className="text-xs">
              成功 {saved}件 · 失敗 {failed.length}件 · 不明 {unknown.length}件
            </p>
            <ul className="max-h-36 space-y-1 overflow-auto text-xs">
              {outcomes
                .filter((item) => item.status !== "saved")
                .map((item) => (
                  <li key={item.row.id}>
                    {specificationCode(item.row)} · {item.note}
                  </li>
                ))}
            </ul>
          </>
        )}
        <div className="flex flex-wrap justify-end gap-1">
          {!outcomes.length && (
            <Button
              type="button"
              size="sm"
              disabled={
                !group || pending || (removals > 0 && !confirmedRemoval)
              }
              onClick={() => void execute(targets, false)}
            >
              適用
            </Button>
          )}
          {!!failed.length && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() =>
                void execute(
                  failed.map((item) => item.row),
                  true,
                )
              }
            >
              失敗した行を再試行
            </Button>
          )}
          {!!unknown.length && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => void verifyUnknown()}
            >
              結果を照合
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
