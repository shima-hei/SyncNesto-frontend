import { notFound } from "next/navigation";
import { DesignDetailRoute } from "@/features/specifications/components/design-detail-route";

export default async function Page({
  params,
}: {
  params: Promise<{ projectId: string; specificationId: string }>;
}) {
  const route = await params;
  const projectId = Number(route.projectId);
  const id = Number(route.specificationId);
  if (
    ![projectId, id].every((value) => Number.isSafeInteger(value) && value > 0)
  )
    notFound();
  return <DesignDetailRoute projectId={projectId} id={id} />;
}
