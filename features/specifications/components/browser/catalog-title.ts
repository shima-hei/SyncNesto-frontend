import { ApiError } from "@/lib/api/error";
import { readSpecification, updateSpecification } from "../../lib/api";

export async function saveDesignTitle(
  projectId: number,
  id: number,
  title: string,
  version: number,
) {
  const row = await readSpecification(projectId, id);
  if (row.id !== id || row.project_id !== projectId || row.version !== version)
    throw new ApiError({
      status: 409,
      code: "VERSION_CONFLICT",
      message: "設計が更新されています。最新版を確認してください。",
      data: {
        code: "VERSION_CONFLICT",
        message: "設計が更新されています。",
        current:
          row.project_id === projectId
            ? {
                id: row.id,
                project_id: projectId,
                version: row.version,
                title: row.title,
              }
            : null,
      },
    });
  return updateSpecification(projectId, id, {
    title,
    summary: row.summary,
    content: row.content,
    version,
  });
}
