import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { createRequestQueue } = loadTypeScript(
  new URL("../lib/api/request-queue.ts", import.meta.url),
);

test("読込中の中断と取得失敗の後も、待機中の読込を登録順に実行する", async () => {
  const request = createRequestQueue(2);
  const abort = new AbortController();
  const signal = new AbortController().signal;
  const started = [];
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const load = (id, s = signal) =>
    request(s, async () => {
      started.push(id);
      await gate;
      s.throwIfAborted();
      if (id === 2) throw new Error("通信失敗");
      return id;
    });
  const checks = Promise.all([
    assert.rejects(load(1, abort.signal), { name: "AbortError" }),
    assert.rejects(load(2), /通信失敗/),
    load(3),
    load(4),
  ]);
  abort.abort();
  assert.deepEqual(started, [1, 2]);
  release();
  assert.deepEqual((await checks).slice(2), [3, 4]);
  assert.deepEqual(started, [1, 2, 3, 4]);
});

test("待機中に無効になった共有画面からは再取得しない", async () => {
  const request = createRequestQueue(1);
  const stale = new AbortController();
  const current = new AbortController();
  let release;
  const first = request(
    current.signal,
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  const cancelled = request(stale.signal, assert.fail);
  const next = request(current.signal, async () => "最新");
  stale.abort();
  await assert.rejects(cancelled, { name: "AbortError" });
  await assert.rejects(request(stale.signal, assert.fail), {
    name: "AbortError",
  });
  release();
  await first;
  assert.equal(await next, "最新");
});
