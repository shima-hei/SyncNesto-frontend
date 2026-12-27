// A missing total is different from a confirmed empty result.
export function boundedPage(
  page: number,
  total: number | undefined,
  size: number,
) {
  return total === undefined
    ? page
    : Math.min(page, Math.max(1, Math.ceil(total / size)));
}
