import type {
  SpecificationCommentRead as Comment,
  SpecificationRevisionSummary as Revision,
} from "@/lib/api/generated/model";

type Entry =
  | { type: "revision"; revision: Revision }
  | { type: "comment"; comment: Comment; replies: Comment[] }
  | { type: "reply"; comment: Comment; parent: Comment };

function createdAt(entry: Entry) {
  const value = entry.type === "revision" ? entry.revision : entry.comment;
  return Date.parse(value.created_at);
}

function order(entry: Entry) {
  return entry.type === "revision" ? entry.revision.number : entry.comment.id;
}

export function reviewActivity(
  comments: Comment[],
  revisions: Revision[] | undefined,
  includeResolved: boolean,
) {
  const roots: Comment[] = [];
  const replies = new Map<number, Comment[]>();
  for (const item of comments) {
    if (item.parent_id == null) roots.push(item);
    else {
      const thread = replies.get(item.parent_id) ?? [];
      thread.push(item);
      replies.set(item.parent_id, thread);
    }
  }
  const entries: Entry[] = [];
  let unresolved = 0;
  for (const comment of roots) {
    if (!comment.is_resolved) unresolved++;
    else if (!includeResolved) continue;
    const thread = replies.get(comment.id) ?? [];
    entries.push({
      type: "comment",
      comment,
      replies: revisions ? [] : thread.reverse(),
    });
    if (revisions)
      for (const reply of thread) {
        entries.push({ type: "reply", comment: reply, parent: comment });
      }
  }
  if (revisions) {
    for (const revision of revisions)
      entries.push({ type: "revision", revision });
    entries.sort((a, b) => createdAt(b) - createdAt(a) || order(b) - order(a));
  }
  return { entries, unresolved, resolved: roots.length - unresolved };
}
