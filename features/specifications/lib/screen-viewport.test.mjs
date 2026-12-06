import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const { outputText } = ts.transpileModule(
  readFileSync(new URL("./screen-viewport.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.ESNext } },
);
const { fitScreenView, readScreenViewport, revealScreenBounds, zoomAround } =
  await import(
    `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
  );

test("fit centers tall and wide diagrams and accounts for signed route coordinates", () => {
  const area = { width: 800, height: 500 };
  for (const bounds of [
    { x: -56, y: 12, width: 280, height: 4800 },
    { x: 22, y: -28, width: 3500, height: 230 },
    { x: 160, y: 210, width: 212, height: 96 },
  ]) {
    const { x, y, zoom } = fitScreenView(area, bounds);
    assert.ok(Math.abs(x + (bounds.x + bounds.width / 2) * zoom - 400) < 0.001);
    assert.ok(
      Math.abs(y + (bounds.y + bounds.height / 2) * zoom - 250) < 0.001,
    );
    assert.ok(x + bounds.x * zoom >= 28 - 0.001);
    assert.ok(y + bounds.y * zoom >= 28 - 0.001);
  }
  assert.equal(
    fitScreenView(area, { x: 0, y: 0, width: 1e5, height: 1e5 }).zoom,
    0.04,
  );
});

test("wheel zoom preserves the world point under the cursor after clamping", () => {
  const before = { x: -112, y: 187, zoom: 0.63 };
  const anchor = { x: 380, y: 227 };
  for (const zoom of [0.1, 1, 20, 0.001]) {
    const after = zoomAround(before, anchor, zoom);
    for (const axis of ["x", "y"])
      assert.ok(
        Math.abs(
          (anchor[axis] - before[axis]) / before.zoom -
            (anchor[axis] - after[axis]) / after.zoom,
        ) < 0.001,
      );
    assert.ok(after.zoom >= 0.04 && after.zoom <= 2);
  }
});

test("revealing a partially clipped node only pans as far as necessary", () => {
  const view = { x: -105, y: 0, zoom: 0.5 };
  const bounds = { x: 210, y: 150, width: 212, height: 96 };
  const area = { width: 520, height: 350 };
  const revealed = revealScreenBounds(view, area, bounds);
  assert.deepEqual(revealed, { x: -93, y: 0, zoom: 0.5 });
  assert.equal(revealScreenBounds(revealed, area, bounds), revealed);
  for (const malformed of [
    "invalid",
    "null",
    '{"x":0,"y":2,"zoom":"1"}',
    '{"x":0,"y":2,"zoom":25}',
  ])
    assert.equal(readScreenViewport(malformed), undefined);
});
