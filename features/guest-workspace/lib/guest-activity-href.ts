import type { GuestActivityRead } from "@/lib/api/generated/model";

export function guestActivityHref(current: GuestActivityRead) {
  if (current.participation_id && current.qa_item_id)
    return `/shared/projects/${encodeURIComponent(current.participation_id)}/qa/${current.qa_item_id}`;
  const publication = `/shared/publications/${encodeURIComponent(current.publication_id ?? "")}`;
  if (current.kind === "requirement_review_requested")
    return `${publication}/requirement-reviews/${encodeURIComponent(current.id)}`;
  if (current.kind === "requirement_approval_requested")
    return `${publication}/requirement-approvals/${encodeURIComponent(current.id)}`;
  return current.thread_id
    ? `${publication}?thread=${encodeURIComponent(current.thread_id)}#shared-comments`
    : publication;
}
