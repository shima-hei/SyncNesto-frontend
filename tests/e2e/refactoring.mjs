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
