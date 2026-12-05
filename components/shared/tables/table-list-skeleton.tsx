import { Skeleton } from "@/components/ui/skeleton";

type TableListSkeletonProps = {
  rows?: number;
  avatar?: boolean;
  widths?: readonly string[];
  message?: string;
};

export function TableListSkeleton({
  rows = 5,
  avatar = false,
  widths = ["w-40", "w-56", "w-20"],
  message = "一覧を読み込み中…",
}: TableListSkeletonProps) {
  return (
    <div className="flex flex-col gap-2">
      {message && (
        <span className="sr-only" role="status">
          {message}
        </span>
      )}
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="flex min-w-0 items-center gap-3 px-2 py-2"
        >
          {avatar ? (
            <Skeleton className="size-8 shrink-0 rounded-full" />
          ) : null}
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className={`h-4 max-w-full ${widths[0] ?? "w-40"}`} />
            {widths[1] ? (
              <Skeleton className={`h-3 max-w-full ${widths[1]}`} />
            ) : null}
          </div>
          {widths.slice(2).map((width, widthIndex) => (
            <Skeleton
              key={widthIndex}
              className={`hidden h-5 sm:block ${width}`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
