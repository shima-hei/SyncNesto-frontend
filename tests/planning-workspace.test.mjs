import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const load = (name) =>
  loadTypeScript(new URL(`../features/tasks/lib/${name}.ts`, import.meta.url));

const {
  getGanttTaskTree,
  groupPlanningTasks,
  selectGanttPhaseRows,
  summarizeGanttTree,
} = load("planning-phases");
const {
  getPlanningHref,
  phaseTaskPages,
  readPhaseTaskPage,
  planningRowAnchor,
} = load("planning-route");
const { estimateDrillHref, readEffortFilter } = load("effort-workspace");
const { buildGanttRows } = load("gantt-rows");

test("計画への復帰では所属タスクと依存の元・先のアンカーだけを使う", () => {
  const base = "/projects/joined/1/planning?planningView=dependencies";
  for (const id of ["task-1", "dependency-2-source", "dependency-2-target"]) {
    const hash = "#planning-" + id;
    assert.equal(planningRowAnchor(base + hash), hash);
  }
  for (const bad of [
    null,
    base,
    "#form",
    "#planning-task-0",
    "#planning-task-1/other",
    "#planning-dependency-1-delete",
    "#a#planning-task-1",
  ]) {
    assert.equal(planningRowAnchor(bad), "");
  }
});

test("工程展開は識別子・頁・表示件数を検証し、URL単独では複数工程を取得しない", () => {
  const active = "unclassified.2.50";
  const saved = active + ",11.3.20,shared.1.100,12.1.500,unclassified.1.20";
  assert.equal(
    phaseTaskPages("11.3.20", active + ",11.3.20").get("unclassified")?.page,
    2,
  );
  assert.deepEqual(
    [...phaseTaskPages(active, saved)],
    [
      ["11", { page: 3, pageSize: 20 }],
      ["shared", { page: 1, pageSize: 100 }],
      ["unclassified", { page: 2, pageSize: 50 }],
    ],
  );
  assert.deepEqual(
    [...phaseTaskPages("11.2.20", saved)],
    [["11", { page: 2, pageSize: 20 }]],
  );
  for (const raw of [
    "",
    "-1.1.20",
    "2147483648.1.50",
    "11.0.20",
    "11.2147483647.100",
    "shared.1.30",
    saved,
    "11.1.20/../",
    "11.1.020",
  ]) {
    assert.equal(readPhaseTaskPage(raw), undefined);
    assert.equal(phaseTaskPages(raw, saved).size, 0);
  }
});

test("工数分析から見積へは検索・期間を保ち、前の選択タスク・見積頁・旧ビューを引き継がない", () => {
  const params = new URLSearchParams(
    "effortView=summary&estimateTask=42&estimatePage=2&effortSearch=A%26B&effortFrom=2026-02-01&phaseArchived=1&kind=x&kind=y",
  );
  for (const patch of [
    { phase: "11" },
    { assignee: "none" },
    { issue: "missing" },
    { issue: "over" },
    {},
  ]) {
    const filter = { ...readEffortFilter(params), ...patch };
    const href = estimateDrillHref(params, filter);
    assert(href.startsWith("?"));
    const next = new URLSearchParams(href);
    assert.equal(next.get("planningView"), "estimate");
    assert.equal(next.get("phaseArchived"), "1");
    assert.deepEqual(next.getAll("kind"), ["x", "y"]);
    for (const key of ["effortView", "estimateTask", "estimatePage"])
      assert(!next.has(key));
    assert.deepEqual(readEffortFilter(next), filter);
  }
  assert.equal(params.get("estimateTask"), "42");
  assert.equal(params.get("effortView"), "summary");
});

test("追加入力を選んだ親の子孫末尾に一行だけ挿入する", () => {
  const tasks = [
    { id: 1, start_date: "2026-12-01" },
    { id: 2, parent_task_id: 1, start_date: "2026-12-02" },
    { id: 3, parent_task_id: 2, start_date: "2026-12-02" },
    { id: 4, start_date: "2026-12-03" },
    { id: 5, parent_task_id: 4, start_date: "2026-12-03" },
  ];
  const options = {
    tasks,
    phases: [],
    collapsed: new Set(),
    collapsedGroups: new Set(),
    unscheduledLimits: {},
    rootPhaseKey: () => "unclassified",
  };
  const keys = (input) =>
    buildGanttRows(input).logicalRows.map((row) => row.key);
  assert.deepEqual(keys(options), ["unclassified", 1, 2, 3, 4, 5]);
  const inlineCreate = { anchorId: 1, parentTaskId: 1 };
  assert.deepEqual(keys({ ...options, inlineCreate }), [
    "unclassified",
    1,
    2,
    3,
    "create",
    4,
    5,
  ]);
  assert.deepEqual(
    keys({ ...options, inlineCreate, collapsed: new Set([1]) }),
    ["unclassified", 1, 4, 5],
  );
});

test("日付変更で当該行と祖先を集約し直し、別の枝を再利用する", () => {
  const tasks = [
    { id: 1, start_date: "2026-12-01" },
    { id: 2, parent_task_id: 1, due_date: "2026-12-05" },
    { id: 3, start_date: "2026-12-03" },
  ];
  const before = summarizeGanttTree(tasks);
  const after = summarizeGanttTree([
    tasks[0],
    { ...tasks[1], due_date: "2026-12-09" },
    tasks[2],
  ]);
  assert.equal(after.get(1).end, "2026-12-09");
  assert.notEqual(after.get(1), before.get(1));
  assert.notEqual(after.get(2), before.get(2));
  assert.equal(after.get(3), before.get(3));
});

test("ガントの順序で親タスクと配下の行をまとめる", () => {
  const tasks = [
    { id: 5, parent_task_id: 2 },
    { id: 2 },
    { id: 1 },
    { id: 4, parent_task_id: 2 },
    { id: 3, parent_task_id: 99 },
  ];
  const tree = getGanttTaskTree(tasks);
  assert.deepEqual(
    tree.map(({ task }) => task.id),
    [2, 1, 3],
  );
  assert.deepEqual(
    tree[0].children.map(({ task }) => task.id),
    [5, 4],
  );
});

test("未日程の初期表示に直近の登録と必要な親を残し、空の工程も表示する", () => {
  const tasks = [
    { id: 1 },
    { id: 2 },
    { id: 3 },
    { id: 4 },
    { id: 5, start_date: "2026-11-17", parent_task_id: 4 },
    { id: 6 },
  ];
  const result = selectGanttPhaseRows(tasks, 2, 6);
  assert.deepEqual(
    result.shown.map((task) => task.id),
    [1, 2, 4, 5, 6],
  );
  assert.equal(result.remaining, 1);
  assert.deepEqual(
    groupPlanningTasks(
      [],
      [
        { id: 7, name: "空の工程", archived_at: null },
        { id: 8, name: "旧工程", archived_at: "2026-11-16" },
      ],
      true,
    ),
    [{ key: "phase:7", label: "空の工程", tasks: [] }],
  );
});

test("ガントの旧入口から計画に期間・担当・要件・概要の戻り先を引き継ぐ", () => {
  const query = new URLSearchParams({
    tab: "gantt",
    ganttStartDate: "2026-11-01",
    ganttEndDate: "2026-11-30",
    ganttRangeMode: "custom",
    ganttDisplayUnit: "week",
    ganttAssigneeId: "8",
    ganttRequirementId: "12",
    overviewReturn: "/projects/joined/7?overviewView=schedule",
    q: "一覧の検索語",
    status: "todo",
  });
  const url = new URL(getPlanningHref(7, query), "https://syncnesto.invalid");
  assert.equal(url.pathname, "/projects/joined/7/planning");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    ganttStartDate: "2026-11-01",
    ganttEndDate: "2026-11-30",
    ganttRangeMode: "custom",
    ganttDisplayUnit: "week",
    assigneeId: "8",
    requirementId: "12",
    overviewReturn: "/projects/joined/7?overviewView=schedule",
  });
  assert.equal(
    getPlanningHref(7, new URLSearchParams("assignee=me")),
    "/projects/joined/7/planning?assignee=me",
  );
  assert.equal(
    getPlanningHref(
      7,
      new URLSearchParams("assignee=me&assigneeId=&ganttAssigneeId=8"),
    ),
    "/projects/joined/7/planning?assigneeId=",
  );
});

test("既存の親子・工程順を保持して工程、共通、未分類に一度ずつまとめる", () => {
  const tasks = [
    { id: 1, phase_scope: "unclassified", start_date: "2026-11-16" },
    { id: 2, phase_scope: "phase", phase_id: 3, parent_task_id: 1 },
    { id: 3, phase_scope: "shared" },
    { id: 4, phase_scope: "phase", phase_id: 2 },
    { id: 5, phase_scope: "phase", phase_id: 3 },
    { id: 6 },
    { id: 7, phase_scope: "phase", phase_id: 9 },
  ];
  const groups = groupPlanningTasks(tasks, [
    { id: 3, name: "設計" },
    { id: 2, name: "検証", archived_at: "2026-11-12" },
  ]);
  assert.deepEqual(
    groups.map(({ label, tasks }) => [label, tasks.map(({ id }) => id)]),
    [
      ["設計", [2, 5]],
      ["検証（アーカイブ済み）", [4]],
      ["共通作業", [3]],
      ["未分類", [1, 6]],
      ["工程 #9", [7]],
    ],
  );
  assert.equal(groups[0].tasks[0], tasks[1]);
});

test("親子の自己工数・明示0・未入力を数え、ロールアップを重複させない", () => {
  const tasks = [
    {
      id: 1,
      estimated_basis: "own",
      estimated_minutes: 90,
      start_date: "2028-02-28",
    },
    {
      id: 2,
      parent_task_id: 1,
      estimated_basis: "rollup",
      estimated_minutes: 60,
      due_date: "2028-03-01",
    },
    {
      id: 3,
      parent_task_id: 2,
      estimated_basis: "own",
      estimated_minutes: 60,
      start_date: "2028-02-29",
      due_date: "2028-02-29",
    },
    { id: 4, parent_task_id: 2, estimated_basis: "own", estimated_minutes: 0 },
    {
      id: 5,
      parent_task_id: 1,
      estimated_basis: "own",
      estimated_minutes: null,
    },
    { id: 6, parent_task_id: 1, estimated_minutes: 30 },
  ];
  const summaries = summarizeGanttTree(tasks);
  const parent = summaries.get(1);
  assert.equal(parent.start, "2028-02-28");
  assert.equal(parent.end, "2028-03-01");
  assert.equal(parent.undated, 5);
  assert.deepEqual(parent.estimate, {
    minutes: 150,
    entered: 3,
    missing: 1,
    unreviewed: 1,
  });
  assert.deepEqual(summaries.get(2).estimate, {
    minutes: 60,
    entered: 2,
    missing: 0,
    unreviewed: 0,
  });
});

test("折り畳んだ未日程の親は表示上限を超えても再展開できる", () => {
  const tasks = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const result = selectGanttPhaseRows(tasks, 1, undefined, new Set([3]));
  assert.deepEqual(
    result.shown.map((task) => task.id),
    [1, 3],
  );
  assert.equal(result.remaining, 1);
});
