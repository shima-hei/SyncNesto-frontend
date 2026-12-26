export type ListOrder = { key: string; direction: "asc" | "desc" };

export function parseListOrder(
  value: string,
  fields: readonly { key: string }[],
): ListOrder | undefined {
  // Column IDs such as target_feature are stable keys, including underscores.
  const separator = value.lastIndexOf("_");
  if (separator <= 0) return;
  const key = value.slice(0, separator);
  const direction = value.slice(separator + 1);
  if (!fields.some((field) => field.key === key)) return;
  if (direction === "asc" || direction === "desc") return { key, direction };
}

const titleOrder = new Intl.Collator("ja", { numeric: true });

export function orderList<Row>(
  rows: readonly Row[],
  fields: readonly { key: string; read: (row: Row) => number | string }[],
  order?: ListOrder,
) {
  const field = fields.find((item) => item.key === order?.key);
  if (!field || !order) return rows;
  const sign = order.direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const left = field.read(a);
    const right = field.read(b);
    return (
      sign *
      (typeof left === "number" && typeof right === "number"
        ? left - right
        : titleOrder.compare(String(left), String(right)))
    );
  });
}
