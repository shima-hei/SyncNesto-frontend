import { MutationFeedback, type MutationState } from "./mutation-feedback";

export function SaveStatus({
  readOnly = false,
  saving = false,
  conflict = false,
  unknown = false,
  failed = false,
  dirty = false,
  version,
}: {
  readOnly?: boolean;
  saving?: boolean;
  conflict?: boolean;
  unknown?: boolean | string;
  failed?: boolean;
  dirty?: boolean;
  version?: number;
}) {
  let state: MutationState = "success";
  if (saving) state = "pending";
  else if (conflict) state = "conflict";
  else if (unknown) state = "unknown";
  else if (failed) state = "error";
  else if (dirty) state = "dirty";
  else if (readOnly) state = "readonly";

  const label =
    state === "success" && version !== undefined
      ? `保存済み v${version}`
      : state === "unknown" && typeof unknown === "string"
        ? unknown
        : undefined;
  const feedback = <MutationFeedback state={state} label={label} />;
  if (!readOnly || state === "readonly") return feedback;
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-2">
      <MutationFeedback state="readonly" />
      {feedback}
    </span>
  );
}
