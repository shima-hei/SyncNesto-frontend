// Q&AのExcel・CSV出力とCSV取り込み（QA-009）で使う、画面に依存しない処理。

export type QaExportFormat = "xlsx" | "csv";

export const QA_EXPORT_FORMATS: readonly {
  value: QaExportFormat;
  label: string;
}[] = [
  { value: "xlsx", label: "Excel（.xlsx）" },
  { value: "csv", label: "CSV（.csv）" },
];

/** 取り込めるCSVの上限。APIの上限（200万文字）より先に画面で止める。 */
export const QA_IMPORT_MAX_BYTES = 2_000_000;

/** 出力ファイル名。例：qa-PRJ-1-20261220.xlsx */
export function qaExportFilename(
  label: string,
  format: QaExportFormat,
  today: Date = new Date(),
) {
  const date = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("");
  const safe = label.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "");
  return `qa-${safe ? `${safe}-` : ""}${date}.${format}`;
}

/**
 * CSVの文字コードを判定して文字列にする。UTF-8（BOMの有無を問わない）を優先し、
 * 読めない場合はExcelが日本語環境で保存するShift_JISとして読む。
 */
export function decodeQaCsv(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("shift_jis").decode(buffer);
  }
}

/** プレビューの結果から、確定ボタンの文言と登録方法を決める。 */
export function qaImportPlan(valid: number, invalid: number) {
  if (valid === 0) return { canCommit: false, onError: "abort" as const };
  // 誤りがなければ、確定までに状況が変わった場合に備えて全件か0件かにする。
  return {
    canCommit: true,
    onError: invalid > 0 ? ("skip" as const) : ("abort" as const),
  };
}
