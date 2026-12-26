import type { MouseEventHandler } from "react";
import { MessageSquarePlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type CommentAnchorButtonProps = {
  className?: string;
  onClick: () => void;
  onMouseDown?: MouseEventHandler<HTMLButtonElement>;
};

export function CommentAnchorButton({
  className,
  onClick,
  onMouseDown,
}: CommentAnchorButtonProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={cn(
        "transition-colors pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100",
        "focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-primary",
        className,
      )}
      onMouseDown={onMouseDown}
      onClick={onClick}
    >
      <MessageSquarePlusIcon data-icon="inline-start" />
      コメント
    </Button>
  );
}
