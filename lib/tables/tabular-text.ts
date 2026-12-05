export function toTsv(rows: readonly (readonly { value: string }[])[]) {
  return rows
    .map((row) =>
      row
        .map(({ value }) =>
          /[\t\r\n"]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value,
        )
        .join("\t"),
    )
    .join("\n");
}

// 一覧のコピーでは、セルの文字列を表計算で式として実行しない。
export function toSpreadsheetTsv(
  rows: readonly (readonly (string | number | null | undefined)[])[],
) {
  return toTsv(
    rows.map((row) =>
      row.map((cell) => {
        const value = String(cell ?? "");
        return {
          value:
            typeof cell === "string" &&
            /^[\s\uFEFF]*[=+@＝＋＠－-]/u.test(value)
              ? `'${value}`
              : value,
        };
      }),
    ),
  );
}

export type TableDelimiter = "," | "\t";
export type TableTextRow = { line: number; values: string[] };

export function parseDelimitedText(
  input: string,
  delimiter: TableDelimiter,
  limit: { rows: number; bytes: number },
  trimTrailing = true,
): TableTextRow[] {
  if (new TextEncoder().encode(input).byteLength > limit.bytes)
    throw new Error(
      `取り込めるデータは${limit.bytes / (1024 * 1024)} MiBまでです。`,
    );
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u.test(input))
    throw new Error("使用できない制御文字が含まれています。");
  const text = input.replace(/^\uFEFF/, "");
  const rows: TableTextRow[] = [];
  let values: string[] = [];
  let field = "";
  let state: "start" | "plain" | "quote" | "closed" = "start";
  let line = 1;
  let firstLine = 1;
  const pushField = () => {
    values.push(field);
    state = "start";
    field = "";
    if (values.length > 100)
      throw new Error(`${firstLine}行目の列数が100を超えています。`);
  };
  const pushRow = () => {
    pushField();
    if (!trimTrailing || values.length !== 1 || values[0] !== "")
      rows.push({ line: firstLine, values });
    values = [];
    if (rows.length > limit.rows + 1)
      throw new Error(`一度に取り込めるデータは${limit.rows}行までです。`);
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (state === "quote") {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') state = "closed";
      else {
        field += c;
        if (c === "\n" || (c === "\r" && text[i + 1] !== "\n")) line++;
      }
    } else if (c === delimiter) {
      pushField();
    } else if (c === "\r" || c === "\n") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      pushRow();
      firstLine = ++line;
    } else if (c === '"' && state === "start") {
      state = "quote";
    } else {
      if (state === "closed" || c === '"')
        throw new Error(`${line}行目の引用符を確認してください。`);
      field += c;
      state = "plain";
    }
  }
  if (state === "quote")
    throw new Error(`${firstLine}行目の引用符が閉じていません。`);
  if (state !== "start" || values.length || (!trimTrailing && !text)) pushRow();
  if (trimTrailing)
    while (rows.at(-1)?.values.every((value) => !value.trim())) rows.pop();
  return rows;
}
