"use client";

import { useId, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import type {
  CollectionRead,
  CollectionReadConfiguration,
  ExportDesignDdlProjectsProjectIdDesignWorkspaceDdlGetScope,
  OpenApiChange,
} from "@/lib/api/generated/model";
import {
  downloadDesign,
  exportDdl,
  exportOpenApi,
  importOpenApi,
  designKey,
  readDesignDiagram,
} from "../../lib/workspace";
import { prepareOpenApiOutput } from "../../lib/openapi-references";

export function DesignFormats({
  projectId,
  kind,
  collectionId,
  designId,
  revision,
  version,
  title,
  namespace,
  dataChanged,
  collections = [],
}: {
  projectId: number;
  kind: "api" | "database";
  collectionId?: string;
  designId?: number;
  revision?: number;
  version?: number;
  title?: string;
  namespace?: string;
  dataChanged?: boolean;
  collections?: CollectionRead[];
}) {
  const isApi = kind === "api";
  const [scope, setScope] = useState<string>(
    designId ? (isApi ? "operation" : "table") : isApi ? "set" : "model",
  );
  const [common, setCommon] = useState(designId ? "dependencies" : "all");
  const [copyState, setCopyState] = useState("");
  const outputField = useRef<HTMLTextAreaElement>(null);
  const modelCount = useQuery({
    queryKey: [...designKey(projectId), "ddl-model-count", collectionId],
    queryFn: ({ signal }) =>
      readDesignDiagram(
        projectId,
        { kind: "database", collection_id: collectionId, page_size: 1 },
        { signal },
      ),
    enabled: !isApi && scope === "model" && Boolean(collectionId) && !revision,
  });
  const load = useMutation({
    mutationFn: async () => {
      const result = isApi
        ? await exportOpenApi(projectId, {
            collection_id: scope === "set" ? collectionId : undefined,
            design_id: scope === "operation" ? designId : undefined,
            revision,
            scope: scope === "project" ? "project" : undefined,
            inspect: true,
          })
        : await exportDdl(projectId, {
            collection_id: collectionId,
            design_id: designId,
            revision,
            scope:
              scope as ExportDesignDdlProjectsProjectIdDesignWorkspaceDdlGetScope,
          });
      return {
        ...result,
        openApi: result.document
          ? prepareOpenApiOutput(result.document, common === "dependencies")
          : undefined,
      };
    },
    onMutate: () => setCopyState(""),
  });
  const output = load.data;
  const text = output?.openApi
    ? JSON.stringify(output.openApi.document, null, 2)
    : (output?.sql ?? "");
  const set = collections.find((item) => item.id === collectionId);
  const label = isApi ? "OpenAPI" : "DDL";
  const selection =
    scope === "operation" || scope === "table" || scope === "dependencies";
  const scopeOptions = isApi
    ? [
        ...(designId ? [["operation", "このAPIのみ"]] : []),
        ...(!revision
          ? [
              ["set", "仕様セット"],
              ["project", "案件全体"],
            ]
          : []),
      ]
    : [
        ...(designId ? [["table", "このテーブルのみ"]] : []),
        ...(designId && !revision
          ? [["dependencies", "外部キーの依存を含む"]]
          : []),
        ...(!revision ? [["model", "DBモデル全体"]] : []),
      ];
  return (
    <section
      className="space-y-3 rounded-md border p-3"
      aria-label={`${label}の生成条件`}
    >
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-xs">
          出力範囲
          <select
            className="h-8 rounded-md border bg-background px-2 text-sm"
            value={scope}
            disabled={load.isPending}
            onChange={(event) => {
              setScope(event.target.value);
              load.reset();
              setCopyState("");
            }}
          >
            {scopeOptions.map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {isApi && (
          <label className="grid gap-1 text-xs">
            共通定義
            <select
              className="h-8 rounded-md border bg-background px-2 text-sm"
              disabled={load.isPending}
              value={common}
              onChange={(event) => {
                setCommon(event.target.value);
                load.reset();
                setCopyState("");
              }}
            >
              <option value="dependencies">参照される定義のみ</option>
              <option value="all">すべての共通定義</option>
            </select>
          </label>
        )}
        <Button
          variant="outline"
          size="sm"
          disabled={load.isPending || Boolean(dataChanged)}
          onClick={() => load.mutate()}
        >
          {load.isPending ? "生成中…" : `${label}を生成`}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        {scope === "project"
          ? "認可済みの案件全体"
          : (set?.name ??
            (collectionId
              ? "選択したセット・モデル"
              : isApi
                ? "未所属のAPI"
                : "未所属のテーブル"))}
        {selection && title && ` · ${title}`}
        {selection && namespace && ` · スキーマ ${namespace}`}
        {revision
          ? ` · 固定版 ${revision}`
          : selection && version
            ? ` · 保存済み版 ${version}`
            : " · 各設計の保存済み版"}
        {!isApi &&
          (scope === "table"
            ? " · 対象1件。参照先は前提として表示"
            : scope === "model"
              ? ` · 選択モデルの全テーブル${modelCount.data ? ` ${modelCount.data.total}件` : ""}。モデル外の参照先は前提として表示`
              : " · 外部キーで到達するテーブルを含む")}
      </p>
      {dataChanged && (
        <p className="text-sm">出力するには設計を保存してください。</p>
      )}
      <FormApiError error={load.error} />
      {output?.openApi && (
        <p role="status" className="text-sm">
          {output.openApi.pathCount}パス · {output.openApi.operationCount}操作 ·
          共通定義 {output.openApi.definitionCount}件 · 未解決{" "}
          {output.openApi.unresolved.length}件
        </p>
      )}
      {output?.table_count !== undefined && output.table_count !== null && (
        <p role="status" className="text-sm">
          生成したテーブル {output.table_count}件
        </p>
      )}
      {Boolean(output?.prerequisites?.length) && (
        <div className="text-sm">
          <p>あらかじめ存在する必要がある参照先</p>
          <ul className="list-disc pl-5">
            {output?.prerequisites?.map((name) => (
              <li key={name} className="font-mono wrap-anywhere">
                {name}
              </li>
            ))}
          </ul>
        </div>
      )}
      {Boolean(output?.openApi?.unresolved.length) && (
        <div role="status" className="text-sm">
          <p>解決できない参照があります。出力は自己完結していません。</p>
          <ul className="max-h-40 list-disc overflow-auto pl-5">
            {output?.openApi?.unresolved.map((ref) => (
              <li className="wrap-anywhere" key={ref}>
                {ref}
              </li>
            ))}
          </ul>
        </div>
      )}
      {!!output?.warnings?.length && (
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {output.warnings.map((warning, index) => (
            <li key={index}>{warning}</li>
          ))}
        </ul>
      )}
      {text && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(text);
                  setCopyState("コピーしました");
                } catch {
                  outputField.current?.focus();
                  outputField.current?.select();
                  setCopyState(
                    "出力を選択しました。コピー操作で取り出せます。",
                  );
                }
              }}
            >
              コピー
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                downloadDesign(isApi ? "openapi.json" : "design.sql", text)
              }
            >
              ダウンロード
            </Button>
            {output?.openApi && (
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  const { stringify } = await import("yaml");
                  downloadDesign(
                    "openapi.yaml",
                    stringify(output.openApi!.document),
                  );
                }}
              >
                YAML
              </Button>
            )}
            {copyState && (
              <span role="status" className="text-xs">
                {copyState}
              </span>
            )}
          </div>
          <Textarea
            ref={outputField}
            aria-label={`${label}出力`}
            readOnly
            value={text}
            rows={14}
            className="font-mono text-xs"
          />
        </>
      )}
    </section>
  );
}

export function OpenApiImportPanel({
  projectId,
  collection,
  onImported,
}: {
  projectId: number;
  collection: CollectionRead;
  onImported: () => void;
}) {
  const field = useId();
  const [source, setSource] = useState("");
  const fileRead = useRef(0);
  const [plan, setPlan] = useState<OpenApiChange[] | null>(null);
  const [selected, setSelected] = useState<Record<string, number>>({});
  const [notice, setNotice] = useState("");
  const [previewVersion, setPreviewVersion] = useState<number>();
  const process = useMutation({
    mutationFn: async (apply: boolean) => {
      if (!source.trim() || new TextEncoder().encode(source).length > 600_000)
        throw new Error("600KB以内のOpenAPIファイルを選択してください");
      const { parseDocument } = await import("yaml");
      const parsed = parseDocument(source, {
        schema: "core",
        strict: true,
        stringKeys: true,
        uniqueKeys: true,
      });
      if (parsed.errors.length || parsed.warnings.length)
        throw new Error("JSONまたはYAMLの構文・タグを確認してください");
      const document: unknown = parsed.toJS({ maxAliasCount: 0 });
      if (!document || typeof document !== "object" || Array.isArray(document))
        throw new Error("OpenAPI文書を指定してください");
      return importOpenApi(projectId, {
        collection_id: collection.id,
        collection_version: (apply ? previewVersion : collection.version) ?? 1,
        document: document as CollectionReadConfiguration,
        selections: apply ? selected : null,
      });
    },
    onSuccess: (result, apply) => {
      if (apply) {
        setPlan(null);
        setNotice(`${result.applied ?? 0}件を下書きへ反映しました。`);
        onImported();
      } else {
        setPreviewVersion(collection.version ?? 1);
        setPlan(result.changes);
        setSelected(
          Object.fromEntries(
            result.changes
              .filter(
                (change) => change.action === "add" || change.action === "edit",
              )
              .map((change) => [change.key, change.version ?? 0]),
          ),
        );
      }
    },
  });
  return (
    <details className="space-y-3 rounded-md border p-3">
      <summary className="cursor-pointer text-sm font-medium">
        OpenAPIを取り込む
      </summary>
      <label htmlFor={field} className="block text-sm">
        JSON・YAMLファイル（{collection.name}）
      </label>
      <input
        id={field}
        type="file"
        className="max-w-full text-sm"
        disabled={process.isPending}
        accept=".json,.yaml,.yml"
        onChange={async (event) => {
          const file = event.currentTarget.files?.[0];
          if (!file) return;
          const request = ++fileRead.current;
          setPlan(null);
          setSource("");
          if (file.size > 600_000) {
            setNotice("600KB以内のファイルを選択してください。");
            return;
          }
          try {
            const text = await file.text();
            if (fileRead.current === request) {
              setSource(text);
              setNotice("");
            }
          } catch {
            if (fileRead.current === request)
              setNotice("ファイルを読み込めませんでした。");
          }
        }}
      />
      <Textarea
        aria-label="OpenAPI原文"
        className="font-mono text-xs"
        value={source}
        rows={6}
        readOnly={process.isPending}
        maxLength={600_000}
        onChange={(event) => {
          fileRead.current += 1;
          setSource(event.target.value);
          setPlan(null);
        }}
      />
      <Button
        size="sm"
        variant="outline"
        disabled={!source.trim() || process.isPending}
        onClick={() => process.mutate(false)}
      >
        差分を確認
      </Button>
      {plan && (
        <div className="space-y-2">
          <p className="text-sm">
            選択した操作と、ファイル内の仕様セット設定を下書きに反映します。
          </p>
          <ul className="divide-y">
            {plan.map((item) => (
              <li key={item.key} className="py-2 text-sm">
                <label className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    className="accent-primary"
                    checked={Object.hasOwn(selected, item.key)}
                    disabled={
                      item.action === "same" || item.action === "retain"
                    }
                    onChange={(event) => {
                      const next = { ...selected };
                      if (event.target.checked)
                        next[item.key] = item.version ?? 0;
                      else delete next[item.key];
                      setSelected(next);
                    }}
                  />
                  <span>
                    {
                      {
                        add: "追加",
                        edit: "変更",
                        same: "同一",
                        retain: "既存を保持",
                      }[item.action]
                    }
                  </span>
                  <strong>{item.key}</strong>
                  <span>{item.title}</span>
                </label>
              </li>
            ))}
          </ul>
          <Button
            size="sm"
            disabled={process.isPending || !Object.keys(selected).length}
            onClick={() => process.mutate(true)}
          >
            選択内容を反映
          </Button>
        </div>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      <FormApiError error={process.error} />
    </details>
  );
}
