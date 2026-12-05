import { segmentIsClear, type Point, type Rect } from "./orthogonal-route";

export type Size = Pick<Rect, "width" | "height">;

export const screenNodeWidth = 212;
export const screenNodeGap = 40;

export function intersects(a: Rect, b: Rect, gap = 0) {
  return (
    a.x < b.x + b.width + gap &&
    a.x + a.width + gap > b.x &&
    a.y < b.y + b.height + gap &&
    a.y + a.height + gap > b.y
  );
}

/** Keep valid saved coordinates first, then pack unplaced and overlapping cards. */
export function resolveScreenPositions(
  sizes: Map<number, Size>,
  defaults: Map<number, Point>,
  saved: Map<number, Point>,
  vertical: boolean,
) {
  const placed = new Map<number, Rect>();
  const repaired = new Set<number>();
  for (const [id, point] of saved) {
    const size = sizes.get(id);
    if (!size) continue;
    const candidate = { ...point, ...size };
    if ([...placed.values()].some((rect) => intersects(candidate, rect))) {
      repaired.add(id);
    } else {
      placed.set(id, candidate);
    }
  }
  const axis = vertical ? "x" : "y";
  const length = vertical ? "width" : "height";
  for (const [id, size] of sizes) {
    if (placed.has(id)) continue;
    const initial = saved.get(id) ?? defaults.get(id) ?? { x: 36, y: 42 };
    const candidate = { ...initial, ...size };
    const occupied = [...placed.values()].sort((a, b) => a[axis] - b[axis]);
    for (const rect of occupied) {
      if (intersects(candidate, rect, screenNodeGap)) {
        candidate[axis] = rect[axis] + rect[length] + screenNodeGap;
      }
    }
    placed.set(id, candidate);
  }
  return { placed, repaired };
}

export function legalScreenMove(
  rectangles: Map<number, Rect>,
  moved: Map<number, Point>,
): boolean {
  const entries = [...rectangles];
  for (const [id, point] of moved) {
    const original = rectangles.get(id);
    if (!original) continue;
    const candidate = { ...original, ...point };
    if (
      entries.some(([other, rect]) => {
        if (other === id) return false;
        return intersects(candidate, { ...rect, ...moved.get(other) });
      })
    )
      return false;
  }
  return true;
}

type Label = Rect & { text: string };

export function placeScreenLabels(
  routes: { key: string; text: string; points: Point[] }[],
  nodes: Rect[],
  measuredText?: Map<string, Size>,
): Map<string, Label> {
  const labels = new Map<string, Label>();
  const segments = routes.flatMap(({ points }) =>
    points.slice(1).map((end, index) => ({ start: points[index], end })),
  );
  for (const { key, text, points } of routes) {
    // Reserve the full width of wide Japanese characters plus the text stroke.
    const width =
      measuredText?.get(text)?.width ??
      8 +
        [...text].reduce(
          (sum, char) => sum + (/^[\x20-\x7e]$/.test(char) ? 11 : 12),
          0,
        );
    if (!text || width > 190) continue;
    const height = measuredText?.get(text)?.height ?? 18;
    const ranked = points
      .slice(1)
      .map((end, index) => {
        const start = points[index];
        return {
          start,
          end,
          length: Math.abs(end.x - start.x) + Math.abs(end.y - start.y),
        };
      })
      .sort((left, right) => right.length - left.length);
    const accepted = ranked
      .flatMap(({ start, end, length }) => {
        const horizontal = start.y === end.y;
        if (length < (horizontal ? width + 14 : height + 14)) return [];
        return [0.5, 0.3, 0.7].flatMap((ratio) => {
          const x = start.x + (end.x - start.x) * ratio;
          const y = start.y + (end.y - start.y) * ratio;
          if (horizontal)
            return [
              { x: x - width / 2, y: y - height - 5 },
              { x: x - width / 2, y: y + 5 },
            ];
          return [
            { x: x + 6, y: y - height / 2 },
            { x: x - width - 6, y: y - height / 2 },
          ];
        });
      })
      .find((position) => {
        const box = { ...position, width, height };
        return (
          box.x >= 0 &&
          box.y >= 0 &&
          !nodes.some((node) => intersects(box, node, 3)) &&
          ![...labels.values()].some((label) => intersects(box, label, 3)) &&
          segments.every(({ start, end }) => segmentIsClear(start, end, [box]))
        );
      });
    if (accepted) labels.set(key, { ...accepted, width, height, text });
  }
  return labels;
}
