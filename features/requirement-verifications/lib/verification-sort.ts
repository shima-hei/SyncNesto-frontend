import { parseListOrder } from "@/lib/tables/list-order";
import { safeVerificationOrigin, verificationHref } from "./navigation";
export const verificationSortFields = {
  candidateSort: ["scope", "item", "state", "comparison"],
  evidenceSort: ["status", "version", "actor", "count"],
} as const;

export function safeReturn(candidate: string | null, projectId: number) {
  if (!candidate || candidate.length > 8192) return null;
  try {
    const url = new URL(candidate, "https://syncnesto.invalid");
    if (
      url.origin !== "https://syncnesto.invalid" ||
      url.username ||
      url.password ||
      /[\u0000-\u001f\\]/.test(candidate)
    )
      return null;
    const match = url.pathname.match(
      new RegExp(
        `^/projects/joined/${projectId}/requirement-verifications/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$`,
        "i",
      ),
    );
    if (!match) return null;
    const href = new URL(
      verificationHref(
        projectId,
        match[1],
        safeVerificationOrigin(url.searchParams.get("from"), projectId),
      ),
      "https://syncnesto.invalid",
    );
    const row = url.searchParams.get("row");
    if (row && /^[a-f0-9-]{36}$/i.test(row)) href.searchParams.set("row", row);
    for (const [key, fields] of Object.entries(verificationSortFields)) {
      const sort = url.searchParams.get(key);
      if (
        sort &&
        parseListOrder(
          sort,
          fields.map((key) => ({ key })),
        )
      )
        href.searchParams.set(key, sort);
    }
    return `${href.pathname}${href.search}`;
  } catch {
    return null;
  }
}
