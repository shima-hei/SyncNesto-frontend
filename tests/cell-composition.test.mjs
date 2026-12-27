import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScript } from "./load-typescript.mjs";

const { guardCellComposition } = loadTypeScript(
  new URL("../lib/tables/cell-composition.ts", import.meta.url),
);

function dispatch(key, nativeEvent, composing) {
  const calls = [];
  const guarded = guardCellComposition(
    {
      key,
      nativeEvent,
      preventDefault: () => calls.push("prevent"),
      stopPropagation: () => calls.push("stop"),
    },
    composing,
  );
  return { guarded, calls };
}

test("変換中のEnter・Tabだけ既定動作を止め、候補選択・取消はIMEに渡す", () => {
  for (const key of ["Enter", "Tab", "ArrowDown", "Escape"]) {
    assert.deepEqual(dispatch(key, { isComposing: true }), {
      guarded: true,
      calls: ["Enter", "Tab"].includes(key) ? ["prevent", "stop"] : ["stop"],
    });
    assert.deepEqual(dispatch(key, { isComposing: false }), {
      guarded: false,
      calls: [],
    });
  }
});

test("変換状態がkeyCodeまたは編集中のフラグだけでもセルを移動しない", () => {
  for (const ev of [
    dispatch("Tab", { keyCode: 229 }),
    dispatch("Tab", {}, true),
  ]) {
    assert.deepEqual(ev, { guarded: true, calls: ["prevent", "stop"] });
  }
});
