import {
  type defaultScreenColumns,
  screenColumns,
  type ScreenColumn as Column,
} from "../../lib/screen-list-columns";

export function screenColumnOptions(
  settings: typeof defaultScreenColumns,
  fixed: Column[],
  visibleWidths: ReadonlyMap<Column, number>,
) {
  return {
    columns: settings.order.map((id) => ({
      id,
      label: screenColumns[id].label,
      width:
        visibleWidths.get(id) ?? settings.widths[id] ?? screenColumns[id].width,
      visible: !settings.hidden.includes(id),
      required: id === "id" || id === "title",
      canFix: id === "title",
      canMove: id !== "id" && !settings.fixed.includes(id),
      fixed: settings.fixed.includes(id),
    })),
    widthLimited: settings.fixed.some((id) => !fixed.includes(id)),
  };
}

export function moveScreenColumn(
  settings: typeof defaultScreenColumns,
  id: Column,
  direction: -1 | 1,
) {
  if (settings.fixed.includes(id) || id === "id") return settings;
  const order = [...settings.order];
  const index = order.indexOf(id);
  const eligible = order
    .map((column, position) => ({ column, position }))
    .filter(
      ({ column, position }) =>
        column !== "id" &&
        !settings.fixed.includes(column) &&
        settings.hidden.includes(id) === settings.hidden.includes(column) &&
        (direction === -1 ? position < index : position > index),
    );
  const target = direction === -1 ? eligible.at(-1) : eligible[0];
  if (!target) return settings;
  order.splice(index, 1);
  order.splice(target.position, 0, id);
  return { ...settings, order };
}
