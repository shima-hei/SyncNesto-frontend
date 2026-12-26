---
name: impeccable
description: Audit existing Syncnesto UI for usability, accessibility, responsive behavior, performance and design-system consistency using Impeccable's manual review guidance.
license: Apache-2.0
metadata:
  upstream-version: "4.12.1"
  upstream-commit: "d0a9235405a0e7878f6dc674679806d580fd5d8e"
---

# Impeccable の手動監査

対象の画面とユーザーの作業を特定し、Syncnestoの既存UIルールを確認する。画面全体の密度や操作状態には [Operateの指針](reference/operate.md) を、認知負荷や操作性の掘り下げには [レビュー基準](reference/critique-rubric.md) の該当部分を使う。

- 実装と、利用できる場合はローカルの表示を確認する。キーボード、可視フォーカス、操作の名前、入力エラー、配色・コントラスト、動きの軽減、幅と文字拡大、ローディングと空状態を、対象の操作に沿って確認する。
- 表示の再計算、高負荷な演出、状態の不一致や共通トークンからの逸脱は、対象UIでの影響を確かめてから指摘する。未計測の性能とコントラストは未確認と記録する。
- 各所見に対象箇所、発生条件、証拠、ユーザーへの影響を添える。操作不能、重大な支障、回避可能な支障、仕上げの順で優先する。
- ブラウザ実測には既存のPlaywrightを使い、ローカルのテスト環境を対象にする。証跡の保存範囲はSyncnesto開発ルートの [成果物管理ルール](../../../../docs/development/artifact-management.md#playwrightの保存) を参照する。監査結果は読み取りの範囲で返す。

この構成で利用できるのは人が追試できる手動レビューで、上流のランチャー、自動検出、ライブ編集、保存・同期、Hookは配布に含めていない。
