import type { TestCaseRead, TestCaseUpdate } from "@/lib/api/generated/model";
import { caseStatusByKey } from "./case-status";

export type CaseAttempt = {
  before: TestCaseRead;
  data: TestCaseUpdate;
  nextId?: string;
  inlineLabel?: string;
};

export type CaseConflict = {
  before: TestCaseRead;
  latest: TestCaseRead;
  input?: TestCaseUpdate;
  inline: boolean;
  reconciled?: boolean;
  updated?: boolean;
};

// 実行結果を比較する単位は設計書内のケース。設計書自体の版とは別に照合する。
export function isNewerCase(before: TestCaseRead, latest: TestCaseRead) {
  return (
    !!latest &&
    before.id === latest.id &&
    before.design_id === latest.design_id &&
    Number.isSafeInteger(latest.version) &&
    latest.version > before.version &&
    Object.hasOwn(caseStatusByKey, latest.status)
  );
}

export function compareCaseResults({ before, input, latest }: CaseConflict) {
  if (
    !input ||
    input.version !== before.version ||
    !isNewerCase(before, latest)
  )
    return;
  const field = (label: string, display: (row: TestCaseUpdate) => string) => ({
    label,
    before: display(before),
    input: display(input),
    latest: display(latest),
  });
  return {
    beforeVersion: before.version,
    latestVersion: latest.version,
    fields: [
      field("実行状態", (row) => caseStatusByKey[row.status].label),
      field("実際の結果", (row) => row.actual_result || "記録なし"),
      field("ケースの備考", (row) => row.notes || "記録なし"),
    ],
  };
}
