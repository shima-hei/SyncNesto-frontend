import type {
  WireframeArtboard,
  WireframeComponent,
} from "@/lib/api/generated/model";
import {
  alignInOrder,
  collapseSpaces,
  isCrowded,
  type LayoutMark,
} from "./html-diff";

type Names = ReadonlyMap<string, string>;
type Part = {
  item: WireframeComponent;
  kind: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

/** 部品のIDと、表のセル（`部品ID/行/列`）ごとの枠。 */
export type WireframeMarks = {
  parts: Map<string, LayoutMark>;
  cells: Map<string, LayoutMark>;
};

/** 名前が画面に出ない部品。変わっても枠を付けない。 */
const unnamedKinds = new Set(["container", "table", "divider"]);

const distance = (a: Part, b: Part) =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const table = (part: Part) => part.item.table_rows ?? [];
const sameTable = (a: Part, b: Part) =>
  JSON.stringify(table(a)) === JSON.stringify(table(b));

/** 2つの範囲が重なる割合。 */
function overlap(a: Part, b: Part) {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (width <= 0 || height <= 0) return 0;
  const shared = width * height;
  return shared / (a.width * a.height + b.width * b.height - shared);
}

/** 文言の近さ。日本語は1文字、英数字は1語を単位に比べる。 */
function similarity(a: string, b: string) {
  const units = (value: string) =>
    new Set(value.match(/[a-z0-9]+|[^\sa-z0-9]/gi) ?? []);
  const left = units(a);
  const right = units(b);
  let shared = 0;
  for (const unit of left) if (right.has(unit)) shared++;
  return left.size + right.size ? (2 * shared) / (left.size + right.size) : 0;
}

/** 画面に見える部品を、入れ物の中の位置も足した絶対位置で並べる。 */
function visibleParts(board: WireframeArtboard, names: Names): Part[] {
  const components = board.components ?? [];
  const byId = new Map(components.map((item) => [item.id, item]));
  const hidden = (item: WireframeComponent, depth = 0): boolean =>
    Boolean(
      item.hidden ||
      (item.parent_id &&
        depth < 20 &&
        byId.has(item.parent_id) &&
        hidden(byId.get(item.parent_id)!, depth + 1)),
    );
  const position = (item: WireframeComponent, depth = 0): [number, number] => {
    const parent = item.parent_id ? byId.get(item.parent_id) : undefined;
    if (!parent || depth >= 20) return [item.x ?? 0, item.y ?? 0];
    const [x, y] = position(parent, depth + 1);
    if ((parent.layout ?? "free") === "free")
      return [x + (item.x ?? 0), y + (item.y ?? 0)];
    // 自動で並ぶ入れ物では座標を使わないため、並び順を位置とみなす。
    const index = components
      .filter((other) => other.parent_id === parent.id)
      .indexOf(item);
    return parent.layout === "horizontal"
      ? [x + index * 40, y]
      : [x, y + index * 40];
  };
  return components
    .filter((item) => !hidden(item))
    .map((item) => {
      const [x, y] = position(item);
      return {
        item,
        kind: item.kind ?? "text",
        text: collapseSpaces(
          (item.field_id && names.get(item.field_id)) || item.name || "",
        ),
        x,
        y,
        width: item.width ?? 160,
        height: item.height ?? 40,
      };
    })
    .sort((a, b) => a.y - b.y || a.x - b.x);
}

/**
 * 同じ部品を対応付ける。まとめて書き直した版ではIDが付け直されるため、
 * 種類・文言・位置で確かめ、IDは同点のときの手がかりにだけ使う。
 */
function matchParts(before: Part[], after: Part[]) {
  const pairs = new Map<Part, Part>();
  const used = new Set<Part>();
  const join = (a: Part, b: Part) => {
    pairs.set(a, b);
    used.add(b);
  };
  const same = (a: Part, b: Part) => a.kind === b.kind && a.text === b.text;
  const sameId = (a: Part, b: Part) =>
    Boolean(a.item.id) && a.item.id === b.item.id;
  const best = (score: (a: Part, b: Part) => number) => {
    const rest = after.filter((part) => !used.has(part));
    const candidates = before
      .filter((part) => !pairs.has(part))
      .flatMap((a) => rest.map((b) => ({ a, b, score: score(a, b) })))
      .filter((entry) => entry.score > 0)
      .sort((left, right) => right.score - left.score);
    for (const { a, b } of candidates)
      if (!pairs.has(a) && !used.has(b)) join(a, b);
  };
  for (const [i, j] of alignInOrder(before, after, (a, b) =>
    same(a, b) ? 1 + 0.1 / (1 + distance(a, b)) + (sameId(a, b) ? 0.05 : 0) : 0,
  ))
    join(before[i], after[j]);
  best((a, b) => (same(a, b) ? 1 / (1 + distance(a, b)) : 0));
  best((a, b) => {
    if (a.kind !== b.kind) return 0;
    const near = similarity(a.text, b.text);
    const shared = overlap(a, b);
    const id = Number(sameId(a, b));
    const linked =
      (a.item.field_id && a.item.field_id === b.item.field_id) ||
      (a.item.event_id && a.item.event_id === b.item.event_id);
    if (linked && id) return 4;
    if (near >= 0.5) return 2 + near + shared + id;
    return shared >= 0.5 || distance(a, b) === 0 ? 1 + shared + near + id : 0;
  });
  // 名前が変わり、同じ行か列の中で押し出された部品。
  best((a, b) =>
    sameId(a, b) &&
    a.kind === b.kind &&
    a.kind !== "container" &&
    (Math.abs(a.y - b.y) < a.height / 2 || Math.abs(a.x - b.x) < a.width / 2)
      ? 1
      : 0,
  );
  return { pairs, used };
}

/** 表は、増えた・消えた列と行、文言が変わったセルまで絞る。 */
function markCells(
  a: Part,
  b: Part,
  before: WireframeMarks,
  after: WireframeMarks,
) {
  const old = table(a);
  const next = table(b);
  const equal = (x: string, y: string) => (x === y ? 1 : 0);
  const align = (x: string[], y: string[]): [number, number][] =>
    x.length === y.length
      ? x.map((_, index) => [index, index])
      : alignInOrder(x, y, equal);
  const columns = align(old[0] ?? [], next[0] ?? []);
  const rows = align(
    old.map((row) => row[0] ?? ""),
    next.map((row) => row[0] ?? ""),
  );
  const mark = (
    source: string[][],
    other: string[][],
    id: string | undefined,
    rowMap: Map<number, number>,
    columnMap: Map<number, number>,
    missing: LayoutMark,
    target: WireframeMarks,
  ) =>
    source.forEach((row, i) =>
      row.forEach((value, k) => {
        const otherRow = rowMap.get(i);
        const otherColumn = columnMap.get(k);
        if (otherRow === undefined || otherColumn === undefined)
          target.cells.set(`${id}/${i}/${k}`, missing);
        else if ((other[otherRow]?.[otherColumn] ?? "") !== value)
          target.cells.set(`${id}/${i}/${k}`, "changed");
      }),
    );
  const flip = (pairs: [number, number][]) =>
    new Map(pairs.map(([i, j]) => [j, i]));
  mark(
    old,
    next,
    a.item.id,
    new Map(rows),
    new Map(columns),
    "removed",
    before,
  );
  mark(next, old, b.item.id, flip(rows), flip(columns), "added", after);
}

/** 隣との上下・左右が入れ替わった部品と、単独で大きく離れた部品を選ぶ。 */
function movedPairs(pairs: [Part, Part][]) {
  /** aから見たbの向き。1:下 2:上 3:右 4:左 */
  const direction = (a: Part, b: Part) => {
    const columns = a.x < b.x + b.width && b.x < a.x + a.width;
    const rows = a.y < b.y + b.height && b.y < a.y + a.height;
    if (columns === rows) return 0;
    return columns ? (a.y < b.y ? 1 : 2) : a.x < b.x ? 3 : 4;
  };
  const opposite = [0, 2, 1, 4, 3];
  const crossed = pairs.map(() => new Set<number>());
  pairs.forEach(([a, b], i) => {
    for (let j = i + 1; j < pairs.length; j++) {
      const old = direction(a, pairs[j][0]);
      if (!old || direction(b, pairs[j][1]) !== opposite[old]) continue;
      crossed[i].add(j);
      crossed[j].add(i);
    }
  });
  const moved = new Set<number>();
  // 入れ替わりが最も多い部品から順に動いたとみなし、動かなかった相手を残す。
  for (;;) {
    let top = -1;
    crossed.forEach((others, i) => {
      if (!others.size) return;
      const more = top < 0 ? 1 : others.size - crossed[top].size;
      if (
        more > 0 ||
        (more === 0 && distance(...pairs[i]) > distance(...pairs[top]))
      )
        top = i;
    });
    if (top < 0) break;
    moved.add(top);
    for (const other of crossed[top]) crossed[other].delete(top);
    crossed[top].clear();
  }
  const shift = ([a, b]: [Part, Part]) => `${b.x - a.x},${b.y - a.y}`;
  const together = new Map<string, number>();
  for (const pair of pairs)
    together.set(shift(pair), (together.get(shift(pair)) ?? 0) + 1);
  pairs.forEach((pair, i) => {
    if (
      together.get(shift(pair)) === 1 &&
      distance(...pair) > 2 * Math.max(pair[0].width, pair[0].height)
    )
      moved.add(i);
  });
  return moved;
}

/** 2つのワイヤーフレームを比べ、部品と表のセルに付ける枠を返す。 */
export function diffWireframes(
  before: WireframeArtboard,
  after: WireframeArtboard,
  beforeNames: Names = new Map(),
  afterNames: Names = new Map(),
) {
  const old = visibleParts(before, beforeNames);
  const next = visibleParts(after, afterNames);
  const { pairs, used } = matchParts(old, next);
  const left: WireframeMarks = { parts: new Map(), cells: new Map() };
  const right: WireframeMarks = { parts: new Map(), cells: new Map() };
  const set = (side: WireframeMarks, part: Part, mark: LayoutMark) => {
    if (part.item.id) side.parts.set(part.item.id, mark);
  };
  const kinds: LayoutMark[] = [];
  for (const part of old)
    if (!pairs.has(part)) {
      set(left, part, "removed");
      kinds.push("removed");
    }
  for (const part of next)
    if (!used.has(part)) {
      set(right, part, "added");
      kinds.push("added");
    }
  const entries = [...pairs];
  const moved = movedPairs(entries);
  let shifted = 0;
  entries.forEach(([a, b], index) => {
    if (!sameTable(a, b)) {
      kinds.push("changed");
      if (table(a).length && table(b).length) markCells(a, b, left, right);
      else {
        set(left, a, "changed");
        set(right, b, "changed");
      }
    } else if (a.text !== b.text && !unnamedKinds.has(a.kind)) {
      set(left, a, "changed");
      set(right, b, "changed");
      kinds.push("changed");
    } else if (moved.has(index) && distance(a, b) > 0) {
      set(left, a, "moved");
      set(right, b, "moved");
      kinds.push("moved");
    } else if (
      distance(a, b) > 0 ||
      a.width !== b.width ||
      a.height !== b.height
    )
      shifted++;
  });
  const crowded = isCrowded(kinds.length, Math.max(old.length, next.length));
  const none = (): WireframeMarks => ({ parts: new Map(), cells: new Map() });
  return {
    before: crowded ? none() : left,
    after: crowded ? none() : right,
    marks: new Set(crowded ? [] : kinds),
    count: kinds.length,
    shifted,
    crowded,
  };
}
