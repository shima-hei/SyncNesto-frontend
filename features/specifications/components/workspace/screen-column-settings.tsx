"use client";

import {
  defaultScreenColumns,
  screenColumns,
  screenColumnWidth,
  type ScreenColumn as Column,
} from "../../lib/screen-list-columns";
import { DesignColumnSettings } from "./design-column-settings";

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
    <DesignColumnSettings
      columns={settings.order.map((id) => ({
        id,
        label: screenColumns[id].label,
        width: settings.widths[id] ?? screenColumns[id].width,
        visible: !settings.hidden.includes(id),
        required: id === "id" || id === "title",
        canFix: id === "id" || id === "title",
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
        const adjacent = index + direction;
        if (adjacent < 0 || adjacent >= order.length) return;
        [order[index], order[adjacent]] = [order[adjacent], order[index]];
        onChange({ ...settings, order });
      }}
      reset={() => onChangeVisibility(defaultScreenColumns)}
    />
  );
}
