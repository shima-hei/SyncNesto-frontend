"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { StatusBadge } from "@/components/shared/display/status-badge";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  changedValue,
  editChanges,
  fieldLabel,
  formatValue,
  groupChanges,
  operationLabel,
  referenceNames,
  restoreValue,
  revertChange,
  sectionLabels,
  type EditChange,
  type EditPurpose,
} from "../../lib/design-revision";
import type { Kind, Values } from "../../lib/specification";

const changeKindLabels = {
  added: "追加",
  changed: "変更",
  removed: "削除",
} as const;
const changeTones = {
  added: "success",
  changed: "info",
  removed: "danger",
} as const;

export function ChangeKindBadge({ kind }: { kind: EditChange["kind"] }) {
  return (
    <StatusBadge tone={changeTones[kind]}>{changeKindLabels[kind]}</StatusBadge>
  );
}

type Comparison = {
  purpose: EditPurpose;
  base: Values;
  current: Values;
  names: ReadonlyMap<string, string>;
  onChange: (values: Values) => void;
};
const EditComparison = createContext<Comparison | null>(null);

/** 編集中の欄から、比べる相手（今の実装または編集前）を参照できるようにする。 */
export function EditComparisonProvider({
  purpose,
  base,
  current,
  onChange,
  children,
}: {
  purpose: EditPurpose | null;
  base: Values | undefined;
  current: Values;
  onChange: (values: Values) => void;
  children: ReactNode;
}) {
  const names = useMemo(() => referenceNames(base?.content), [base]);
  return (
    <EditComparison
      value={
        purpose && base ? { purpose, base, current, names, onChange } : null
      }
    >
      {children}
    </EditComparison>
  );
}

const comparedLabel = (purpose: EditPurpose) =>
  purpose === "revision" ? "今の実装" : "編集前";
const noteTone = (purpose: EditPurpose) =>
  purpose === "revision"
    ? "bg-[var(--status-changed-bg)] text-[var(--status-changed-fg)]"
    : "bg-muted text-foreground";

/** 値を変えた欄の下に、比べる相手の内容と、この欄だけを戻す操作を出す。 */
export function ChangedValueNote({ path }: { path?: string }) {
  const comparison = useContext(EditComparison);
  if (!comparison || !path) return null;
  const { purpose, base, current, names, onChange } = comparison;
  const changed = changedValue(base, current, path);
  if (!changed) return null;
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-sm px-2 py-1 text-xs",
        noteTone(purpose),
      )}
    >
      <span className="shrink-0 font-semibold">{comparedLabel(purpose)}</span>
      <span className="max-h-40 min-w-0 flex-1 overflow-auto whitespace-pre-wrap wrap-anywhere">
        {formatValue(path.split("/").at(-1)!, changed.before, names)}
      </span>
      <button
        type="button"
        className="shrink-0 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
        onClick={() => onChange(restoreValue(base, current, path))}
      >
        この項目を戻す
      </button>
    </div>
  );
}

/** どちらの目的で編集しているかと、変えた項目の一覧を示す。 */
export function RevisionEditBand({
  kind,
  purpose,
  planned,
  implementedVersion,
  base,
  current,
  onSwitch,
  onChange,
}: {
  kind: Kind;
  purpose: EditPurpose;
  planned: boolean;
  implementedVersion?: number | null;
  base: Values | undefined;
  current: Values;
  onSwitch: (purpose: EditPurpose) => void;
  onChange: (values: Values) => void;
}) {
  const changes = useMemo(
    () => (base ? groupChanges(editChanges(base, current)) : []),
    [base, current],
  );
  const revision = purpose === "revision";
  return (
    <section
      aria-label="編集の種類"
      className={cn(
        "rounded-sm border-l-4 text-sm",
        noteTone(purpose),
        revision
          ? "border-l-[var(--status-changed-fg)]"
          : "border-l-muted-foreground",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
        <strong className="font-semibold">
          {revision ? "改修案を編集中" : "記載を編集中"}
        </strong>
        <span className="min-w-0 flex-1 basis-60">
          {revision
            ? `これから変える内容を書きます。今の実装（版${implementedVersion}）は変わりません。`
            : "今動いている内容の書き方を直します。「実装済み」のままです。"}
        </span>
        {!planned && (
          <button
            type="button"
            className="underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
            onClick={() => onSwitch(revision ? "wording" : "revision")}
          >
            {revision ? "記載の編集に切り替える" : "改修に切り替える"}
          </button>
        )}
      </div>
      {!!changes.length && (
        <details className="border-t border-current/15 px-3 py-1.5">
          <summary className="cursor-pointer text-xs">
            {revision ? "今の実装から変わる項目" : "編集前から変えた項目"}{" "}
            {changes.length}件
          </summary>
          <ul className="mt-1 max-h-60 divide-y divide-current/10 overflow-auto text-xs">
            {changes.map((group) => {
              const label = editChangeLabel(kind, group);
              const kinds = new Set(group.map((change) => change.kind));
              return (
                <li
                  key={`${group[0].section}/${group[0].item}`}
                  className="flex flex-wrap items-center gap-2 py-1.5"
                >
                  <ChangeKindBadge
                    kind={kinds.size === 1 ? group[0].kind : "changed"}
                  />
                  <span className="min-w-0 flex-1 wrap-anywhere">{label}</span>
                  <button
                    type="button"
                    className="shrink-0 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
                    aria-label={`${label}を戻す`}
                    onClick={() => {
                      if (base)
                        onChange(
                          group.reduce(
                            (values, change) =>
                              revertChange(base, values, change),
                            current,
                          ),
                        );
                    }}
                  >
                    この項目を戻す
                  </button>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </section>
  );
}

function editChangeLabel(kind: Kind, [change, ...rest]: EditChange[]) {
  const { section, item, name, keys } = change;
  if (section === "basic")
    return item === "title"
      ? { screen: "画面名", api: "API名", database: "テーブル名" }[kind]
      : fieldLabel(item);
  if (section === "operation") return operationLabel(item, name);
  if (change.group !== undefined)
    return `見本「${name}」の${[change, ...rest]
      .map((entry) => sectionLabels[entry.section])
      .join("・")}`;
  const changed = [...new Set(keys.map(fieldLabel))].join("・");
  return `${sectionLabels[section]}${name && `「${name}」`}${changed && `の${changed}`}`;
}

/** 記載の編集でも実物が変わったとみられるときに、保存の種類を確かめる。 */
export function WordingConfirmDialog({
  kind,
  concerns,
  onClose,
  onSave,
}: {
  kind: Kind;
  concerns: string[] | null;
  onClose: () => void;
  onSave: (purpose: EditPurpose) => void;
}) {
  const target = { screen: "画面", api: "API", database: "テーブル" }[kind];
  return (
    <AlertDialog
      open={Boolean(concerns)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent className="data-[size=default]:sm:max-w-xl">
        <AlertDialogHeader>
          <AlertDialogTitle>実際の{target}も変わりますか？</AlertDialogTitle>
          <AlertDialogDescription>
            変わる場合は、実装するまで「改修予定」として残ります。
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="max-h-48 list-disc space-y-1 overflow-auto pl-5 text-sm wrap-anywhere">
          {concerns?.slice(0, 5).map((concern) => (
            <li key={concern}>{concern}</li>
          ))}
          {concerns && concerns.length > 5 && (
            <li>ほか{concerns.length - 5}件</li>
          )}
        </ul>
        <AlertDialogFooter>
          <AlertDialogCancel variant="ghost">キャンセル</AlertDialogCancel>
          <Button variant="outline" onClick={() => onSave("wording")}>
            変わらない（記載だけ直す）
          </Button>
          <Button variant="outline" onClick={() => onSave("revision")}>
            変わる（改修案にする）
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
