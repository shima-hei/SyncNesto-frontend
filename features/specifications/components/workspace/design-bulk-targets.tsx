import { specificationCode, type Kind } from "../../lib/specification";

export function DesignBulkTargets({
  rows,
  unit = "件",
}: {
  rows: readonly { id: number; title: string; kind: Kind }[];
  unit?: string;
}) {
  return (
    <details className="min-w-0 text-xs text-muted-foreground">
      <summary className="cursor-pointer">
        対象 {rows.length}
        {unit}
      </summary>
      <ul className="mt-1 max-h-24 overflow-auto">
        {rows.map((row) => (
          <li key={row.id} className="wrap-anywhere">
            {specificationCode(row)} {row.title}
          </li>
        ))}
      </ul>
    </details>
  );
}
