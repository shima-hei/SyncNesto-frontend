export type Point = { x: number; y: number };
export type Viewport = Point & { zoom: number };
export type Bounds = Point & { width: number; height: number };

export const minimumZoom = 0.04;
export const maximumZoom = 2;
export const fitPadding = 28;

export function zoomAround(
  view: Viewport,
  anchor: Point,
  level: number,
): Viewport {
  const zoom = Math.min(maximumZoom, Math.max(minimumZoom, level));
  const ratio = zoom / view.zoom;
  return {
    x: anchor.x - (anchor.x - view.x) * ratio,
    y: anchor.y - (anchor.y - view.y) * ratio,
    zoom,
  };
}

export function fitScreenView(
  area: Pick<Bounds, "width" | "height">,
  bounds: Bounds,
): Viewport {
  const zoom = Math.max(
    minimumZoom,
    Math.min(
      1,
      Math.max(1, area.width - fitPadding * 2) / Math.max(bounds.width, 1),
      Math.max(1, area.height - fitPadding * 2) / Math.max(bounds.height, 1),
    ),
  );
  return {
    x: (area.width - bounds.width * zoom) / 2 - bounds.x * zoom,
    y: (area.height - bounds.height * zoom) / 2 - bounds.y * zoom,
    zoom,
  };
}

export function revealScreenBounds(
  view: Viewport,
  area: Pick<Bounds, "width" | "height">,
  target: Bounds,
): Viewport {
  const { zoom } = view;
  const adjust = (
    position: number,
    start: number,
    length: number,
    size: number,
  ) => {
    const padding = 12;
    if (length * zoom > size - 2 * padding)
      return (size - length * zoom) / 2 - start * zoom;
    return Math.max(
      padding - start * zoom,
      Math.min(position, size - padding - (start + length) * zoom),
    );
  };
  const x = adjust(view.x, target.x, target.width, area.width);
  const y = adjust(view.y, target.y, target.height, area.height);
  return x === view.x && y === view.y ? view : { x, y, zoom };
}

export function readScreenViewport(raw: string): Viewport | undefined {
  if (!raw) return;
  try {
    const value = JSON.parse(raw) as Viewport | null;
    if (
      value &&
      Number.isFinite(value.x) &&
      Number.isFinite(value.y) &&
      Number.isFinite(value.zoom) &&
      value.zoom >= minimumZoom &&
      value.zoom <= maximumZoom
    )
      return value;
  } catch {
    return;
  }
}
