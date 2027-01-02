import type {
  HtmlMockup,
  LayoutAnnotation,
  ProcessingStep,
  ScreenEvent,
  ScreenSpecification,
  ScreenTransition,
} from "@/lib/api/generated/model";

export type ScreenOperation = {
  id: string;
  number: number;
  event: ScreenEvent;
  /** きっかけが読めない操作。説明として成り立たないので未完成と示す。 */
  incomplete: boolean;
  /** 起きることの順番。失敗時だけ通る手順と画面遷移は含めない。 */
  steps: ProcessingStep[];
  transitions: ScreenTransition[];
  failures: ProcessingStep[];
  apis: ProcessingStep[];
};

// 登録時の仮置きの文言。何を押したときかが伝わらない。
const VAGUE_TRIGGERS = [
  "画面の操作",
  "画面の操作で移動",
  "リンクまたは画面遷移",
];

/** 画面の「イベント・遷移」を、利用者の操作ごとの説明に組み立てる。 */
export function screenOperations(
  content: ScreenSpecification,
): ScreenOperation[] {
  const transitions = content.transitions ?? [];
  return (content.actions ?? []).flatMap((event, index) => {
    if (!event.id) return [];
    const steps = event.steps ?? [];
    const failureIds = new Set(
      steps.flatMap(({ on_failure }) => (on_failure ? [on_failure] : [])),
    );
    const linked = new Set(
      steps.flatMap(({ transition_id }) =>
        transition_id ? [transition_id] : [],
      ),
    );
    const trigger = event.trigger?.trim() ?? "";
    return [
      {
        id: event.id,
        number: index + 1,
        event,
        incomplete: !trigger || VAGUE_TRIGGERS.includes(trigger),
        steps: steps.filter(
          ({ id, kind }) =>
            kind !== "transition" && !(id && failureIds.has(id)),
        ),
        transitions: transitions.filter(
          ({ id, event_id }) =>
            event_id === event.id || Boolean(id && linked.has(id)),
        ),
        failures: steps.filter(({ id }) => id && failureIds.has(id)),
        apis: steps.filter(({ kind }) => kind === "api"),
      },
    ];
  });
}

/** 見本に重ねる1つの枠。その項目から始まる操作の番号を、まとめて持つ。 */
export type SampleFrame = {
  id: string;
  area: LayoutAnnotation;
  /** 操作のない項目では空。番号のない枠で示す。 */
  operations: ScreenOperation[];
};

/**
 * 1枚のHTMLに重ねる枠。番号は閲覧中も編集中も操作の番号にそろえる。
 * 位置を決めた後にHTMLが変わった領域は、ずれた場所を指すため表示しない。
 */
export function sampleFrames(
  mockup: HtmlMockup,
  digest: string | undefined,
  annotations: LayoutAnnotation[],
  operations: ScreenOperation[],
): SampleFrame[] {
  return sampleAreas(mockup, digest, annotations).map((area) => ({
    id: area.id ?? `${area.field_id}:${area.x}:${area.y}`,
    area,
    operations: operations.filter(
      ({ event }) => event.field_id === area.field_id,
    ),
  }));
}

/** 1つの項目の位置が、表示中の見本でどうなっているか。 */
export type SamplePosition = {
  shown: LayoutAnnotation[];
  /** この見本に登録はあるが、今のHTMLでは正しい場所を示せない位置。 */
  outdated: LayoutAnnotation[];
  /** この見本に登録がないとき、位置が登録されている別の見本。 */
  elsewhere?: HtmlMockup;
};

export function samplePosition(
  fieldId: string,
  mockup: HtmlMockup,
  digest: string,
  annotations: LayoutAnnotation[],
  mockups: HtmlMockup[],
): SamplePosition {
  const own = annotations.filter(
    (area) => area.target_kind === "html" && area.field_id === fieldId,
  );
  const here = own.filter(({ target_id }) => target_id === mockup.id);
  const shown = sampleAreas(mockup, digest, here);
  return {
    shown,
    outdated: here.filter((area) => !shown.includes(area)),
    elsewhere: here.length
      ? undefined
      : mockups.find(({ id }) => own.some(({ target_id }) => target_id === id)),
  };
}

type Point = { x: number; y: number };
export type SampleRectangle = Point & { width: number; height: number };

/** ドラッグの始点と終点（見本に対する0〜1の割合）を、見本の内側の範囲にする。 */
export function sampleRectangle(from: Point, to: Point): SampleRectangle {
  const inside = (value: number) =>
    Math.round(Math.min(1, Math.max(0, value)) * 1e5) / 1e5;
  const [left, right] = [inside(from.x), inside(to.x)].sort((a, b) => a - b);
  const [top, bottom] = [inside(from.y), inside(to.y)].sort((a, b) => a - b);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** 表示中のHTMLで、位置が今も正しい項目の領域。 */
export function sampleAreas(
  mockup: HtmlMockup,
  digest: string | undefined,
  annotations: LayoutAnnotation[],
): LayoutAnnotation[] {
  if (!digest) return [];
  return annotations.filter(
    (area) =>
      area.target_kind === "html" &&
      area.target_id === mockup.id &&
      area.source_fingerprint === digest &&
      area.viewport_width === (mockup.width ?? 1024) &&
      area.viewport_height === (mockup.height ?? 650) &&
      !area.scroll_x &&
      !area.scroll_y,
  );
}

export const mockupSource = (mockup: HtmlMockup) =>
  `${mockup.html ?? ""}\u0000${mockup.css ?? ""}`;
