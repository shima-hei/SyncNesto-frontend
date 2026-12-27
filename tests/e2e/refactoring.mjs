// 専用案件での操作。各fixtureは独立した編集対象、保存応答の条件、再読込後の値を持つ。
export const surfaces = {
  DesignBrowser: "設計ワークスペース",
  DesignEditor: "設計の補助操作",
  DesignCanvas: "設計図キャンバス",
  ScreenListTable: "画面一覧を検索",
  ScreenDiagramEditor: "表示設定",
  WireframeEditor: "アートボード",
  TasksGanttSection: "ガントの操作",
  PlanningPhaseActions: "工程管理",
  TaskEstimateWorkbench: "工数見積",
  GridBody: "行・列の操作",
  CasesSection: "ケース検索",
};

export async function verifySurface(page, name, fixture, role) {
  const label = surfaces[name];
  if (!label) throw Error(name);
  await page.goto(fixture.url);
  const open = async () => {
    await fixture.open(page);
    await page
      .locator(`[aria-label="${label}"]`)
      .first()
      .waitFor({ state: "attached" });
  };
  await open();
  const field = fixture.field(page);
  if (role === "viewer") {
    if ((await field.isVisible()) && (await field.isEditable()))
      throw Error(name);
    return;
  }
  await field.fill(fixture.value);
  if (fixture.concurrentUpdate) await fixture.concurrentUpdate();
  const [response] = await Promise.all([
    page.waitForResponse(fixture.matchesWrite),
    fixture.save(page),
  ]);
  if (fixture.concurrentUpdate) {
    if (
      response.status() !== 409 ||
      (await response.json()).code !== "VERSION_CONFLICT"
    )
      throw Error(name);
    await fixture.restore(page);
  } else {
    if (!response.ok()) throw Error(name);
    await page.reload();
    await open();
  }
  if ((await fixture.field(page).inputValue()) !== fixture.value)
    throw Error(name);
}

// 独立した表示確認。各操作は新しいページから開始する。
export async function exerciseSurface(page, name, role) {
  const label = (text) => page.getByLabel(text, { exact: true }).first();
  const button = (text) =>
    page.getByRole("button", { name: text, exact: true }).first();
  const viewer = role === "viewer";
  const check = async (control) => {
    if (viewer) {
      if ((await control.isVisible()) && (await control.isEnabled()))
        throw Error("閲覧者の操作が有効");
      return;
    }
    await control.click();
  };
  const search = async (text) => {
    const field = label(text);
    await field.fill("ログイン");
    if ((await field.inputValue()) !== "ログイン") throw Error(text);
    await field.press("Escape");
  };
  switch (name) {
    case "DesignBrowser":
      return search("API一覧を検索");
    case "DesignEditor":
      return check(button("編集"));
    case "DesignCanvas":
      await button("拡大").click();
      await page
        .getByText(/1[1-9]\d%/)
        .first()
        .waitFor();
      return;
    case "ScreenListTable":
      return search("画面一覧を検索");
    case "ScreenDiagramEditor":
      return button("表示設定").click();
    case "WireframeEditor":
      return button("プレビュー").click();
    case "TasksGanttSection":
      return button("ガントの表示と操作").click();
    case "PlanningPhaseActions":
      return check(page.getByRole("button", { name: /工程を追加$/ }).first());
    case "TaskEstimateWorkbench":
      return check(button("動作確認 1の計画工数を編集"));
    case "GridBody":
      await page.getByText("テスト", { exact: true }).first().dblclick();
      if (!viewer) await page.keyboard.press("Escape");
      return;
    case "CasesSection":
      return search("ケース検索");
    default:
      throw Error(name);
  }
}
