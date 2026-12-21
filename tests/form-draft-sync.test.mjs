import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";
const { createFormDraftSync, sameDraftContent } = loadTypeScript(
  new URL("../lib/draft/form-draft-sync.ts", import.meta.url),
);

const payload = (title) => ({ content: { title } });
const original = { ...payload("前"), id: 7, version: 3 };
const fixture = (extra = {}) => {
  const state = {
    row: original,
    calls: [],
    status: [],
    accepted: [],
    active: true,
  };
  const queue = createFormDraftSync({
    active: () => state.active,
    notify: (value) => state.status.push(value),
    read: async () => state.row,
    put: async (body) => {
      state.calls.push([
        "put",
        body.draft_id,
        body.version,
        body.content.title,
      ]);
      state.row = { ...state.row, ...body, version: state.row.version + 1 };
      return state.row;
    },
    remove: async (id, version) => {
      state.calls.push(["delete", id, version]);
      state.row = undefined;
    },
    accept: (x) => state.accepted.push(x?.version),
    failure: (error) => error.message,
    ...extra,
  });
  queue.start(original);
  return { state, save: (body) => queue.enqueue(original, body) };
};

test("端末とサーバーの下書きは項目の並びを無視し、本文と配列順の違いを区別する", () => {
  const local = { title: "端末", content: { ids: [1, 2], text: "内容" } };
  assert.equal(
    sameDraftContent(local, {
      content: { text: "内容", ids: [1, 2] },
      title: "端末",
    }),
    true,
  );
  assert.equal(sameDraftContent(local, { ...local, title: "別の入力" }), false);
  assert.equal(
    sameDraftContent(local, {
      ...local,
      content: { ...local.content, ids: [2, 1] },
    }),
    false,
  );
});

test("下書きの復元で再送せず、保存中は最後の変更だけを確定した版に続ける", async () => {
  const { state, save } = fixture();
  await save(payload("前"));
  const pending = save(payload("更新"));
  await Promise.resolve();
  await Promise.all([pending, save(payload("途中")), save(payload("最後"))]);
  assert.deepEqual(state.calls, [
    ["put", 7, 3, "更新"],
    ["put", 7, 4, "最後"],
  ]);
  assert.deepEqual(state.accepted, [4, 5]);
});

test("下書きの保存を待ってから削除し、他の画面で更新された下書きは残す", async () => {
  const { save, state } = fixture();
  const pending = save(payload("更新"));
  await Promise.resolve();
  await Promise.all([pending, save(null)]);
  assert.deepEqual(state.calls, [
    ["put", 7, 3, "更新"],
    ["delete", 7, 4],
  ]);
  const second = fixture();
  second.state.row = { ...original, version: 4 };
  await second.save(null);
  assert.deepEqual(second.state.calls, []);
  assert.equal(second.state.status.at(-1), "conflict");
});

test("作成直前の競合では未作成条件を送信し、他の版で続行しない", async () => {
  const calls = [];
  const queue = createFormDraftSync({
    active: () => true,
    read: async () => undefined,
    put: async (body) => {
      calls.push(body);
      throw new Error("conflict");
    },
    remove: assert.fail,
    accept: assert.fail,
    notify: (state) => calls.push(state),
    failure: (error) => error.message,
  });
  await queue.enqueue(undefined, payload("作成"));
  await queue.enqueue(original, payload("再入力"));
  await queue.enqueue(original, null);
  assert.deepEqual(calls, [
    "pending",
    { ...payload("作成"), draft_id: null, version: null },
    "conflict",
  ]);
});

test("保存結果が不明なら内容と版を読戻し、一致時だけ次の編集を許す", async () => {
  for (const match of [true, false]) {
    let attempts = 0;
    const { save, state } = fixture({
      put: async (body) => {
        attempts++;
        state.row = {
          ...original,
          ...payload(match ? body.content.title : "別の入力"),
          version: 4,
        };
        throw new Error("unknown");
      },
    });
    await save(payload("更新"));
    assert.equal(state.status.at(-1), match ? "success" : "unknown");
    assert.deepEqual(state.accepted, match ? [4] : []);
    if (!match) await save(payload("次"));
    assert.equal(attempts, 1);
  }
});

test("待機中に利用者が変わったら後続の保存と表示更新を中止", async () => {
  const { save, state } = fixture();
  const saving = save(payload("編集中"));
  await Promise.resolve();
  state.active = false;
  await Promise.all([saving, save(payload("別の利用者"))]);
  assert.equal(state.calls.length, 1);
  assert.deepEqual(state.accepted, []);
  assert.deepEqual(state.status, ["pending"]);
});
