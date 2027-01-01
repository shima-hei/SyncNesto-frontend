/** 画面に付ける枠の種類。movedはワイヤーフレームだけで使う。 */
export type LayoutMark = "added" | "changed" | "removed" | "moved";

export type HtmlNode<T = unknown> = {
  tag: string;
  attributes: readonly (readonly [string, string])[];
  /** 子要素を除いた、この要素だけの文言。 */
  text: string;
  children: HtmlNode<T>[];
  source?: T;
};

/** 重みの合計が最大になるように、順番を保って2つの並びを対応付ける。 */
export function alignInOrder<T>(
  before: readonly T[],
  after: readonly T[],
  score: (before: T, after: T) => number,
): [number, number][] {
  const width = after.length + 1;
  const table = new Float64Array((before.length + 1) * width);
  for (let i = before.length - 1; i >= 0; i--)
    for (let j = after.length - 1; j >= 0; j--) {
      const value = score(before[i], after[j]);
      table[i * width + j] = Math.max(
        table[(i + 1) * width + j],
        table[i * width + j + 1],
        value ? table[(i + 1) * width + j + 1] + value : 0,
      );
    }
  const pairs: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < before.length && j < after.length) {
    const value = score(before[i], after[j]);
    if (
      value &&
      table[i * width + j] === table[(i + 1) * width + j + 1] + value
    )
      pairs.push([i++, j++]);
    else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) i++;
    else j++;
  }
  return pairs;
}

export const collapseSpaces = (value: string) =>
  value.replace(/\s+/g, " ").trim();

/** 枠が多すぎて場所を示せないと判断する割合と、その判定を始める枠の数。 */
const crowdedRatio = 0.2;
const crowdedMinimum = 12;

/** 一定の割合を超えたら、枠を付けず左右の比較だけにする。 */
export const isCrowded = (marked: number, total: number) =>
  marked >= crowdedMinimum && marked > total * crowdedRatio;

/** 2つの見本を要素の木として比べ、増えた・消えた・変わった要素を返す。 */
export function diffHtml<T>(before: HtmlNode<T>, after: HtmlNode<T>) {
  const marks = new Map<HtmlNode<T>, LayoutMark>();
  let styleOnly = false;

  const attributes = (node: HtmlNode<T>) =>
    node.attributes
      .map(([name, value]) => `${name}=${collapseSpaces(value)}`)
      .sort()
      .join("|");
  const attribute = (node: HtmlNode<T>, name: string) =>
    node.attributes.find(([key]) => key === name)?.[1] ?? "";
  const signatures = new WeakMap<HtmlNode<T>, string>();
  const signature = (node: HtmlNode<T>): string => {
    const known = signatures.get(node);
    if (known !== undefined) return known;
    const value = `${node.tag}{${attributes(node)}}${collapseSpaces(node.text)}[${node.children.map(signature).join("")}]`;
    signatures.set(node, value);
    return value;
  };
  const content = (node: HtmlNode<T>): string =>
    `${node.text} ${node.children.map(content).join(" ")}`;
  const words = (node: HtmlNode<T>) =>
    new Set(
      content(node)
        .split(/[\s、。・]+/)
        .filter(Boolean),
    );
  const similarity = (left: HtmlNode<T>, right: HtmlNode<T>) => {
    if (left.tag !== right.tag) return 0;
    const a = words(left);
    const b = words(right);
    let shared = 0;
    for (const word of a) if (b.has(word)) shared++;
    const text = a.size + b.size ? (2 * shared) / (a.size + b.size) : 1;
    const id = attribute(left, "id");
    return (
      (attribute(left, "class") === attribute(right, "class") ? 0.4 : 0) +
      0.6 * text +
      (id && id === attribute(right, "id") ? 1 : 0)
    );
  };
  const compareGap = (left: HtmlNode<T>[], right: HtmlNode<T>[]) => {
    const pairs = alignInOrder(left, right, (a, b) => {
      const value = similarity(a, b);
      return value >= 0.4 || (left.length === right.length && a.tag === b.tag)
        ? value + 0.01
        : 0;
    });
    const old = new Set(pairs.map(([i]) => i));
    const fresh = new Set(pairs.map(([, j]) => j));
    left.forEach((node, i) => old.has(i) || marks.set(node, "removed"));
    right.forEach((node, j) => fresh.has(j) || marks.set(node, "added"));
    for (const [i, j] of pairs) compare(left[i], right[j]);
  };
  const compare = (left: HtmlNode<T>, right: HtmlNode<T>) => {
    if (signature(left) === signature(right)) return;
    const sameAttributes = attributes(left) === attributes(right);
    if (
      collapseSpaces(left.text) !== collapseSpaces(right.text) ||
      (!sameAttributes && !right.children.length)
    ) {
      // 文言のまとまりとして変わったので、中の要素には重ねて付けない。
      marks.set(left, "changed");
      marks.set(right, "changed");
      return;
    }
    if (!sameAttributes) styleOnly = true;
    const pairs: [number, number][] = [
      ...alignInOrder(left.children, right.children, (a, b) =>
        signature(a) === signature(b) ? 1 : 0,
      ),
      [left.children.length, right.children.length],
    ];
    let i = 0;
    let j = 0;
    for (const [nextLeft, nextRight] of pairs) {
      if (nextLeft > i || nextRight > j)
        compareGap(
          left.children.slice(i, nextLeft),
          right.children.slice(j, nextRight),
        );
      i = nextLeft + 1;
      j = nextRight + 1;
    }
  };
  compare(before, after);

  const size = (node: HtmlNode<T>): number =>
    node.children.reduce((sum, child) => sum + size(child), 1);
  const count = (node: HtmlNode<T>): number =>
    Number(marks.has(node)) +
    node.children.reduce((sum, child) => sum + count(child), 0);
  return {
    marks,
    styleOnly: styleOnly && !marks.size,
    crowded:
      isCrowded(count(before), size(before)) ||
      isCrowded(count(after), size(after)),
  };
}

/** 見本は明るい背景で描くため、テーマによらず同じ色の枠を使う。 */
export const markOutlines: Record<LayoutMark, string> = {
  added: "solid #15803d",
  changed: "solid #1d4ed8",
  removed: "dashed #b91c1c",
  moved: "dotted #c2410c",
};
export const markLabels: Record<LayoutMark, string> = {
  added: "追加",
  changed: "変更",
  removed: "削除",
  moved: "移動",
};
const markCss = Object.entries(markOutlines)
  .map(
    ([mark, value]) =>
      `[data-design-change="${mark}"]{outline:3px ${value}!important;outline-offset:1px!important}`,
  )
  .join("");

/**
 * クラス名を、CSSに書かれた中身へ置き換える関数を返す。
 * 取り込んだHTMLのクラス名は連番が多く、要素が1つ増えると以降の名前がずれるため。
 */
export function resolveClasses(css: string) {
  const rules = new Map<string, string[]>();
  for (const [, selector, body] of css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .matchAll(/([^{}]+)\{([^{}]*)\}/g))
    for (const name of new Set(selector.match(/\.-?[_a-zA-Z][\w-]*/g))) {
      const rule = selector.replace(/\.-?[_a-zA-Z][\w-]*/g, (other) =>
        other === name ? "&" : ".",
      );
      rules.set(name, [
        ...(rules.get(name) ?? []),
        collapseSpaces(`${rule}{${body}}`),
      ]);
    }
  return (value: string) =>
    value
      .split(/\s+/)
      .flatMap((name) => rules.get(`.${name}`) ?? [])
      .sort()
      .join("");
}

function htmlTree(
  element: Element,
  classes: (value: string) => string,
): HtmlNode<Element> {
  return {
    tag: element.tagName,
    attributes: [...element.attributes].map(
      ({ name, value }) =>
        [name, name === "class" ? classes(value) : value] as const,
    ),
    text: [...element.childNodes]
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent ?? "")
      .join(" "),
    children: [...element.children].map((child) => htmlTree(child, classes)),
    source: element,
  };
}

/** 隔離プレビュー用の2つの文書を読み、変わった要素へ枠を付けた文書を返す。 */
export function markHtmlDocuments(before: string, after: string) {
  const parser = new DOMParser();
  const documents = [before, after].map((source) =>
    parser.parseFromString(source, "text/html"),
  );
  const styles = documents.map((value) =>
    [...value.querySelectorAll("style")]
      .map((style) => style.textContent ?? "")
      .join("\n"),
  );
  const [old, next] = documents.map((value, index) =>
    htmlTree(value.body, resolveClasses(styles[index])),
  );
  const result = diffHtml(old, next);
  // 枠が多すぎるときは、何も付けずに左右を見比べてもらう。
  if (!result.crowded)
    for (const [node, mark] of result.marks)
      node.source?.setAttribute("data-design-change", mark);
  const [left, right] = documents.map((value) => {
    const style = value.createElement("style");
    style.textContent = markCss;
    value.head.append(style);
    return `<!doctype html>${value.documentElement.outerHTML}`;
  });
  const sameStyle =
    parser.parseFromString(before, "text/html").head.innerHTML ===
    parser.parseFromString(after, "text/html").head.innerHTML;
  return {
    before: left,
    after: right,
    marks: new Set(result.marks.values()),
    crowded: result.crowded,
    styleOnly: !result.marks.size && (result.styleOnly || !sameStyle),
  };
}
