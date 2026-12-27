export type DepartureCheck = (() => boolean) | null;

export function canLeaveDesign(...checks: DepartureCheck[]) {
  return checks.every((check) => check?.() !== false);
}

export function canLeaveInspector(
  saving: boolean,
  review: boolean,
  connection: boolean,
  ask: (message: string) => boolean,
) {
  return (
    !saving &&
    (!review || ask("入力中の指摘を破棄しますか？")) &&
    (!connection || ask("編集中の接続を破棄しますか？"))
  );
}
