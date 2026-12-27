import { notFound } from "next/navigation";

import { TodosPage } from "@/features/todos/components/todos-page";

type PageProps = {
  params: Promise<{ projectId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { projectId } = await params;
  const parsedProjectId = Number(projectId);
  if (!Number.isInteger(parsedProjectId)) notFound();
  return <TodosPage projectId={parsedProjectId} />;
}
