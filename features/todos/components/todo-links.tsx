"use client";

import { SmartLink } from "@/components/shared/smart-links/smart-link";
import { smartLinkKind } from "@/components/shared/smart-links/smart-link-kind";

import type { todoLinkTarget } from "../lib/todo";

type LinkTarget = NonNullable<ReturnType<typeof todoLinkTarget>>;

// 関連先を名前で示す。名前を取得できないときも、リンク先は開ける。
export function TodoLinks({
  projectId,
  links,
}: {
  projectId: number;
  links: LinkTarget[];
}) {
  if (!links.length) return null;
  return (
    <ul aria-label="関連先" className="space-y-0.5 text-sm">
      {links.map((link) => (
        <li key={link.href} className="min-w-0 [overflow-wrap:anywhere]">
          <span className="text-muted-foreground">
            {link.relation ?? smartLinkKind(link).label}：
          </span>
          <SmartLink href={link.href} live>
            リンク先を開く
          </SmartLink>
        </li>
      ))}
    </ul>
  );
}
