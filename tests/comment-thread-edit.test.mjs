import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import { loadTypeScript } from "./load-typescript.mjs";

const { ApiError } = loadTypeScript(
  new URL("../lib/api/error.ts", import.meta.url),
);
const { commentReadState } = loadTypeScript(
  new URL("../lib/comments/read-state.ts", import.meta.url),
);

test("再取得が拒否されたらキャッシュ済みのコメントを除外し、通信障害時は入力元を維持する", () => {
  const data = [{ id: 1, body: "取得済み本文" }];
  const failure = (status) => new ApiError({ status, message: "取得失敗" });
  for (const status of [401, 403, 404]) {
    assert.deepEqual(commentReadState({ data, error: failure(status) }), {
      unavailable: true,
      comments: [],
    });
  }
  assert.deepEqual(commentReadState({ data, error: failure(503) }), {
    unavailable: false,
    comments: data,
  });
  assert.equal(commentReadState({ error: failure(503) }).unavailable, true);
});

const nodeRequire = createRequire(import.meta.url);
const { outputText } = ts.transpileModule(
  readFileSync(
    new URL(
      "../components/shared/comments/comment-thread-list.tsx",
      import.meta.url,
    ),
    "utf8",
  ),
  {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  },
);

// 同じ行を再描画し、フォームに渡す本文と送信する版を検査する。
function commentRow() {
  const state = [];
  let cursor;
  const dependencies = {
    react: {
      useState(initial) {
        const index = cursor++;
        if (!(index in state)) state[index] = initial;
        return [
          state[index],
          (next) => {
            state[index] =
              typeof next === "function" ? next(state[index]) : next;
          },
        ];
      },
      useRef: (current) => ({ current }),
    },
    "react/jsx-runtime": nodeRequire("react/jsx-runtime"),
    "@/components/ui/button": { Button: "button" },
    "@/components/shared/feedback/empty-state": {},
    "@/components/shared/feedback/loading-state": {},
  };
  const loaded = { exports: {} };
  new Function("require", "module", "exports", outputText)(
    (key) => dependencies[key],
    loaded,
    loaded.exports,
  );
  return (comment, canComment = true) => {
    cursor = 0;
    const observed = {};
    const list = loaded.exports.CommentThreadList({
      comments: [comment],
      getCommentId: (value) => value.id,
      getParentCommentId: () => null,
      isLoading: false,
      canComment,
      editPending: false,
      renderCommentBody: ({ onEdit }) => {
        observed.open = onEdit;
      },
      renderEditForm: (props) => {
        observed.form = props;
      },
    });
    const row = list.props.children[0];
    row.type(row.props);
    return observed;
  };
}

test("同じコメントの再取得や編集の再選択だけで下書きを新しい版に移さない", () => {
  const render = commentRow();
  const original = { id: 1, version: 7, body: "編集元" };
  const newer = { id: 1, version: 8, body: "他の利用者の入力" };
  render(original).open(original);
  assert.equal(render(original).form.conflict, false);
  render(newer).open(newer);
  const { form } = render(newer);
  assert.equal(form.comment, original);
  assert.equal(form.editVersion, 7);
  assert.equal(form.conflict, true);
  assert.equal(render(newer, false).form, undefined);
  form.onClose();
  render(newer).open(newer);
  assert.equal(render(newer).form.editVersion, 8);
  assert.equal(render(newer).form.conflict, false);
});
