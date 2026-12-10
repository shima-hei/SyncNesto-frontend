import {
  parseDelimitedText,
  type TableDelimiter,
} from "../../../lib/tables/tabular-text";

export const taskBatchLimit = { rows: 20, bytes: 1024 * 1024 };

export type TaskBatchRow = {
  line: number;
  title: string;
  description: string;
};

export function parseTaskBatch(
  text: string,
  delimiter: TableDelimiter,
): TaskBatchRow[] {
  const [heading, ...rows] = parseDelimitedText(
    text,
    delimiter,
    taskBatchLimit,
  );
  const headers = heading?.values.map((value) => value.trim());
  if (
    headers?.[0] !== "タスク名" ||
    (headers.length !== 1 && (headers.length !== 2 || headers[1] !== "説明"))
  )
    throw new Error(
      "1行目は「タスク名」、説明を指定する場合は「タスク名」「説明」の2列にしてください。",
    );
  if (!rows.length) throw new Error("タスクを1件以上入力してください。");
  return rows.map(({ line, values }) => {
    const [title, description = ""] = values.map((value) => value.trim());
    if (!title || title.length > 200)
      throw new Error(`${line}行目のタスク名は1〜200文字で入力してください。`);
    if (values.length > headers.length)
      throw new Error(`${line}行目に見出しのない列があります。`);
    if (description.length > 10000)
      throw new Error(`${line}行目の説明は1万文字までです。`);
    return { line, title, description };
  });
}
