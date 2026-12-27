import { Suspense } from "react";
import { notFound } from "next/navigation";

import { GuestQaDetail } from "@/features/qa/components/guest/guest-qa-detail";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export default async function Page({
  params,
}: {
  params: Promise<{ participationId: string; qaId: string }>;
}) {
  const { participationId, qaId } = await params;
  const id = Number(qaId);
  if (!UUID.test(participationId) || !Number.isSafeInteger(id) || id <= 0)
    notFound();
  return (
    <Suspense>
      <GuestQaDetail participationId={participationId} qaId={id} />
    </Suspense>
  );
}
