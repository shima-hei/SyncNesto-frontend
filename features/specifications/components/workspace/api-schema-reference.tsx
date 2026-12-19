"use client";

import { createContext, useContext, useId, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { sectionTargetClass } from "@/components/shared/navigation/section-links";
import { asObject } from "../../lib/openapi-schema";
import { openApiPointer } from "../../lib/openapi-references";

export const ApiReferenceDocument = createContext<{
  document?: unknown;
  pending?: boolean;
  failed?: boolean;
}>({});

function SchemaValue({
  value,
  document,
  chain,
  localBase = true,
  depth = 0,
  rootId,
}: {
  rootId: string;
  value: unknown;
  document: unknown;
  chain: string[];
  localBase?: boolean;
  depth?: number;
}) {
  const asJson = () => (
    <pre className="max-h-56 overflow-auto text-xs whitespace-pre-wrap wrap-anywhere">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
  if (!value || typeof value !== "object" || depth >= 16) return asJson();
  const schema = asObject(value);
  const hasLocalBase = localBase && typeof schema.$id !== "string";
  const nested = (child: unknown) => (
    <SchemaValue
      value={child}
      rootId={rootId}
      document={document}
      chain={chain}
      localBase={hasLocalBase}
      depth={depth + 1}
    />
  );
  if (Array.isArray(value))
    return (
      <ol className="space-y-1 pl-4">
        {value.map((child, index) => (
          <li key={index}>
            <span className="text-muted-foreground">{index + 1}.</span>{" "}
            {nested(child)}
          </li>
        ))}
      </ol>
    );
  const required = Array.isArray(schema.required) ? schema.required : [];
  return (
    <dl className="space-y-1 border-l pl-2 text-xs">
      {Object.entries(schema).map(([key, child]) => (
        <div key={key} className="wrap-anywhere">
          <dt className="font-mono font-semibold">{key}</dt>
          <dd>
            {key === "$ref" || key === "$dynamicRef" ? (
              typeof child === "string" && (
                <ReferenceNode
                  reference={child}
                  rootId={rootId}
                  document={document}
                  chain={chain}
                  localBase={hasLocalBase}
                  depth={depth}
                />
              )
            ) : key === "properties" ? (
              Object.entries(asObject(child)).map(([name, field]) => (
                <details key={name} className="ml-2 space-y-1">
                  <summary className="cursor-pointer">
                    {name}{" "}
                    {required.includes(name) && (
                      <Badge variant="outline">必須</Badge>
                    )}
                    {typeof asObject(field).type === "string" && (
                      <span className="ml-1 text-muted-foreground">
                        {String(asObject(field).type)}
                      </span>
                    )}
                  </summary>
                  {nested(field)}
                </details>
              ))
            ) : child && typeof child === "object" ? (
              <details className="ml-2">
                <summary className="cursor-pointer">詳細を表示</summary>
                {nested(child)}
              </details>
            ) : (
              <span className="whitespace-pre-wrap">
                {JSON.stringify(child)}
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function ReferenceNode({
  reference,
  document,
  chain,
  localBase = true,
  depth = 0,
  rootId,
}: {
  rootId: string;
  reference: string;
  document: unknown;
  chain: string[];
  localBase?: boolean;
  depth?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const target = localBase ? openApiPointer(document, reference) : undefined;
  const title = `参照 ${reference}`;
  if (chain.includes(reference))
    return (
      <a href={`#${encodeURIComponent(rootId)}`} className="underline">
        {reference} · 循環参照
      </a>
    );
  if (target === undefined)
    return (
      <p className="wrap-anywhere">
        <code>{reference}</code> · 未解決の参照
      </p>
    );
  return (
    <details
      className="space-y-1 rounded-md border p-2"
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary className="cursor-pointer text-xs wrap-anywhere" title={title}>
        {title} · 解決済み
      </summary>
      {expanded && (
        <SchemaValue
          value={target}
          rootId={rootId}
          document={document}
          chain={[...chain, reference]}
          depth={depth + 1}
        />
      )}
    </details>
  );
}

export function ApiSchemaReference({ reference }: { reference: string }) {
  const rootId = useId();
  const { document, pending, failed } = useContext(ApiReferenceDocument);
  const status = pending ? "参照定義を読み込み中…" : "参照定義を取得できません";
  return pending || failed ? (
    <p role="status" className="text-xs">
      {reference} · {status}
    </p>
  ) : (
    <div id={rootId} tabIndex={-1} className={sectionTargetClass}>
      <ReferenceNode
        rootId={rootId}
        reference={reference}
        document={document}
        chain={[]}
      />
    </div>
  );
}
