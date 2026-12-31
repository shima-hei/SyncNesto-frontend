// このタブで表示を許可した画像。編集とプレビューの切り替えなどで、押し直さずに済むようにする。
const allowed = new Set<string>();

export const isExternalImageAllowed = (source: string) => allowed.has(source);
export const allowExternalImage = (source: string) => {
  allowed.add(source);
};

/** 画像の設置元。相対パスなど、外部のホストを特定できないときはnull。 */
export function externalImageHost(src: string) {
  try {
    return new URL(src).host || null;
  } catch {
    return null;
  }
}

/**
 * 図の記述が外部の画像を読み込む可能性があるか。
 *
 * Mermaidは画像の指定方法が多いため、クリック時のリンク先を除いた部分に
 * URLらしい文字があれば確認の対象にする。文字参照や空白で分けた書き方も含める。
 */
export function mayLoadExternalImage(chart: string) {
  const content = chart.replace(/^[ \t]*click\b.*$/gim, "").replace(/\s+/g, "");
  return /\/\/|https?:|\\(?!n)|&(?:#|b?sol|tab|newline|colon)|#(?:0*47|x0*2f|b?sol);/i.test(
    content,
  );
}
