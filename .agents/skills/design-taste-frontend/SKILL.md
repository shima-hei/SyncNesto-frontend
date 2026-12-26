---
name: design-taste-frontend
description: Review existing Syncnesto screens for visual hierarchy, alignment, spacing and unnecessary decoration using selected guidance from Taste Skill 2.5.1.
license: MIT
metadata:
  upstream-version: "2.5.1"
  upstream-commit: "952435f63acece7d2fcb4b4d3c1786c1c43603e0"
---

# Taste Skill の画面レビュー

既存の画面、実装、またはスクリーンショットを読み取り専用で確認する。[視覚レビューの観点](references/visual-review.md) を対象画面の用途に合わせて使う。

1. 主要タスクと先に見る情報を特定する。見出し、データ、主要操作の視覚的な順序と実際の操作順序を照合する。
2. 同じ領域の余白と整列、同じ階層の文字サイズや強調、狭い画面での収まりを確認する。表、ツリー、ガントでは既存の情報密度とキーボード操作を基準にする。
3. 装飾、重複ラベル、入れ子のカードがタスクを妨げる箇所を挙げる。所見には画面、状態、根拠、影響を添える。

Syncnestoのデザインルールと既存部品を優先する。広告ページに特有のレイアウト、写真、演出は業務画面の評価基準から外す。ブラウザの証拠が必要な場合は既存のPlaywrightでローカルのテスト環境を確認する。このSkillの範囲はレビュー結果の提示まで。
