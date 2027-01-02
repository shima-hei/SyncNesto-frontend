import { ApiError } from "@/lib/api/error";

export const API_ERROR_MESSAGES: Record<string, string> = {
  MFA_REQUIRED:
    "追加認証が必要です。再ログイン、またはアカウント画面で再認証してください。",
  MFA_INVALID:
    "認証情報を確認してください。期限切れ・試行回数超過の場合は、ログインからやり直してください。",
  MFA_UNAVAILABLE:
    "追加認証の設定を確認できません。運営者にお問い合わせください。",
  DEMO_LIMIT_REACHED:
    "デモの利用上限に達しました。しばらく待って再度お試しください。",
  APP_ERROR: "処理中にエラーが発生しました。",
  BAD_REQUEST: "リクエスト内容を確認してください。",
  UNAUTHORIZED: "ログインが必要です。",
  AUTHENTICATION_REQUIRED: "ログインが必要です。",
  TOKEN_EXPIRED: "セッションの有効期限が切れました。再度ログインしてください。",
  STALE_SESSION_TOKEN: "認証情報が更新されました。もう一度お試しください。",
  INVALID_TOKEN: "認証情報が正しくありません。再度ログインしてください。",
  FORBIDDEN: "この操作を行う権限がありません。",
  PASSWORD_CHANGE_REQUIRED:
    "利用を開始する前に、ご自身のパスワードを設定してください。",
  INITIAL_PASSWORD_EXPIRED:
    "初回パスワードの有効期限が切れています。「パスワードを忘れた方」からメールで再設定してください。",
  INITIAL_PASSWORD_REUSE:
    "初回パスワードとは異なるパスワードを設定してください。",
  CSRF_TOKEN_INVALID:
    "認証情報の確認に失敗しました。画面を更新して再度お試しください。",
  NOT_FOUND: "対象のデータが見つかりません。",
  CONFLICT: "データの状態が競合しています。内容を確認してください。",
  SPECIFICATION_UNRESOLVED_COMMENTS:
    "未解決のレビュー指摘があります。修正内容を確認して指摘を解決してから承認してください。",
  SPECIFICATION_REVIEW_FIELDS_REQUIRED:
    "目的と、APIのパスまたは画面URLを入力してからレビューを依頼してください。",
  QA_GUEST_QUESTION_LIMIT:
    "登録できる質問の上限に達しました。解決した質問が増えると、また登録できます。",
  QA_GUEST_COMMENT_LIMIT: "この質問に投稿できるコメントの上限に達しました。",
  DUPLICATE_RESOURCE: "同じ内容のデータが既に存在します。",
  VERSION_CONFLICT: "他の更新と競合しました。内容を確認してください。",
  APPROVAL_SCOPE_CONFLICT:
    "判断対象・合意根拠・現在の状態が変わりました。入力を残したまま再取得し、対象を確認してください。",
  APPROVAL_MIGRATED:
    "この従来申請は新方式へ切り替え済みです。合意・承認の一覧から切替先を確認してください。",
  LAST_PROJECT_ADMIN_REQUIRED: "案件管理者を0人にすることはできません。",
  EMAIL_ALREADY_REGISTERED: "このメールアドレスは既に登録されています。",
  ACCOUNT_ACTION_INVALID:
    "リンクが無効、使用済み、または期限切れです。メールを再発行してください。",
  EMAIL_UNAVAILABLE:
    "メールを送信できませんでした。時間をおいて再度お試しいただくか、運営者にお問い合わせください。",
  RATE_LIMIT_EXCEEDED:
    "送信回数が上限に達しました。時間をおいて再度お試しください。",
  INVALID_CSRF_TOKEN:
    "認証情報の確認に失敗しました。画面を更新して再度お試しください。",
};

export const STATUS_ERROR_MESSAGES: Record<number, string> = {
  400: "リクエスト内容を確認してください。",
  401: "ログインが必要です。",
  403: "この操作を行う権限がありません。",
  404: "対象のデータが見つかりません。",
  409: "データの状態が競合しています。内容を確認してください。",
  422: "入力内容を確認してください。",
  429: "送信回数が上限に達しました。時間をおいて再度お試しください。",
  500: "サーバーでエラーが発生しました。時間をおいて再度お試しください。",
  503: "サービスに接続できません。時間をおいて再度お試しください。",
};

export const API_ERROR_FALLBACK_MESSAGES = {
  memberAccountAction:
    "組織内の権限またはユーザーの有効状態が変わったため送信できません。画面を更新して所属状態を確認してください。",
  fileUpload: "ファイルのアップロードに失敗しました。再度お試しください。",
  default: "処理に失敗しました。時間をおいて再度お試しください。",
  request: "APIリクエストに失敗しました。",
  csrfToken: "CSRF token の取得に失敗しました。",
  login: "ログインに失敗しました。時間をおいて再度お試しください。",
  invalidCredentials: "メールアドレスまたはパスワードが正しくありません。",
  avatarUpload: "アイコン画像の更新に失敗しました。",
  avatarDelete: "アイコン画像の削除に失敗しました。",
} as const;

/** 直す場所をサーバーだけが示せるため、固定文に置き換えず、そのまま表示するエラー。 */
const DETAILED_ERROR_CODES = new Set(["SPECIFICATION_MOCKUP_CSS_INVALID"]);

export const getApiErrorMessage = (
  error: unknown,
  fallbackMessage: string = API_ERROR_FALLBACK_MESSAGES.default,
) => {
  if (!error) {
    return null;
  }

  if (error instanceof ApiError) {
    if (error.code && DETAILED_ERROR_CODES.has(error.code)) {
      return error.message;
    }

    if (error.code && API_ERROR_MESSAGES[error.code]) {
      return API_ERROR_MESSAGES[error.code];
    }

    return STATUS_ERROR_MESSAGES[error.status] ?? fallbackMessage;
  }

  return fallbackMessage;
};

export function dataLoadFailure(resource: string, error: unknown) {
  if (error instanceof ApiError) {
    if (
      error.status === 401 ||
      (error.status === 403 &&
        [
          "MFA_REQUIRED",
          "PASSWORD_CHANGE_REQUIRED",
          "INITIAL_PASSWORD_EXPIRED",
          "CSRF_TOKEN_INVALID",
          "INVALID_CSRF_TOKEN",
        ].includes(error.code ?? ""))
    ) {
      return { message: getApiErrorMessage(error), canRetry: false };
    }
    if (error.status === 403) {
      return {
        message: `${resource}を閲覧する権限がありません。`,
        canRetry: false,
      };
    }
    if (error.status === 404) {
      return {
        message: `${resource}が見つからないか、閲覧できません。`,
        canRetry: false,
      };
    }
  }
  return {
    message: `${resource}を取得できませんでした。通信状態を確認してください。`,
    canRetry: true,
  };
}

export const getLoginApiErrorMessage = (error: unknown) => {
  if (error instanceof ApiError && error.code === "INVALID_CREDENTIALS") {
    return API_ERROR_FALLBACK_MESSAGES.invalidCredentials;
  }

  return getApiErrorMessage(error, API_ERROR_FALLBACK_MESSAGES.login);
};
