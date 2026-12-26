import {
  StatusIndicator,
  type IndicatorTone,
} from "@/components/shared/display/status-badge";
import type { RequirementItemWorkflowState } from "@/lib/api/generated/model";
const reviewLabels = {
  not_reviewed: "未確認",
  changes_requested: "要修正",
  confirmed: "確認済み",
  changed: "変更あり",
  restricted: "閲覧制限",
};

const reviewTones: Record<
  RequirementItemWorkflowState["review"],
  IndicatorTone
> = {
  not_reviewed: "neutral",
  changes_requested: "warning",
  confirmed: "success",
  changed: "changed",
  restricted: "neutral",
};

export function getRequirementItemReviewLabel(
  review: RequirementItemWorkflowState["review"],
  pending = false,
) {
  return review === "not_reviewed" && pending
    ? "確認待ち"
    : reviewLabels[review];
}

export function RequirementItemReviewBadge({
  review,
  pending = false,
}: {
  review: RequirementItemWorkflowState["review"];
  pending?: boolean;
}) {
  const waiting = review === "not_reviewed" && pending;
  return (
    <StatusIndicator tone={waiting ? "info" : reviewTones[review]}>
      {getRequirementItemReviewLabel(review, pending)}
    </StatusIndicator>
  );
}
