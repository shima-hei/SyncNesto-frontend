export function clampGridColumnWidth(width: number): number {
  return Math.min(640, Math.max(72, Math.round(width)));
}
