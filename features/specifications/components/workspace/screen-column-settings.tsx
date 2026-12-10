"use client";

import {
  defaultScreenColumns,
  screenColumns,
  screenColumnWidth,
  type ScreenColumn as Column,
} from "../../lib/screen-list-columns";
import { OrderedGridColumnSettings } from "@/components/shared/grids/ordered-grid-column-settings";

export function ScreenColumnSettings({
  settings,
  fixed,
  onChange,
  onChangeVisibility,
}: {
  settings: typeof defaultScreenColumns;
  fixed: Column[];
  onChange: (settings: typeof defaultScreenColumns) => void;
  onChangeVisibility: (settings: typeof defaultScreenColumns) => void;
}) {
  return (
    <OrderedGridColumnSettings
      columns={settings.order.map((id) => ({
        id,
        label: screenColumns[id].label,
        width: settings.widths[id] ?? screenColumns[id].width,
        visible: !settings.hidden.includes(id),
        required: id === "id" || id === "title",
        canFix: id === "title",
        canMove: id !== "id" && !settings.fixed.includes(id),
        fixed: settings.fixed.includes(id),
      }))}
      widthLimited={settings.fixed.some((id) => !fixed.includes(id))}
      onVisibility={(id, visible) =>
        onChangeVisibility({
          ...settings,
          hidden: visible
            ? settings.hidden.filter((item) => item !== id)
            : [...settings.hidden, id],
        })
      }
      onWidth={(id, width) =>
        onChange({
          ...settings,
          widths: { ...settings.widths, [id]: screenColumnWidth(width) },
        })
      }
      onFixed={(id, pinned) =>
        onChange({
          ...settings,
          fixed: pinned
            ? [...settings.fixed, id]
            : settings.fixed.filter((item) => item !== id),
        })
      }
      onMove={(id, direction) => {
        const order = [...settings.order];
        const index = order.indexOf(id);
        const eligible = order
          .map((column, position) => ({ column, position }))
          .filter(
            ({ column, position }) =>
              column !== "id" &&
              !settings.fixed.includes(column) &&
              settings.hidden.includes(id) ===
                settings.hidden.includes(column) &&
              (direction === -1 ? position < index : position > index),
          );
        const target = direction === -1 ? eligible.at(-1) : eligible[0];
        if (!target || settings.fixed.includes(id) || id === "id") return;
        order.splice(index, 1);
        order.splice(target.position, 0, id);
        onChange({ ...settings, order });
      }}
      reset={() => onChangeVisibility(defaultScreenColumns)}
    />
  );
}
