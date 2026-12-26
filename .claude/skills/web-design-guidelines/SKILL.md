---
name: web-design-guidelines
description: Review UI code for Web Interface Guidelines compliance. Use when asked to "review my UI", "check accessibility", "audit design", "review UX", or "check my site against best practices".
metadata:
  author: vercel
  version: "1.1.0"
  argument-hint: <file-or-pattern>
---

# Web Interface Guidelines

## Syncnestoでの使い方

> 配布元：vercel-labs/agent-skills `18e8440f8e9eebe072fe1617bf19af957e942a97`（MIT）。この節と、下で「変更」と書いた箇所以外は配布元のまま。

- 既存のデザインルール（`docs/design-system.md`）と共通部品を優先する。
- 英語の表記規則（Title Case、曲線の引用符、`&` の使用、二人称）は日本語の画面に適用しない。
- 50件を超える一覧の仮想化や、URLへの状態保存のための新しい依存は、指摘にとどめる。既存の `useUrlFilterState` などを先に確認する。
- 出力は `ファイル:行` の形を保ち、説明は日本語で書く。

Review files for compliance with Web Interface Guidelines.

## How It Works

1. Read the bundled guidelines at [references/command.md](references/command.md)
2. Read the specified files (or prompt user for files/pattern)
3. Check against all rules in the guidelines
4. Output findings in the terse `file:line` format

## Guidelines Source

The rules are bundled with this skill in the [references/command.md](references/command.md) file. Read that file before each review. Do not fetch rules from the network.

The snapshot is pinned to a specific upstream commit:

Source: https://github.com/vercel-labs/web-interface-guidelines/blob/434b7f91364665f2f733b310ec54809bf8f37937/command.md

SHA-256: `d246b026f4f29b5823a9cc857f9edf3d2507002e055e32040cadeaf3b38e0234`

The file contains all the rules and output format instructions.
Where it says `$ARGUMENTS`, use the files or pattern the user asked to review.

## Updating the Guidelines

変更：配布元の更新手順は、Syncnestoの管理手順に置き換えた。版の固定と監査の手順は、開発ルートの `docs/development/agent-skills.md` に従う。

## Usage

When a user provides a file or pattern argument:
1. Read [references/command.md](references/command.md)
2. Read the specified files
3. Apply all rules from the guidelines
4. Output findings using the format specified in the guidelines

If no files specified, ask the user which files to review.
