const publications = "/shared/publications";
const decisions = "/shared/decisions";
const comments = "/shared/comments";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const publicationFields = ["q", "kind", "cursor"];
const decisionFields = [
  "review",
  "reviewPage",
  "formal",
  "formalPage",
  "fixed",
  "fixedCursor",
];

type SharedOrigin = { href: string; label: string };

// Rebuild the URL from the guest workspace's own routes and filter parameters.
// A decision can return to its own publication, never to another publication.
export function sharedOrigin(
  candidate: string | null,
  publicationId?: string,
): SharedOrigin | undefined {
  if (!candidate?.startsWith("/shared/")) return;
  const path = candidate.split(/[?#]/, 1)[0];
  const params = new URL(candidate, "https://syncnesto.invalid").searchParams;
  function destination(label: string, fields: string[]): SharedOrigin {
    const retained = new URLSearchParams();
    for (const field of fields) {
      const value = params.get(field);
      if (value) retained.set(field, value);
    }
    return {
      label,
      href: path + (retained.size ? "?" + retained.toString() : ""),
    };
  }

  if (path === publications)
    return destination("共有一覧へ戻る", publicationFields);
  if (path === decisions)
    return destination("確認・承認へ戻る", decisionFields);
  if (path === comments) return destination("コメントへ戻る", ["commentPage"]);
  if (
    path.startsWith("/shared/projects/") &&
    uuid.test(path.slice("/shared/projects/".length))
  ) {
    switch (params.get("tab")) {
      case "publications":
        return destination("案件の共有資料へ戻る", [
          "tab",
          ...publicationFields,
        ]);
      case "decisions":
        return destination("案件の確認・承認へ戻る", [
          "tab",
          ...decisionFields,
        ]);
      case "comments":
        return destination("案件のコメントへ戻る", ["tab", "commentPage"]);
    }
  }
  if (
    publicationId &&
    uuid.test(publicationId) &&
    path === publications + "/" + publicationId
  ) {
    const parent = sharedOrigin(params.get("returnTo"));
    if (parent) params.set("returnTo", parent.href);
    else params.delete("returnTo");
    return destination("共有資料へ戻る", [
      "thread",
      ...decisionFields,
      "returnTo",
    ]);
  }
}
