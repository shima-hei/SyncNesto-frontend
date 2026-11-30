import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const { outputText } = ts.transpileModule(
  readFileSync(new URL("./orthogonal-route.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.ESNext } },
);
const routerModule = `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`;
const {
  routeConnection,
  orthogonalPreview,
  crossingPath,
  layoutScreenDiagram,
  segmentIsClear,
  moveSegment,
  addBends,
  removeBends,
} = await import(routerModule);

const geometry = ts.transpileModule(
  readFileSync(
    new URL("./screen-diagram-geometry.ts", import.meta.url),
    "utf8",
  ).replace('"./orthogonal-route"', JSON.stringify(routerModule)),
  { compilerOptions: { module: ts.ModuleKind.ESNext } },
).outputText;
const {
  legalScreenMove,
  intersects,
  placeScreenLabels,
  resolveScreenPositions,
} = await import(
  `data:text/javascript;base64,${Buffer.from(geometry).toString("base64")}`
);

const rect = (x, y) => ({ x, y, width: 212, height: 96 });

test("saved collisions are repaired only in the projection and variable-height cards reject a colliding move", () => {
  const saved = new Map([
    [1, { x: 60, y: 80 }],
    [2, { x: 90, y: 85 }],
  ]);
  const defaults = new Map([[3, { x: 90, y: 110 }]]);
  const sizes = new Map([
    [1, { width: 212, height: 142 }],
    [2, { width: 212, height: 101 }],
    [3, { width: 180, height: 96 }],
  ]);
  const { placed, repaired } = resolveScreenPositions(
    sizes,
    defaults,
    saved,
    false,
  );
  assert.deepEqual([...repaired], [2]);
  assert.deepEqual(saved.get(2), { x: 90, y: 85 });
  assert.equal(placed.get(1).y, 80);
  const cards = [...placed.values()];
  for (const [index, card] of cards.entries())
    for (const neighbor of cards.slice(index + 1))
      assert.ok(!intersects(card, neighbor));
  assert.equal(
    legalScreenMove(placed, new Map([[2, { x: 70, y: 170 }]])),
    false,
  );
  assert.equal(
    legalScreenMove(placed, new Map([[2, { x: 510, y: 170 }]])),
    true,
  );
});

test("labels avoid node and label intersections, and a four-sided blockage is not drawn", () => {
  const source = rect(400, 270);
  const target = rect(760, 270);
  const blocked = [
    source,
    target,
    rect(188, 270),
    rect(612, 270),
    rect(400, 174),
    rect(400, 366),
  ];
  assert.equal(routeConnection(source, target, blocked), undefined);
  const route = routeConnection(source, target, [source, target]);
  const labels = placeScreenLabels(
    [
      { key: "first", text: "順方向", points: route.points },
      { key: "second", text: "逆方向", points: [...route.points].reverse() },
      { key: "oversize", text: "長い名称".repeat(20), points: route.points },
    ],
    [source, target],
  );
  assert.ok(labels.has("first"));
  assert.ok(!labels.has("oversize"));
  const all = [...labels.values()];
  for (const [index, label] of all.entries()) {
    assert.ok(![source, target].some((card) => intersects(label, card)));
    assert.ok(!all.slice(index + 1).some((other) => intersects(label, other)));
  }
});
function assertOrthogonal(points) {
  assert.ok(points.length > 1);
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1];
    const b = points[index];
    assert.ok((a.x === b.x) !== (a.y === b.y));
  }
}

test("orthogonal routes avoid intervening nodes and handle self-loops and drag previews", () => {
  const start = rect(30, 130);
  const end = rect(630, 130);
  const blocker = rect(320, 110);
  const all = [start, end, blocker];
  for (const points of [
    routeConnection(start, end, all).points,
    routeConnection(start, start, all).points,
    orthogonalPreview(start, { x: 620, y: 290 }, all),
  ]) {
    assertOrthogonal(points);
    for (let index = 1; index < points.length; index++)
      assert.ok(segmentIsClear(points[index - 1], points[index], all));
  }
});

test("manual segment moves remain rectangular and an invalid route is rejected", () => {
  const straight = [
    { x: 20, y: 45 },
    { x: 155, y: 45 },
  ];
  const bent = addBends(straight, 0);
  assert.equal(bent.length, 6);
  assertOrthogonal(bent);
  assert.deepEqual(removeBends(bent, 2), straight);
  const start = rect(35, 95);
  const end = rect(625, 195);
  const all = [start, end];
  const auto = routeConnection(start, end, all).route;
  const manual = { ...auto, points: moveSegment(auto.points, 1, 400) };
  assertOrthogonal(manual.points);
  assertOrthogonal(routeConnection(start, end, all, { manual }).points);
  const moved = rect(45, 140);
  assertOrthogonal(
    routeConnection(moved, end, [moved, end], { manual }).points,
  );
  const obstacle = rect(320, 110);
  assert.equal(
    routeConnection(start, end, [...all, obstacle], { manual }),
    undefined,
  );
  assert.equal(
    crossingPath(
      [
        { x: 0, y: 25 },
        { x: 60, y: 25 },
      ],
      [
        [
          { x: 30, y: 0 },
          { x: 30, y: 60 },
        ],
      ],
    ),
    "M 0 25 L 26 25 M 34 25 L 60 25",
  );
});

test("20, 50 and 100 nodes retain orthogonality with branches, cycles and disconnected nodes", (context) => {
  for (const count of [20, 50, 100]) {
    const ids = Array.from({ length: count }, (_, index) => index);
    const edges = ids
      .slice(0, -5)
      .map((source_id) => ({ source_id, target_id: source_id + 1 }));
    edges.push(
      { source_id: 2, target_id: 0 },
      { source_id: 2, target_id: 6 },
      { source_id: 2, target_id: 6 },
      { source_id: 8, target_id: 8 },
      { source_id: 6, target_id: 2 },
    );
    const start = performance.now();
    const positions = layoutScreenDiagram(ids, edges, false);
    assert.equal(positions.size, count);
    const nodes = ids.map((id) =>
      rect(positions.get(id).x, positions.get(id).y),
    );
    let routed = 0;
    for (const { source_id, target_id } of edges) {
      const result = routeConnection(nodes[source_id], nodes[target_id], nodes);
      if (!result) continue;
      routed++;
      assertOrthogonal(result.points);
      for (let index = 1; index < result.points.length; index++)
        assert.ok(
          segmentIsClear(result.points[index - 1], result.points[index], nodes),
        );
    }
    assert.equal(routed, edges.length);
    context.diagnostic(
      `${count} nodes, ${routed} routes, ${(performance.now() - start).toFixed(1)}ms`,
    );
  }
});
