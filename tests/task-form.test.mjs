import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const load = (path) => loadTypeScript(new URL(path, import.meta.url));
const mapper = await load("../features/tasks/lib/task-mappers.ts");
const draft = await load("../features/tasks/lib/task-form-draft.ts");
const scope = await load("../features/tasks/lib/task-view-scope.ts");
const effort = await load("../features/tasks/lib/task-effort.ts");
const phaseOptions = await load("../features/tasks/lib/task-phase-options.ts");

test("only the persisted archived phase can be reselected before saving", () => {
  const phases = [
    { id: 9, name: "設計", archived_at: "2026-10-29T00:00:00Z" },
    { id: 10, name: "旧工程", archived_at: "2026-10-29T00:00:00Z" },
    { id: 11, name: "検証", archived_at: null },
  ];
  const editing = phaseOptions.getTaskPhaseOptions(
    phases,
    "phase:11",
    "phase:9",
  );
  assert.equal(
    editing.find((item) => item.value === "phase:9").disabled,
    false,
  );
  assert.equal(
    editing.find((item) => item.value === "phase:10").disabled,
    true,
  );
  const creating = phaseOptions.getTaskPhaseOptions(phases, "phase:9");
  assert.equal(
    creating.find((item) => item.value === "phase:9").disabled,
    true,
  );
  const anotherPage = phaseOptions.getTaskPhaseOptions(
    [],
    "unclassified",
    "phase:9",
  );
  assert.ok(anotherPage.some((item) => item.value === "phase:9"));
});

test("phase and effort metadata are omitted from unrelated updates and old drafts", () => {
  const task = {
    id: 1,
    project_id: 2,
    version: 3,
    task_code: "MANUAL",
    title: "Before",
    phase_scope: "phase",
    phase_id: 9,
    estimated_basis: "unreviewed",
    actual_basis: "rollup",
  };
  const values = mapper.getTaskFormValues(task);
  assert.deepEqual(
    mapper.toTaskUpdate({ ...values, title: "After" }, 3, task),
    { version: 3, title: "After" },
  );
  const old = { ...values };
  for (const key of ["phaseAssignment", "estimatedBasis", "actualBasis"])
    delete old[key];
  const restored = draft.mergeTaskFormDraft(
    { initialValues: old, values: { ...old, title: "Draft" } },
    values,
  );
  assert.equal(restored.phaseAssignment, "phase:9");
  assert.equal(restored.estimatedBasis, "unreviewed");
  assert.deepEqual(
    mapper.toTaskUpdate(
      { ...values, phaseAssignment: "unclassified" },
      3,
      task,
    ),
    { version: 3, phase_assignment: { kind: "unclassified", phase_id: null } },
  );
});

test("effort distinguishes explicit zero, missing and unreviewed values", () => {
  assert.equal(
    effort.formatEffortMetric({
      minutes: 0,
      complete: true,
      missing_count: 0,
      unreviewed_count: 0,
    }),
    "0 分",
  );
  const partial = effort.formatEffortMetric({
    minutes: 120,
    complete: false,
    missing_count: 1,
    unreviewed_count: 2,
  });
  assert.match(partial, /確認済み小計 120 分/);
  assert.match(partial, /未入力1件・未確認2件/);
  assert.equal(
    effort.taskPhaseLabel({
      phase_scope: "phase",
      phase_name: "設計",
      phase_archived: true,
    }),
    "設計（アーカイブ済み）",
  );
});

test("board distinguishes the 100-item boundary, hidden cards, and incomplete results", () => {
  const rows = Array.from({ length: 100 }, () => ({ status: "todo" }));
  rows[0].status = "done";
  rows[1].status = "cancelled";
  rows[2].status = "legacy";
  const result = scope.getBoardTaskScope(rows, 100, true, [
    "todo",
    "done",
    "cancelled",
  ]);
  assert.deepEqual(result, {
    overLimit: false,
    complete: true,
    folded: 2,
    unknown: 1,
    visible: 97,
  });
  assert.equal(
    scope.getBoardTaskScope(rows, 101, true, ["todo"]).overLimit,
    true,
  );
  assert.equal(
    scope.getBoardTaskScope(rows.slice(0, 20), 27, false, ["todo"]).complete,
    false,
  );
  assert.equal(scope.getBoardTaskScope([], 0, true, ["todo"]).complete, true);
});

test("name-only creation uses the adopted defaults and omits the automatic code", () => {
  const body = mapper.toTaskCreate({
    ...mapper.defaultTaskFormValues,
    title: "  確認する  ",
  });
  assert.equal(body.title, "確認する");
  assert.equal(body.task_type, "other");
  assert.equal(body.status, "backlog");
  assert.equal(body.priority, "medium");
  assert.equal(body.progress_percent, 0);
  assert.equal(body.assignee_id, null);
  assert.equal(body.due_date, null);
  assert.equal(Object.hasOwn(body, "task_code"), false);
});

test("renaming preserves hidden legacy values and all requirement relations", () => {
  const current = {
    id: 9,
    version: 3,
    task_code: "MANUAL-KEEP",
    title: "before",
    description: "hidden",
    task_type: "backend",
    status: "in_review",
    priority: "high",
    parent_task_id: 2,
    assignee_id: 4,
    reporter_id: 5,
    start_date: "2026-10-27",
    due_date: "2026-10-30",
    actual_start_date: "2026-10-26",
    actual_end_date: null,
    progress_percent: 40,
    estimated_minutes: 90,
    actual_minutes: 30,
    sort_order: 50,
    tags: ["keep"],
    requirements: [
      { id: 7, relation_type: "tests" },
      { id: 8, relation_type: "implements" },
    ],
  };
  assert.deepEqual(
    mapper.toTaskUpdate(
      { ...mapper.getTaskFormValues(current), title: "after" },
      3,
      current,
    ),
    { version: 3, title: "after" },
  );
  const legacy = { ...current, task_type: null, status: null, priority: null };
  assert.deepEqual(
    mapper.toTaskUpdate(
      { ...mapper.getTaskFormValues(legacy), title: "after" },
      3,
      legacy,
    ),
    { version: 3, title: "after" },
  );
});

test("restoring applies only draft edits over the latest hidden values", () => {
  const initial = {
    ...mapper.defaultTaskFormValues,
    title: "original",
    priority: "low",
  };
  const saved = {
    initialValues: initial,
    values: {
      ...initial,
      title: "unsaved",
      taskCode: "MANUAL-NEW",
      parentTaskId: "4",
      requirementId: "7",
      relationType: "tests",
    },
  };
  const restored = draft.mergeTaskFormDraft(saved, {
    ...initial,
    priority: "high",
    assigneeId: "8",
  });
  assert.equal(restored.title, "unsaved");
  assert.equal(restored.priority, "high");
  assert.equal(restored.assigneeId, "8");
  const payload = mapper.toTaskCreate(restored);
  assert.equal(payload.task_code, "MANUAL-NEW");
  assert.equal(payload.parent_task_id, 4);
  assert.equal(payload.requirement_id, 7);
  assert.equal(payload.relation_type, "tests");
});

test("draft scopes isolate projects, create contexts, and edit resources", () => {
  const initial = mapper.defaultTaskFormValues;
  const keys = [
    draft.getTaskFormDraftScope(1, "create", initial),
    draft.getTaskFormDraftScope(2, "create", initial),
    draft.getTaskFormDraftScope(1, "create", { ...initial, parentTaskId: "9" }),
    draft.getTaskFormDraftScope(1, "create", {
      ...initial,
      requirementId: "9",
    }),
    draft.getTaskFormDraftScope(1, "update", initial, 9),
  ];
  assert.equal(new Set(keys).size, keys.length);
});

test("a saved response may remount the form before draft cleanup without prompting to restore saved input", () => {
  const initial = { ...mapper.defaultTaskFormValues, title: "before" };
  const values = { ...initial, title: "saved title", priority: "high" };
  const stored = { initialValues: initial, values };
  const current = { ...values, assigneeId: "8", progressPercent: "100" };
  assert.equal(draft.hasUnreflectedTaskFormDraft(stored, current), false);
  assert.equal(draft.hasUnreflectedTaskFormDraft(stored, initial), true);
  // 保存失敗・競合や、追加の未保存変更がある場合は復元を残す。
  assert.equal(
    draft.hasUnreflectedTaskFormDraft(stored, { ...current, priority: "low" }),
    true,
  );
  assert.equal(
    draft.hasUnreflectedTaskFormDraft(
      {
        ...stored,
        values: { ...values, description: "unsaved notes" },
      },
      current,
    ),
    true,
  );
});

test("workbench totals count own work once and preserve explicit zero across phase and date filters", async () => {
  const { sumMeasure, filterEffortTasks, initialEffortFilter, hasEffortIssue } =
    await load("../features/tasks/lib/effort-workspace.ts");
  const parent = {
    id: 1,
    task_code: "P",
    title: "親",
    estimated_basis: "rollup",
    estimated_minutes: 600,
    actual_basis: "rollup",
    actual_minutes: 200,
    status: "done",
    remaining_minutes: 120,
  };
  const child = {
    id: 2,
    parent_task_id: 1,
    task_code: "C",
    title: "子",
    phase_scope: "phase",
    phase_id: 7,
    start_date: "2026-11-01",
    due_date: "2026-11-18",
    estimated_basis: "own",
    estimated_minutes: 0,
    actual_basis: "own",
    actual_minutes: 5,
    planned_minutes: 0,
    remaining_minutes: 0,
  };
  const missing = {
    ...child,
    id: 3,
    start_date: null,
    due_date: null,
    estimated_minutes: null,
    actual_minutes: null,
  };
  const pending = {
    ...child,
    id: 4,
    estimated_basis: "unreviewed",
    estimated_minutes: 80,
  };
  const tasks = [parent, child, missing, pending];
  assert.deepEqual(sumMeasure(tasks, "estimated"), {
    minutes: 0,
    entered: 1,
    missing: 1,
    unreviewed: 1,
  });
  assert.deepEqual(sumMeasure(tasks, "remaining"), {
    minutes: 0,
    entered: 3,
    missing: 0,
    unreviewed: 0,
  });
  assert.equal(hasEffortIssue(parent, "over"), false);
  assert.equal(hasEffortIssue(child, "over"), true);
  assert.deepEqual(
    filterEffortTasks(
      tasks,
      { ...initialEffortFilter, issue: "missing" },
      () => "",
    ),
    [missing],
  );
  assert.deepEqual(
    filterEffortTasks(
      tasks,
      {
        ...initialEffortFilter,
        phase: "7",
        from: "2026-11-18",
        to: "2026-11-18",
      },
      () => "",
    ),
    [child, pending],
  );
});

test("method previews round once and distinguish missing, zero and overflow", async () => {
  const { calculateEstimate, estimateFormValues, parseEstimateHours } =
    await load("../features/tasks/lib/task-estimate.ts");
  assert.equal(parseEstimateHours("1.025"), 62);
  assert.equal(parseEstimateHours("1.024999999999999999"), 61);
  assert.equal(parseEstimateHours("0"), 0);
  assert.equal(parseEstimateHours(""), null);
  const draft = estimateFormValues({ task_version: 1, method: "parametric" });
  const product = (quantity, unitHours) =>
    calculateEstimate({ ...draft, quantity, unitHours }).minutes;
  assert.equal(product("", "0"), null);
  assert.equal(product("0", "0.03"), 0);
  assert.equal(product("2.5", "0.03"), 5);
  assert.equal(product("10000", "0.0001"), 60);
  assert.equal(product("99999999", "99999999"), null);
  const analog = calculateEstimate({
    ...draft,
    method: "analogous",
    referenceWork: " 調査 ",
    referenceHours: "0.25",
    factor: "1.1",
  });
  assert.deepEqual(analog, {
    minutes: 17,
    inputs: { reference_work: "調査", reference_minutes: 15, factor: "1.1" },
  });
});

test("worksheet ranges preserve quoted references and reject stale or uneven rectangles", async () => {
  const { bounds, fromTsv, toTsv } = await load(
    "../features/tasks/lib/estimate-worksheet-range.ts",
  );
  const matrix = [
    ['見積根拠\t"初版"\n翌日', "0", "1.25"],
    ["", "2", "3"],
  ];
  assert.deepEqual(fromTsv(toTsv(matrix) + "\r\n"), matrix);
  assert.throws(() => fromTsv("1\t2\n3"));
  assert.throws(() => fromTsv('"閉じていない'));
  const first = { id: 8, field: "optimistic" },
    last = { id: 4, field: "pessimistic" };
  const fields = ["optimistic", "likely", "pessimistic"];
  assert.deepEqual(bounds([8, 4], fields, last, first), {
    top: 0,
    bottom: 1,
    left: 0,
    right: 2,
  });
  assert.equal(bounds([8], fields, first, last), null);
});

test("restored planning fields are excluded from task entry and section saves", () => {
  const current = {
    id: 7,
    version: 4,
    title: "既存",
    task_code: "TASK-007",
    actual_minutes: 30,
    estimated_minutes: 90,
  };
  const values = {
    ...mapper.getTaskFormValues(current),
    title: "改名",
    actualMinutes: "0",
    estimatedMinutes: "",
    estimatedBasis: "rollup",
  };
  const created = mapper.toTaskCreate(values);
  for (const field of [
    "actual_minutes",
    "estimated_minutes",
    "actual_start_date",
    "actual_end_date",
    "estimated_basis",
    "actual_basis",
  ]) {
    assert.equal(Object.hasOwn(created, field), false);
  }
  const patch = (section, input) =>
    mapper.toTaskUpdate(
      mapper.taskSectionValues(section, current, input),
      4,
      current,
    );
  assert.deepEqual(patch("title", values), { version: 4, title: "改名" });
  assert.deepEqual(patch("actual", values), { version: 4, actual_minutes: 0 });
  assert.deepEqual(patch("actual", { ...values, actualMinutes: "" }), {
    version: 4,
    actual_minutes: null,
  });
});

const creation = await load("../features/tasks/lib/task-create-route.ts");
const columns = await load("../features/tasks/lib/task-list-columns.ts");

test("detailed creation carries parent, requirement, phase and return route through navigation", () => {
  const list = "/projects/joined/5/tasks";
  const source =
    "/projects/joined/5/planning?planningView=gantt&ganttAssigneeId=4";
  const draftId = "01234567-0123-4123-a123-0123456789ab";
  const href = creation.getTaskCreateHref(
    5,
    {
      parentTaskId: "83",
      requirementId: "29",
      phaseAssignment: "phase:20",
    },
    source,
    { draftId },
  );
  const url = new URL(href, "https://syncnesto.invalid");
  assert.equal(url.pathname, list + "/new");
  assert.equal(
    creation.readTaskCreateReturn(5, url.searchParams.get("returnTo")),
    source,
  );
  assert.deepEqual(creation.readTaskCreateContext(url.searchParams), {
    parentId: 83,
    requirementId: 29,
    phaseAssignment: "phase:20",
    requirementOrigin: false,
    draftId,
  });
});

test("task creation accepts same-project source routes and discards external or unrelated routes", () => {
  const source = "/projects/joined/5/requirements/22/items/29?tab=related";
  assert.equal(creation.readTaskCreateReturn(5, source), source);
  for (const value of [
    "//example.org/projects/joined/5/tasks",
    "/projects/joined/2/tasks",
    "/projects/joined/5/tasks/new",
    "/projects/joined/5/settings",
  ]) {
    assert.equal(creation.readTaskCreateReturn(5, value), null);
  }
  assert.deepEqual(
    creation.readTaskCreateContext(
      new URLSearchParams(
        "parent=-1&requirement=2147483648&phase=phase:0&draft=invalid",
      ),
    ),
    {
      parentId: null,
      requirementId: null,
      phaseAssignment: null,
      draftId: null,
      requirementOrigin: false,
    },
  );
});

test("list column links retain known values in display order and allow all optional columns to be hidden", () => {
  assert.deepEqual(columns.readTaskListColumns(""), [
    "status",
    "assignee",
    "due",
    "phase",
    "priority",
  ]);
  assert.deepEqual(columns.readTaskListColumns("tags,priority,unknown,tags"), [
    "priority",
    "tags",
  ]);
  assert.deepEqual(columns.readTaskListColumns("none"), []);
});

test("date-only inline editing sends only the chosen date with the original version", () => {
  const task = {
    id: 12,
    project_id: 5,
    version: 7,
    title: "予定",
    task_code: "TASK-012",
    start_date: "2026-12-03",
    due_date: "2026-12-06",
    actual_minutes: 0,
  };
  const input = {
    ...mapper.getTaskFormValues(task),
    dueDate: "2026-12-04",
    actualMinutes: "60",
    title: "別の下書き",
  };
  const contextual = mapper.taskSectionValues("dueDate", task, input);
  assert.deepEqual(mapper.toTaskUpdate(contextual, task.version, task), {
    version: 7,
    due_date: "2026-12-04",
  });
});

test("grid paste fits the visible rectangle and ignores a selection from another page", () => {
  const { planGridPaste } = load("../lib/tables/grid-paste.ts");
  const rows = [1, 2],
    columns = ["id", "title"],
    at = { id: 1, column: "title" };
  assert.deepEqual(
    planGridPaste("更新", rows, columns, at, {
      anchor: at,
      end: { id: 2, column: "title" },
    }),
    [
      { address: at, value: "更新" },
      { address: { id: 2, column: "title" }, value: "更新" },
    ],
  );
  assert.deepEqual(
    planGridPaste("更新", rows, columns, at, {
      anchor: { id: 8, column: "title" },
      end: { id: 9, column: "title" },
    }),
    [{ address: at, value: "更新" }],
  );
  assert.throws(() => planGridPaste("A\tB", rows, columns, at), /このページ/);
  assert.throws(
    () => planGridPaste("A\tB\nC", rows, columns, { id: 1, column: "id" }),
    /列数/,
  );
});

test("task paste preserves empty cells, normalizes typed values and keeps the row version", () => {
  const { planTaskListPaste } = load(
    "../features/tasks/lib/task-list-paste.ts",
  );
  const task = {
    id: 12,
    task_code: "TASK-12",
    title: "既存",
    version: 7,
    status: "todo",
    priority: "medium",
    progress_percent: 20,
    due_date: "2026-12-15",
    assignee_id: 5,
  };
  const cells = [
    { address: { id: 12, column: "status" }, value: "完了" },
    { address: { id: 12, column: "assignee" }, value: "" },
    { address: { id: 12, column: "due" }, value: "2028-02-29" },
  ];
  const plan = (blankMode) =>
    planTaskListPaste({
      cells,
      tasks: new Map([[task.id, task]]),
      before: () => "",
      blankMode,
      assignees: [],
      taskTypes: [],
    });
  assert.deepEqual(
    plan("keep").changes.map(({ data }) => data),
    [
      {
        version: 7,
        status: "done",
        due_date: "2028-02-29",
        progress_percent: 100,
      },
    ],
  );
  assert.deepEqual(
    plan("clear").changes.map(({ data }) => data),
    [
      {
        version: 7,
        status: "done",
        assignee_id: null,
        due_date: "2028-02-29",
        progress_percent: 100,
      },
    ],
  );
});

test("task paste reports protected cells and rejects invalid dates, ambiguous users and a return without a reason", () => {
  const { planTaskListPaste } = load(
    "../features/tasks/lib/task-list-paste.ts",
  );
  const task = {
    id: 12,
    task_code: "TASK-12",
    title: "既存",
    version: 7,
    status: "todo",
    priority: "medium",
    progress_percent: 20,
  };
  const planned = planTaskListPaste({
    cells: [
      { address: { id: 12, column: "id" }, value: "TASK-13" },
      { address: { id: 12, column: "status" }, value: "差し戻し" },
      { address: { id: 12, column: "assignee" }, value: "テスト担当" },
      { address: { id: 12, column: "due" }, value: "2027-02-29" },
    ],
    tasks: new Map([[task.id, task]]),
    before: () => "",
    blankMode: "keep",
    assignees: [
      { value: "7", label: "テスト担当" },
      { value: "19", label: "テスト担当" },
    ],
    taskTypes: [],
  });
  assert.equal(planned.problems.length, 4);
  assert.match(
    planned.rows.find(({ key }) => key === "12:id").error,
    /更新できない/,
  );
  assert.match(
    planned.rows.find(({ key }) => key === "12:due").error,
    /実在する日付/,
  );
  assert.match(
    planned.rows.find(({ key }) => key === "12:assignee").error,
    /一意/,
  );
  assert.match(planned.problems.at(-1), /差し戻し.+理由/);
});

test("task paste accepts active phase keys or names and separates blank values from unclassified", () => {
  const { planTaskListPaste } = load(
    "../features/tasks/lib/task-list-paste.ts",
  );
  const options = [
    { value: "unclassified", label: "未分類" },
    { value: "shared", label: "共通作業" },
    { value: "phase:12", label: "実装" },
    { value: "phase:17", label: "検証" },
    { value: "phase:18", label: "検証" },
  ];
  const task = {
    id: 12,
    task_code: "TASK-12",
    title: "既存",
    version: 7,
    status: "todo",
    phase_scope: "phase",
    phase_id: 5,
  };
  const plan = (value, blankMode = "keep") =>
    planTaskListPaste({
      cells: [{ address: { id: 12, column: "phase" }, value }],
      tasks: new Map([[task.id, task]]),
      before: () => "準備",
      blankMode,
      assignees: [],
      taskTypes: [],
      phases: options,
    });
  for (const input of ["実装", "phase:12", "12"]) {
    const result = plan(input);
    assert.deepEqual(
      result.changes.map(({ data }) => data),
      [{ version: 7, phase_assignment: { kind: "phase", phase_id: 12 } }],
    );
    assert.equal(result.rows[0].after, "実装");
  }
  assert.deepEqual(plan("共通作業").changes[0].data.phase_assignment, {
    kind: "shared",
    phase_id: null,
  });
  assert.deepEqual(plan("").changes, []);
  assert.deepEqual(plan("", "clear").changes[0].data.phase_assignment, {
    kind: "unclassified",
    phase_id: null,
  });
  assert.equal(plan("検証").problems.length, 1);
  assert.equal(plan("phase:19").problems.length, 1);
});

test("a task duplicate keeps sibling placement and estimates but has no completion, actuals or requirement link", () => {
  const source = Object.freeze({
    id: 34,
    project_id: 17,
    version: 8,
    task_code: "TASK-092",
    title: "親の下の作業",
    parent_task_id: 14,
    status: "done",
    progress_percent: 100,
    description: "本文",
    assignee_id: 7,
    reporter_id: 2,
    start_date: "2026-11-01",
    due_date: "2026-11-08",
    estimated_minutes: 120,
    actual_minutes: 135,
    actual_start_date: "2026-11-01",
    actual_end_date: "2026-11-07",
    requirement_id: 92,
    comments: [{ body: "元の履歴" }],
    dependencies: [101],
    tags: ["調整"],
  });
  const result = mapper.toTaskDuplicateCreate(source, 6);
  assert.equal(result.title, "親の下の作業 のコピー");
  assert.equal(result.reporter_id, 6);
  for (const k of [
    "parent_task_id",
    "description",
    "assignee_id",
    "start_date",
    "due_date",
    "estimated_minutes",
    "tags",
  ])
    assert.deepEqual(result[k], source[k]);
  assert.equal(result.status, "backlog");
  assert.equal(result.progress_percent, 0);
  for (const k of [
    "actual_minutes",
    "actual_start_date",
    "actual_end_date",
    "requirement_id",
  ])
    assert.equal(result[k], null);
  for (const k of ["id", "task_code", "version", "comments", "dependencies"])
    assert(!Object.hasOwn(result, k));
});
