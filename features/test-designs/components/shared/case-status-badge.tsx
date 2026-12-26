import { StatusBadge } from "@/components/shared/display/status-badge";
import { executionStatus } from "../../lib/case-status";

export function CaseStatusBadge({ status }: { status: string }) {
  const { tone, label } = executionStatus(status);
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}
