import Link from "next/link";

import { StatusIndicator } from "@/components/shared/display/status-badge";
import { UserDisplay } from "@/components/shared/display/user-avatar";
import type { QaItemRead } from "@/lib/api/generated/model";
import { formatDateTime } from "@/lib/format/date";

import {
  QA_STATUS_LABELS,
  QA_STATUS_TONES,
  QA_VISIBILITY_LABELS,
} from "../../lib/qa";
import { QaDueDate } from "./qa-due-date";

// 一覧の右ペインと詳細ページで共通の属性表示。
export function QaAttributes({
  projectId,
  item,
}: {
  projectId: number;
  item: QaItemRead;
}) {
  const rows: [string, React.ReactNode][] = [
    [
      "状態",
      <StatusIndicator key="status" tone={QA_STATUS_TONES[item.status]}>
        {QA_STATUS_LABELS[item.status]}
      </StatusIndicator>,
    ],
    ["回答者", <UserDisplay key="answerer" name={item.answerer?.name} />],
    [
      "質問者",
      <UserDisplay
        key="asker"
        name={item.asker?.name}
        emptyLabel="質問者不明"
      />,
    ],
    ["回答希望日", <QaDueDate key="due" item={item} />],
    ["分類", item.category?.name ?? "分類なし"],
    ["公開範囲", QA_VISIBILITY_LABELS[item.visibility]],
  ];
  if (item.requirement_document_id) {
    rows.push([
      "要件定義書",
      item.requirement_document ? (
        <Link
          key="document"
          className="font-medium text-primary underline-offset-4 hover:underline"
          href={`/projects/joined/${projectId}/requirements/${item.requirement_document.id}`}
        >
          {item.requirement_document.title}
        </Link>
      ) : (
        "ごみ箱にある要件定義書"
      ),
    ]);
    rows.push([
      "承認前の解決",
      item.blocks_approval ? (
        <StatusIndicator key="blocks" tone="warning">
          必要
        </StatusIndicator>
      ) : (
        "不要"
      ),
    ]);
  }
  if (item.impact_scope) rows.push(["影響範囲", item.impact_scope]);
  // 未決事項から移行したQ&Aは、元の未決事項コードを残す（OI-002）。
  if (item.legacy_open_issue_code)
    rows.push(["移行元の未決事項", item.legacy_open_issue_code]);
  rows.push(["更新日時", formatDateTime(item.updated_at)]);
  return (
    // 文字を拡大して幅が足りないときは、項目名の下に値を置く。
    <div className="@container min-w-0">
      <dl className="grid grid-cols-1 gap-2 text-sm">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="grid min-w-0 grid-cols-1 gap-x-4 @[17rem]:grid-cols-[6rem_minmax(0,1fr)]"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 [overflow-wrap:anywhere] whitespace-pre-wrap">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
