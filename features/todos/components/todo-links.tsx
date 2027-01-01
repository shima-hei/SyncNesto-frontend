"use client";

import Link from "next/link";
import { MessageCircleQuestionIcon } from "lucide-react";

import { SmartLink } from "@/components/shared/smart-links/smart-link";
import { smartLinkKind } from "@/components/shared/smart-links/smart-link-kind";
import { useQaItem } from "@/features/qa/hooks/use-qa-item";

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
          {link.kind === "qa_item" ? (
            <>
              <span className="text-muted-foreground">
                {link.relation ?? "Q&A"}：
              </span>
              <QaLink
                projectId={projectId}
                qaId={Number(link.id)}
                href={link.href}
              />
            </>
          ) : (
            <>
              <span className="text-muted-foreground">
                {link.relation ?? smartLinkKind(link).label}：
              </span>
              <SmartLink href={link.href} live>
                リンク先を開く
              </SmartLink>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

function QaLink({
  projectId,
  qaId,
  href,
}: {
  projectId: number;
  qaId: number;
  href: string;
}) {
  const item = useQaItem(projectId, qaId).data;
  return (
    <Link
      href={href}
      className="text-(--status-info-fg) underline decoration-current/35 underline-offset-2 hover:decoration-current focus-visible:outline-ring"
    >
      <MessageCircleQuestionIcon
        aria-hidden
        className="me-1 inline size-[1em] align-[-0.12em]"
      />
      {item ? `${item.qa_code} ${item.title}` : "リンク先を開く"}
    </Link>
  );
}
