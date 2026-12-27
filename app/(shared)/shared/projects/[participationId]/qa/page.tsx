import { Suspense } from "react";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/shared/layout/page-header";
import { GuestQaList } from "@/features/qa/components/guest/guest-qa-list";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export default async function Page({
  params,
}: {
  params: Promise<{ participationId: string }>;
}) {
  const { participationId } = await params;
  if (!UUID.test(participationId)) notFound();
  return (
    <>
      <PageHeader
        title="Q&A"
        description="プロジェクトの担当者との質問と回答です。"
      />
      <Suspense>
        <GuestQaList participationId={participationId} />
      </Suspense>
    </>
  );
}
