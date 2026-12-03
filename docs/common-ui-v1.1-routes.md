# 共通UI v1.1 のルート別適用表

App Router の `page.tsx` と2026年12月2日のローカルビルドを照合した。77ページのうち、機能固有の業務操作は既存実装と認可を使用する。表は適用範囲を示す。ブラウザで検証した代表経路は受け入れ報告に記載する。

## 内部・管理（53ページ）

| URL | テンプレート | 既存の認可境界 | 適用 |
| --- | --- | --- | --- |
| `/account` | Settings | 認証済みアカウントと操作別の再認証 | アカウントのカテゴリ |
| `/entry` | 専用画面 | 既存ログイン・スコープ・拒否 | 共通シェルの認証状態 |
| `/forbidden` | 専用画面 | 既存ログイン・スコープ・拒否 | 共通シェルの認証状態 |
| `/notifications` | Collection | 内部セッション・機能別権限 | 共通ヘッダー・既存の一覧や検索 |
| `/organization/audit-logs` | Collection | 組織管理権限 | 共通ヘッダー・既存監査一覧 |
| `/organization` | Settings / Collection | 組織管理権限 | 組織カテゴリ |
| `/` | Dashboard | 内部セッション・組織 | ホーム／自分の作業の共通ヘッダー |
| `/projects/joined/[projectId]/activities` | Collection | 機能別の案件権限 | 案件ヘッダー・既存操作 |
| `/projects/joined/[projectId]/artifact-publications` | Collection / Detail | 対象成果物・公開／承認権限 | 案件ヘッダー・固定版管理 |
| `/projects/joined/[projectId]/artifact-releases` | Collection / Detail | 対象成果物・公開／承認権限 | 案件ヘッダー・固定版管理 |
| `/projects/joined/[projectId]/documents/[documentId]/edit` | Document | 資料操作の既存権限 | 資料テンプレート・検索条件つきの戻り先 |
| `/projects/joined/[projectId]/documents/[documentId]` | Document | 資料操作の既存権限 | 資料テンプレート・検索条件つきの戻り先 |
| `/projects/joined/[projectId]/documents/new` | Document | 資料操作の既存権限 | 資料テンプレート・検索条件つきの戻り先 |
| `/projects/joined/[projectId]/documents` | Collection | 資料操作の既存権限 | 資料テンプレート・検索条件つきの戻り先 |
| `/projects/joined/[projectId]/fixed-approvals/[approvalId]` | Detail | 依頼種別・対象版・操作別権限 | 要件ナビ・既存レビュー／承認／検証画面 |
| `/projects/joined/[projectId]/fixed-approvals` | Collection | 依頼種別・対象版・操作別権限 | 要件ナビ・既存レビュー／承認／検証画面 |
| `/projects/joined/[projectId]/members` | Collection | 機能別の案件権限 | 案件ヘッダー・既存操作 |
| `/projects/joined/[projectId]/navigation` | Settings | 案件メニュー設定権限 | 表示順・入口設定の保存 |
| `/projects/joined/[projectId]` | Dashboard | 案件閲覧 | 案件概要・1行ヘッダー |
| `/projects/joined/[projectId]/planning` | Workspace / Collection / Dashboard | 計画閲覧または変更権限 | 計画の左ナビ・既存のガント／工程／工数 |
| `/projects/joined/[projectId]/requirement-verdicts/[requestId]` | Detail | 依頼種別・対象版・操作別権限 | 要件ナビ・既存レビュー／承認／検証画面 |
| `/projects/joined/[projectId]/requirement-verifications/[planId]` | Detail | 依頼種別・対象版・操作別権限 | 要件ナビ・既存レビュー／承認／検証画面 |
| `/projects/joined/[projectId]/requirement-workflow/[requestId]` | Detail | 依頼種別・対象版・操作別権限 | 要件ナビ・既存レビュー／承認／検証画面 |
| `/projects/joined/[projectId]/requirements/[documentId]/edit` | Document / Settings | 要件閲覧または変更権限 | 要件ナビ・本文タブでは章の目次を統合 |
| `/projects/joined/[projectId]/requirements/[documentId]/items/[requirementId]/edit` | Document / Settings | 要件閲覧または変更権限 | 要件ナビ・本文タブでは章の目次を統合 |
| `/projects/joined/[projectId]/requirements/[documentId]/items/[requirementId]` | Detail | 要件閲覧または変更権限 | 要件ナビ・本文タブでは章の目次を統合 |
| `/projects/joined/[projectId]/requirements/[documentId]/items/new` | Document / Settings | 要件閲覧または変更権限 | 要件ナビ・本文タブでは章の目次を統合 |
| `/projects/joined/[projectId]/requirements/[documentId]` | Document | 要件閲覧または変更権限 | 要件ナビ・本文タブでは章の目次を統合 |
| `/projects/joined/[projectId]/requirements/new` | Document / Settings | 要件閲覧または変更権限 | 要件ナビ・本文タブでは章の目次を統合 |
| `/projects/joined/[projectId]/requirements` | Collection | 要件閲覧または変更権限 | 要件ナビ・本文タブでは章の目次を統合 |
| `/projects/joined/[projectId]/specifications/[specificationId]/edit` | Detail / Settings | 設計閲覧または変更権限 | 案件ヘッダー・設計編集 |
| `/projects/joined/[projectId]/specifications/[specificationId]` | Detail / Document | 設計閲覧、変更操作は既存の権限 | PR #98の仕様書・作図 |
| `/projects/joined/[projectId]/specifications/new` | Detail / Settings | 設計閲覧または変更権限 | 案件ヘッダー・設計編集 |
| `/projects/joined/[projectId]/specifications` | Dashboard / Workspace / Collection | 設計閲覧、変更操作は既存の権限 | PR #98の設計タブと各ツリー |
| `/projects/joined/[projectId]/tasks/[taskId]` | Detail / Settings | タスク閲覧または変更権限 | 一覧／ボード・既存階層と属性 |
| `/projects/joined/[projectId]/tasks/new` | Detail / Settings | タスク閲覧または変更権限 | 一覧／ボード・既存階層と属性 |
| `/projects/joined/[projectId]/tasks` | Collection / Workspace | タスク閲覧または変更権限 | 一覧／ボード・既存階層と属性 |
| `/projects/joined/[projectId]/test-cases` | Workspace / Dashboard / Collection | 設計閲覧・編集・実行の個別権限 | テストの左ナビ、実行結果の広幅シート |
| `/projects/joined/[projectId]/test-designs/[designId]` | Workspace | 設計閲覧・編集・実行の個別権限 | テストの左ナビ、実行結果の広幅シート |
| `/projects/joined/[projectId]/test-designs` | Collection | 設計閲覧・編集・実行の個別権限 | テストの左ナビ、実行結果の広幅シート |
| `/projects/joined/[projectId]/trash` | Collection | 機能別の案件権限 | 案件ヘッダー・既存操作 |
| `/projects/joined` | Collection | 内部セッション・機能別権限 | 共通ヘッダー・既存の一覧や検索 |
| `/projects/management/[projectId]/members` | Detail / Collection | 組織の案件管理権限 | 共通ヘッダー・既存案件管理 |
| `/projects/management/[projectId]` | Detail / Collection | 組織の案件管理権限 | 共通ヘッダー・既存案件管理 |
| `/projects/management/new` | Settings | 組織の案件管理権限 | 共通ヘッダー・既存案件管理 |
| `/projects/management` | Collection | 組織の案件管理権限 | 共通ヘッダー・既存案件管理 |
| `/search` | Collection | 内部セッション・機能別権限 | 共通ヘッダー・既存の一覧や検索 |
| `/system` | Dashboard | システム管理レイアウト | 管理レールのラベルと共通ヘッダー |
| `/system/tenants/[tenantId]` | Settings / Detail | システム管理レイアウト | 管理レールのラベルと共通ヘッダー |
| `/system/tenants` | Collection | システム管理レイアウト | 管理レールのラベルと共通ヘッダー |
| `/system/users/[userId]` | Settings / Detail | システム管理レイアウト | 管理レールのラベルと共通ヘッダー |
| `/system/users/new` | Settings / Detail | システム管理レイアウト | 管理レールのラベルと共通ヘッダー |
| `/system/users` | Collection | システム管理レイアウト | 管理レールのラベルと共通ヘッダー |

## ゲスト共有（12ページ）

| URL | テンプレート | 既存の認可境界 | 適用 |
| --- | --- | --- | --- |
| `/shared/account` | ゲスト専用 | 共有ワークスペース・公開対象の個別認可 | ゲスト専用ナビ |
| `/shared/comments` | ゲスト専用 | 共有ワークスペース・公開対象の個別認可 | ゲスト専用ナビ |
| `/shared/decisions` | ゲスト専用 | 共有ワークスペース・公開対象の個別認可 | ゲスト専用ナビ |
| `/shared/notifications` | ゲスト専用 | 共有ワークスペース・公開対象の個別認可 | ゲスト専用ナビ |
| `/shared` | ゲスト専用 | 共有ワークスペース・公開対象の個別認可 | ゲスト専用ナビ |
| `/shared/projects/[participationId]` | ゲスト専用 | 共有ワークスペース・公開対象の個別認可 | ゲスト専用ナビ |
| `/shared/projects` | ゲスト専用 | 共有ワークスペース・公開対象の個別認可 | ゲスト専用ナビ |
| `/shared/publications/[publicationId]/approval-requests/[approvalId]` | ゲスト専用 | 共有ワークスペース・公開対象の個別認可 | ゲスト専用ナビ |
| `/shared/publications/[publicationId]` | ゲスト専用 | 共有ワークスペース・公開対象の個別認可 | ゲスト専用ナビ |
| `/shared/publications/[publicationId]/requirement-approvals/[requestId]` | ゲスト専用 | 共有ワークスペース・公開対象の個別認可 | ゲスト専用ナビ |
| `/shared/publications/[publicationId]/requirement-reviews/[requestId]` | ゲスト専用 | 共有ワークスペース・公開対象の個別認可 | ゲスト専用ナビ |
| `/shared/publications` | ゲスト専用 | 共有ワークスペース・公開対象の個別認可 | ゲスト専用ナビ |

## 認証・公開（12ページ）

| URL | テンプレート | 既存の認可境界 | 適用 |
| --- | --- | --- | --- |
| `/confirm-email-change` | 既存認証・公開 | 公開ルートまたはフロー固有の検証 | 専用画面 |
| `/forgot-password` | 既存認証・公開 | 公開ルートまたはフロー固有の検証 | 専用画面 |
| `/guest-invitations/[invitationId]` | 既存認証・公開 | 公開ルートまたはフロー固有の検証 | 専用画面 |
| `/initial-password` | 既存認証・公開 | 公開ルートまたはフロー固有の検証 | 専用画面 |
| `/login` | 既存認証・公開 | 公開ルートまたはフロー固有の検証 | 専用画面 |
| `/mcp/authorize` | 既存認証・公開 | 公開ルートまたはフロー固有の検証 | 専用画面 |
| `/mfa` | 既存認証・公開 | 公開ルートまたはフロー固有の検証 | 専用画面 |
| `/mfa/recover` | 既存認証・公開 | 公開ルートまたはフロー固有の検証 | 専用画面 |
| `/privacy` | 既存認証・公開 | 公開ルートまたはフロー固有の検証 | 専用画面 |
| `/reset-password` | 既存認証・公開 | 公開ルートまたはフロー固有の検証 | 専用画面 |
| `/support` | 既存認証・公開 | 公開ルートまたはフロー固有の検証 | 専用画面 |
| `/terms` | 既存認証・公開 | 公開ルートまたはフロー固有の検証 | 専用画面 |

## 同一ルート内の表示切替

- 設計の `kind` と `view` はPR #98の作業領域で切り替える。画面構成、画面一覧、共通レイアウトでは同じ構成ツリーを使う。APIの分類とDBのモデル・スキーマは設計画面の既存操作を使う。
- 計画の `planningView` は左のリンクで切り替える。旧 `planningView=effort` と `effortView` の読み込みも既存処理に従う。
- タスクの一覧／ボード、テスト実行／進捗、文書内の本文や履歴はローカル表示切替として残す。
- 組織管理のメンバーと設定は既存の `tab` を保つ。アカウントのカテゴリは権限や機能フラグに応じたアンカー。
