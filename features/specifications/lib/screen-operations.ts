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

export type OperationPin = {
  id: string;
  operation: ScreenOperation;
  area: LayoutAnnotation;
};

/**
 * 1枚のHTMLに表示する番号。項目の領域を、その項目から始まる操作へ結び付ける。
 * 位置を決めた後にHTMLが変わった領域は、ずれた場所を指すため表示しない。
 */
export function operationPins(
  mockup: HtmlMockup,
  digest: string | undefined,
  annotations: LayoutAnnotation[],
  operations: ScreenOperation[],
): OperationPin[] {
  return sampleAreas(mockup, digest, annotations).flatMap((area) =>
    operations
      .filter(({ event }) => event.field_id === area.field_id)
      .map((operation) => ({
        id: `${area.id}:${operation.id}`,
        operation,
        area,
      })),
  );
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
