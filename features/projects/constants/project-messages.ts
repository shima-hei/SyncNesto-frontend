export const PROJECT_MESSAGES = {
  conflict: "他の更新と競合しました。",
  project: {
    createSuccess: "案件を登録しました。",
    createError: "案件の登録に失敗しました。",
    updateSuccess: "案件情報を更新しました。",
    updateError: "案件情報の更新に失敗しました。",
    deleteSuccess: "案件を削除しました。",
    deleteError: "案件の削除に失敗しました。",
  },
  member: {
    addSuccess: "案件メンバーを追加しました。",
    addError: "案件メンバーの追加に失敗しました。",
    updateSuccess: "メンバー権限を更新しました。",
    updateError: "メンバー権限の更新に失敗しました。",
    removeSuccess: "案件メンバーを削除しました。",
    removeError: "案件メンバーの削除に失敗しました。",
  },
} as const;
