import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type LoadingStateProps = {
  message?: string;
  className?: string;
};

export function LoadingState({ message, className }: LoadingStateProps) {
  if (message) {
    return (
      <p
        role="status"
        className={cn("text-sm text-muted-foreground", className)}
      >
        {message}
      </p>
    );
  }

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <span role="status" className="sr-only">
        読み込み中…
      </span>
      <Skeleton aria-hidden="true" className="h-20 w-full" />
      <Skeleton aria-hidden="true" className="h-20 w-full" />
    </div>
  );
}
