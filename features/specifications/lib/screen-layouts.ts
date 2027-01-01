import type {
  RepresentativePreview,
  ScreenSpecification,
} from "@/lib/api/generated/model";

type Layout = { name?: string; state_id?: string | null };

/** 同じ状態を表すワイヤーフレーム・HTML・画像を、種類ごとに1件ずつ選ぶ。 */
export function layoutsForState(
  content: Pick<
    ScreenSpecification,
    "artboards" | "mockups" | "layout_images" | "representative_preview"
  >,
  stateId: string,
): RepresentativePreview[] {
  const all = [
    ...(content.mockups ?? []).map((item) => ({
      kind: "html" as const,
      target_id: item.id,
      item: item as Layout,
    })),
    ...(content.artboards ?? []).map((item) => ({
      kind: "wireframe" as const,
      target_id: item.id,
      item: item as Layout,
    })),
    ...(content.layout_images ?? []).map((item) => ({
      kind: "image" as const,
      target_id: item.image_id,
      item: item as Layout,
    })),
  ];
  const representative = content.representative_preview;
  if (!stateId && !representative) return [];
  const base = stateId
    ? undefined
    : all.find(
        ({ kind, target_id }) =>
          kind === representative?.kind &&
          target_id === representative.target_id,
      );
  // 参照先が一覧にない代表も、これまでどおり表示の候補に残す。
  if (!stateId && representative && !base) return [representative];
  const state = stateId || base?.item.state_id || null;
  return (["wireframe", "html", "image"] as const).flatMap((kind) => {
    if (base?.kind === kind) return [representative!];
    const same = all.filter(
      (layout) =>
        layout.kind === kind &&
        layout.target_id &&
        (layout.item.state_id || null) === state,
    );
    const match =
      same.find(({ item }) => base && item.name === base.item.name) ?? same[0];
    return match?.target_id ? [{ kind, target_id: match.target_id }] : [];
  });
}
