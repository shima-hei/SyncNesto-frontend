import { StatusBadge } from "@/components/shared/display/status-badge";
import { statusLabels } from "../../lib/specification";

const tones = {
  draft: "neutral",
  in_review: "info",
  changes_requested: "warning",
  approved: "success",
} as const;

export function DesignStatusBadge({
  status,
  version,
  title,
}: {
  status: keyof typeof statusLabels;
  version?: number;
  title?: string;
}) {
  if (version === undefined)
    return (
      <StatusBadge tone={tones[status]}>{statusLabels[status]}</StatusBadge>
    );
  return (
    <StatusBadge tone={tones[status]} asChild>
      <span title={title}>
        版 {version} · {statusLabels[status]}
      </span>
    </StatusBadge>
  );
}
