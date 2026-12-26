import {
  parseDelimitedText,
  type TableDelimiter,
} from "../../../lib/tables/tabular-text";

export const taskBatchLimit = { rows: 20, bytes: 1024 * 1024 };

export type TaskBatchRow = {
  line: number;
  title: string;
  description: string;
  duplicateOf?: number;
};

export function planTaskBatch(text: string, delimiter: TableDelimiter) {
  const [heading, ...rows] = parseDelimitedText(
    text,
    delimiter,
    taskBatchLimit,
  );
  const headers = heading?.values.map((value) => value.trim()) ?? [];
  const titleIndex = headers.indexOf("タスク名");
  const descriptionIndex = headers.indexOf("説明");
  if (
    titleIndex < 0 ||
    (headers.length !== 1 && (headers.length !== 2 || descriptionIndex < 0))
  )
    throw new Error(
      "1行目は「タスク名」、説明を指定する場合は「タスク名」「説明」の2列にしてください。",
    );
  if (!rows.length) throw new Error("タスクを1件以上入力してください。");
  const firstLine = new Map<string, number>();
  const tasks = rows.map(({ line, values }): TaskBatchRow => {
    const title = values[titleIndex]?.trim();
    const description = values[descriptionIndex]?.trim() ?? "";
    if (!title || title.length > 200)
      throw new Error(`${line}行目のタスク名は1〜200文字で入力してください。`);
    if (values.length > headers.length)
      throw new Error(`${line}行目に見出しのない列があります。`);
    if (description.length > 10000)
      throw new Error(`${line}行目の説明は1万文字までです。`);
    const key = JSON.stringify([title, description]);
    const duplicateOf = firstLine.get(key);
    if (duplicateOf !== undefined)
      return { line, title, description, duplicateOf };
    firstLine.set(key, line);
    return { line, title, description };
  });
  return { headers, tasks };
}
