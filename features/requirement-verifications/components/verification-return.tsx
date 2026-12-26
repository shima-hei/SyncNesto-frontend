"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { safeReturn } from "../lib/verification-sort";

export function VerificationReturn({ projectId }: { projectId: number }) {
  const params = useSearchParams();
  const href = safeReturn(params.get("verificationReturn"), projectId);
  if (!href) return null;
  return (
    <Button asChild variant="outline" size="sm" className="self-start">
      <Link href={href}>要件の確認表へ戻る</Link>
    </Button>
  );
}
