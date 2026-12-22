import type { CompleteTodo } from "../../hooks/use-complete-todo";

// 競合などで行が一覧から消えても理由が残るよう、一覧の上に出す。
export function CompletionError({ completion }: { completion: CompleteTodo }) {
  if (!completion.error) return null;
  return (
    <p
      role="alert"
      className="text-sm wrap-anywhere text-[var(--status-danger-fg)]"
    >
      {completion.error}
    </p>
  );
}
