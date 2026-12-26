import type { useOrderedGridColumns } from "@/hooks/use-ordered-grid-columns";

export type SnapshotTable = {
  projectId?: number;
  source: string;
  table?: string;
};

export async function snapshotColumnKey(identity: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(identity),
  );
  return Array.from(new Uint8Array(digest), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}

type View = ReturnType<typeof useOrderedGridColumns<string>>;

// 固定版は列の定義順が変わらない。設定には列番号だけを使い、公開内容・任意列名・IDを含めない。
export function snapshotColumnSlots(keys: string[]) {
  const slots = keys.map((_, i) => "c" + i);
  const index = new Map(keys.map((key, i) => [key, slots[i]]));
  const slot = (key: string) => index.get(key)!;
  const key = (id: string) => keys[Number(id.slice(1))];
  function restore(view: View): View {
    return {
      ...view,
      columns: view.columns.map((c) => ({ ...c, id: key(c.id) })),
      widths: Object.fromEntries(slots.map((id) => [key(id), view.widths[id]])),
      visible: view.visible.map(key),
      onWidth: (id, width) => view.onWidth(slot(id), width),
      previewWidth: (id, width) => view.previewWidth(slot(id), width),
      clearWidth: (id) => view.clearWidth(slot(id)),
      onVisibility: (id, visible) => view.onVisibility(slot(id), visible),
      onFixed: (id, fixed) => view.onFixed(slot(id), fixed),
      onMove: (id, direction) => view.onMove(slot(id), direction),
      moveColumn: (id, target) => view.moveColumn(slot(id), slot(target)),
    };
  }
  return { slot, restore };
}
