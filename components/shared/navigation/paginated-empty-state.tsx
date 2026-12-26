import { EmptyState } from "@/components/shared/feedback/empty-state";
import { Button } from "@/components/ui/button";

// Only for a successful, empty page. A nonzero total is not an empty list.
export function PaginatedEmptyState({
  page,
  total,
  message,
  isFetching,
  onPageChange,
}: {
  page: number;
  total: number;
  message: string;
  isFetching: boolean;
  onPageChange: (page: number) => void;
}) {
  if (total === 0) return <EmptyState message={message} />;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
      <p role="status">
        全{total}件のうち、このページに表示できる項目はありません。
      </p>
      {page > 1 && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isFetching}
          onClick={() => onPageChange(1)}
        >
          先頭ページを表示
        </Button>
      )}
    </div>
  );
}
