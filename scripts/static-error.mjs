import { copyFile, stat } from "node:fs/promises";

// Next.js の静的フォールバックだけを置換する。出力先が変わった場合はビルドで検知する。
const target = new URL("../.next/server/pages/500.html", import.meta.url);
await stat(target);
await copyFile(new URL("./500.html", import.meta.url), target);
