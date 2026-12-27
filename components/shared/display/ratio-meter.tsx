import { cn } from "@/lib/utils";

// 割合の棒。値は必ず隣に文字で書くため、読み上げの対象にしない。
export function RatioMeter({
  value,
  total,
  className,
}: {
  value: number;
  total: number;
  className?: string;
}) {
  const percent =
    total > 0 ? Math.min(100, Math.max(0, (value / total) * 100)) : 0;
  return (
    <div
      aria-hidden
      className={cn(
        "h-2 overflow-hidden rounded-full bg-[var(--status-info-bg)]",
        className,
      )}
    >
      <div
        className="h-full rounded-full bg-[var(--status-info-chart)]"
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
