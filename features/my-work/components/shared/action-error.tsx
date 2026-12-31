// 競合などで行が一覧から消えても理由が残るよう、一覧の上に出す。
export function ActionError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="text-sm wrap-anywhere text-[var(--status-danger-fg)]"
    >
      {message}
    </p>
  );
}
