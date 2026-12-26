type TaskCommentPermissionInput = {
  canComment: boolean;
  canModerate: boolean;
  userId?: number | null;
  authorId?: number | null;
};

/** 編集は投稿者だけ、削除は投稿者と案件管理者だけに出す。APIの判定と揃える。 */
export const getTaskCommentPermissions = ({
  canComment,
  canModerate,
  userId,
  authorId,
}: TaskCommentPermissionInput) => {
  const isAuthor = userId != null && authorId === userId;

  return {
    canEdit: canComment && isAuthor,
    canDelete: canComment && (isAuthor || canModerate),
  };
};
