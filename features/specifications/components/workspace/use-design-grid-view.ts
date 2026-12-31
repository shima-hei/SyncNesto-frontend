import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useOrderedGridColumns } from "@/hooks/use-ordered-grid-columns";
import { useGridDensity } from "@/components/shared/grids/grid-density";
import { useGridColumnDrag } from "@/components/shared/grids/use-grid-column-drag";
import type { Column } from "../../lib/design-grid-paste";

type Scope = {
  projectId?: number;
  variant?: string;
  id?: number;
  version?: number;
  revision?: number;
  focusPath?: string | null;
};
export const DesignGridScope = createContext<Scope>({});

export function useDesignGridView<T>(
  path: string,
  columns: Column<T>[],
  initiallyHidden: string[],
) {
  const { projectId, id, version, revision, focusPath, variant } =
    useContext(DesignGridScope);
  const preference = "specification:" + path + ":columns";
  const scope = projectId && variant ? { projectId, variant } : "transient";
  const focusKey = focusPath?.startsWith(path + "/")
    ? focusPath.slice(path.length + 1).split("/")[1]
    : undefined;
  const defaults = columns.filter((col) => !initiallyHidden.includes(col.key));
  const primary = defaults[0].key;
  const definitions = Object.fromEntries(
    columns.map(({ key, label, type }) => [
      key,
      {
        label,
        width:
          key === "name"
            ? 178
            : type === "boolean"
              ? 104
              : Math.max(136, label.length * 14 + 38),
        required: key === "name" || key === focusKey,
        defaultVisible: !initiallyHidden.includes(key),
      },
    ]),
  );
  const [width, setWidth] = useState(0);
  const grid = useOrderedGridColumns<string>(
    scope,
    preference,
    definitions,
    primary,
    defaults[1]?.key ?? null,
    { fill: { available: width - 40, candidates: [primary] } },
  );
  const [standard, setStandard] = useGridDensity(scope, preference);
  const drag = useGridColumnDrag(grid.moveColumn);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = container.current;
    if (!node) return;
    const measure = () => setWidth(node.clientWidth);
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    measure();
    return () => observer.disconnect();
  }, []);
  const fixed = grid.columns.filter((col) => col.visible && col.fixed);
  const offsets = new Map<string, number>();
  let occupied = 40;
  for (const col of fixed) {
    if (occupied + grid.widths[col.id] > width - 120) break;
    offsets.set(col.id, occupied);
    occupied += grid.widths[col.id];
  }
  const shown = grid.visible.map((key) =>
    columns.find((col) => col.key === key)!,
  );
  const tableWidth = grid.visible.reduce(
    (sum, key) => sum + grid.widths[key],
    40,
  );
  const identity = JSON.stringify([
    scope,
    id,
    version,
    revision,
    path,
    grid.visible,
  ]);
  return {
    identity,
    grid,
    drag,
    shown,
    container,
    offsets,
    occupied,
    tableWidth,
    standard,
    setStandard,
    widthLimited: offsets.size < fixed.length,
    scrollable: width > 0 && tableWidth > width,
  };
}
