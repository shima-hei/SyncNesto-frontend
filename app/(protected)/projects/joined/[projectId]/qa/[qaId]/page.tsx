import { notFound } from "next/navigation";

import { QaDetailPage } from "@/features/qa/components/pages/qa-detail-page";

type PageProps = {
  params: Promise<{ projectId: string; qaId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { projectId, qaId } = await params;
  const parsedProjectId = Number(projectId);
  const parsedQaId = Number(qaId);
  if (!Number.isInteger(parsedProjectId) || !Number.isInteger(parsedQaId))
    notFound();
  return <QaDetailPage projectId={parsedProjectId} qaId={parsedQaId} />;
}
