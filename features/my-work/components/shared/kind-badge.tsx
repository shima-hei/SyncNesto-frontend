import { StatusBadge } from "@/components/shared/display/status-badge";

export function KindBadge({ children }: { children: string }) {
  return <StatusBadge tone="neutral">{children}</StatusBadge>;
}
