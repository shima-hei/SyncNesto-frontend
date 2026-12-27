import type {
  TestDesignCommentActivityRead,
  TestDesignCommentRead,
} from "@/lib/api/generated/model";

type Target = Pick<TestDesignCommentRead, "id" | "version">;

export function activityTargets(comments: readonly Target[]) {
  return comments
    .filter((comment) => comment.version > 1)
    .map(({ id, version }) => ({ id, version }));
}

export async function readCommentActivity(
  targets: readonly Target[],
  read: (ids: number[]) => Promise<TestDesignCommentActivityRead[]>,
) {
  const changes: TestDesignCommentActivityRead[] = [];
  const batchSize = 50;
  for (let index = 0; index < targets.length; index += batchSize) {
    const batch = targets.slice(index, index + batchSize);
    const versions = new Map(batch.map(({ id, version }) => [id, version]));
    const rows = await read([...versions.keys()]);
    if (
      rows.some(
        (row) => versions.get(row.comment_id) !== row.current_comment_version,
      )
    ) {
      // 一覧の取得後に編集・削除された場合、古い本文に別版の操作を重ねない。
      return null;
    }
    changes.push(...rows);
  }
  return changes;
}
