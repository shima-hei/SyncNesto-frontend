"use client";

import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { withListReturn } from "@/lib/navigation/list-return";
import { sharedOrigin } from "@/lib/navigation/shared-origin";

export function useSharedDetailHref(publicationId?: string) {
  const pathname = usePathname();
  const params = useSearchParams();
  const origin = sharedOrigin(
    pathname + "?" + params.toString(),
    publicationId,
  );
  return (target: string) =>
    origin && origin.href !== "/shared/publications"
      ? withListReturn(target, origin.href)
      : target;
}

export function SharedReturnLink({
  publicationId,
}: {
  publicationId?: string;
}) {
  const params = useSearchParams();
  const origin = sharedOrigin(params.get("returnTo"), publicationId);
  return (
    <Button asChild variant="outline" className="w-fit">
      <Link href={origin?.href ?? "/shared/publications"} prefetch={false}>
        <ArrowLeftIcon data-icon="inline-start" />
        {origin?.label ?? "共有一覧へ戻る"}
      </Link>
    </Button>
  );
}
