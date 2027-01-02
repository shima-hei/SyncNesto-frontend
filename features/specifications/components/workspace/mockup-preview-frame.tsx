export type MockupOffset = { x: number; y: number };

/** CSSが外れた見本を、登録どおりの見た目と取り違えないための説明。 */
export const cssBlockedReason =
  "CSSに使えない書き方（@importや外部の画像、コメントなど）があるため、見た目の指定をすべて外して表示しています。実際のデザインとは異なります。";

export function MockupPreviewFrame({
  document,
  width = 1024,
  height = 650,
  annotationOffset,
}: {
  document: string;
  width?: number;
  height?: number;
  annotationOffset?: MockupOffset;
}) {
  const annotationCss = annotationOffset
    ? `<style>
       html { overflow: auto !important; scroll-snap-type: none !important;
              scroll-behavior: auto !important; scroll-padding: 0 !important; }
       html * { scroll-initial-target: none !important; }
       html::before { content: "" !important; position: absolute !important;
          left: ${Math.round(annotationOffset.x)}px !important; top: ${Math.round(annotationOffset.y)}px !important;
          width: ${Math.round(width)}px !important; height: ${Math.round(height)}px !important;
          box-sizing: border-box !important; scroll-initial-target: nearest !important;
          color: transparent !important; visibility: hidden !important; pointer-events: none !important; }
       </style>`
    : "";
  return (
    <iframe
      key={
        annotationOffset
          ? `${annotationOffset.x}:${annotationOffset.y}`
          : "preview"
      }
      title="HTMLモックアップの隔離プレビュー"
      sandbox=""
      referrerPolicy="no-referrer"
      srcDoc={document.replace("</head>", `${annotationCss}</head>`)}
      className="block bg-white"
      width={width}
      height={height}
      inert={Boolean(annotationOffset)}
      tabIndex={annotationOffset ? -1 : undefined}
    />
  );
}
