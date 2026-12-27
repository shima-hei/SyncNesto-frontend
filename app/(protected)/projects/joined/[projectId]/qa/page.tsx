import { notFound } from "next/navigation";

import { QaListPage } from "@/features/qa/components/pages/qa-list-page";

type PageProps = {
  params: Promise<{ projectId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { projectId } = await params;
  const parsedProjectId = Number(projectId);
  if (!Number.isInteger(parsedProjectId)) notFound();
  return <QaListPage projectId={parsedProjectId} />;
}
