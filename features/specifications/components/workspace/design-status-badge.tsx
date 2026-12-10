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
}: {
  status: keyof typeof statusLabels;
}) {
  return <StatusBadge tone={tones[status]}>{statusLabels[status]}</StatusBadge>;
}
