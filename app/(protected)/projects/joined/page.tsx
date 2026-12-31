import { ProjectListPage } from "@/features/projects/components/shared/project-list-page";

export default function Page() {
  return (
    <ProjectListPage
      title="案件"
      description="参加している案件の作業領域へ移動します。"
      detailBasePath="/projects/joined"
      memberOnly
    />
  );
}
