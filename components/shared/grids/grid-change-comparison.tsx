import type { GridConflict } from "@/lib/tables/grid-conflict";

export function GridChangeComparison({
  comparison,
  inline = false,
  showFieldLabels = false,
}: {
  comparison: Omit<GridConflict, "id">;
  inline?: boolean;
  showFieldLabels?: boolean;
}) {
  const { beforeVersion, latestVersion, fields } = comparison;
  return (
    <div
      aria-label="変更内容の比較"
      role="group"
      className="my-1 min-w-0 space-y-2 whitespace-normal"
    >
      {fields.map(({ label, before, input, latest }, index) => (
        <dl
          key={showFieldLabels ? `${index}:${label}` : label}
          aria-label={showFieldLabels ? label : undefined}
          className={
            inline
              ? "space-y-1 border-s-2 ps-2 text-xs"
              : "grid gap-2 border-s-2 ps-3 text-sm sm:grid-cols-3"
          }
        >
          {showFieldLabels && (
            <div className="min-w-0 sm:col-span-3">
              <dt className="sr-only">比較項目</dt>
              <dd className="font-medium wrap-anywhere">{label}</dd>
            </div>
          )}
          {[
            ["編集開始時 v" + beforeVersion, before],
            ["自分の入力", input],
            [
              (showFieldLabels ? "最新版" : "最新の" + label) +
                (latestVersion ? " v" + latestVersion : ""),
              latest,
            ],
          ].map(([title, value]) => (
            <div key={title} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{title}</dt>
              <dd className="whitespace-pre-wrap wrap-anywhere">
                {value ?? "未取得"}
              </dd>
            </div>
          ))}
        </dl>
      ))}
    </div>
  );
}
