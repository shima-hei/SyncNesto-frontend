"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useState, type ChangeEvent } from "react";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import {
  SectionLinks,
  sectionTargetClass,
} from "@/components/shared/navigation/section-links";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, XIcon } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import type {
  ApiSpecification,
  DatabaseColumn,
  DatabaseConstraint,
  DatabaseIndex,
  DatabaseRelationship,
  DatabaseSpecification,
  ProcessingStep,
  ScreenEvent,
  ScreenSpecification,
  ScreenState,
  ScreenTransition,
  SpecificationField,
} from "@/lib/api/generated/model";
import {
  databaseColumnKeys,
  databaseColumnType,
} from "../../lib/database-definition";
import { DesignResults } from "./design-results";
import { readSpecification } from "../../lib/api";
import {
  reviewElementId,
  specificationCode,
  specificationHref,
  specificationKeys,
  type Content,
  type Values,
} from "../../lib/specification";
import type { DesignReviewQuote } from "../../lib/specification";
import {
  designKey,
  exportOpenApi,
  readDesignCollections,
  readDesignDiagram,
  screenKinds,
} from "../../lib/workspace";
import {
  ApiOperationMetadata,
  DefinitionInput,
  DefinitionSelect,
  DefinitionTextarea,
  TextField,
} from "../specification-fields";
import { DesignReferenceField } from "./design-reference-field";
import { DesignGrid, DesignGridScope } from "./design-grid";
import { stepKinds } from "../../lib/design-revision";
import { ChangedValueNote } from "./design-revision-editing";
import { DesignFormats } from "./design-formats";
import { ApiReferenceDocument } from "./api-schema-reference";
import { ApiOperationEditor } from "./api-operation-editor";
import { ScreenStateMatrix } from "./screen-state-matrix";
import { SharedScreenLayouts } from "./shared-screen-layouts";
import {
  ScreenApiPicker,
  ScreenApiRequirementEditor,
  type RegisterRelatedApi,
} from "./screen-api-use";

const Wireframes = dynamic(() =>
  import("./wireframe-editor").then((module) => module.WireframeEditor),
);
const HtmlMockups = dynamic(() =>
  import("./html-mockup-editor").then((module) => module.HtmlMockupEditor),
);
const RepresentativePreview = dynamic(() =>
  import("./screen-representative-preview").then(
    (module) => module.ScreenRepresentativePreview,
  ),
);
const ScreenOperationGuide = dynamic(() =>
  import("./screen-operation-guide").then(
    (module) => module.ScreenOperationGuide,
  ),
);
const select =
  "h-8 max-w-full min-w-0 rounded-md border bg-background px-2 text-sm";
const uid = () => crypto.randomUUID();
const databaseTypes = [
  "bigint",
  "integer",
  "smallint",
  "numeric",
  "real",
  "double precision",
  "text",
  "varchar",
  "boolean",
  "uuid",
  "date",
  "timestamp",
  "timestamptz",
  "jsonb",
  "bytea",
  "inet",
] as const;
const actions = [
  "NO ACTION",
  "RESTRICT",
  "CASCADE",
  "SET NULL",
  "SET DEFAULT",
] as const;
type Review = (path: string, context?: string | DesignReviewQuote) => void;

export const designTabs = {
  screen: [
    ["content", "レイアウト"],
    ["basic", "基本情報"],
    ["fields", "項目定義"],
    ["events", "イベント・遷移"],
    ["states", "状態・権限"],
  ],
  api: [
    ["content", "基本情報"],
    ["contract", "契約"],
    ["processing", "処理仕様"],
    ["security", "認証・認可"],
    ["output", "OpenAPI"],
  ],
  database: [
    ["content", "基本情報"],
    ["columns", "カラム"],
    ["constraints", "制約"],
    ["indexes", "インデックス"],
    ["relationships", "関係"],
    ["output", "DDL"],
  ],
} as const;

export function detailsTab(kind: Content["type"], path: string): string {
  if (!path.startsWith("content/"))
    return kind === "screen" ? "basic" : "content";
  const field = path.split("/")[1];
  if (field === "mappings") return "links";
  if (kind === "screen") {
    if (field === "fields") return "fields";
    if (field === "actions" || field === "transitions") return "events";
    if (field === "states") return "states";
    return ["artboards", "mockups", "annotations"].includes(field)
      ? "content"
      : "basic";
  }
  if (kind === "api")
    return (
      {
        request_fields: "request",
        response_fields: "responses",
        responses: "responses",
        processing_steps: "processing",
        authentication: "security",
        authorization: "security",
        operation: path.startsWith("content/operation/responses/")
          ? "responses"
          : /^content\/operation\/(requestBody|parameters)(\/|$)/.test(path)
            ? "request"
            : "content",
      }[field] ?? "content"
    );
  return ["columns", "constraints", "indexes", "relationships"].includes(field)
    ? field
    : "content";
}

type DesignDetailsProps = {
  inline?: boolean;
  id?: number;
  version?: number;
  values: Values;
  onChange: (value: Values) => void;
  readOnly: boolean;
  tab: string;
  onReview?: Review;
  dirty?: boolean;
  canRegisterParts?: boolean;
  focusPath?: string | null;
  focusQuote?: DesignReviewQuote;
  onSelectProcessingStep?: (id: string) => void;
  registerApi?: RegisterRelatedApi;
  defaultGroup?: string;
  openSpecification?: () => void;
  openField?: (id: string) => void;
  openCanvas?: (boardId: string, componentId: string) => void;
  startLayout?: "wireframe" | "html" | "image";
  layoutOnly?: boolean;
  selectedPreviewField?: string;
  onPreviewField?: (id: string) => void;
} & (
  | { projectId: number; revision?: number }
  | { projectId?: never; revision: number; readOnly: true }
);
export function DesignDetails(props: DesignDetailsProps) {
  const { projectId, id, version, revision, focusPath } = props;
  const mode = revision != null ? "history" : props.readOnly ? "read" : "edit";
  const variant = props.inline ? `inline-${mode}` : mode;
  return (
    <DesignGridScope.Provider
      value={{ projectId, id, version, revision, focusPath, variant }}
    >
      <DesignDetailsBody {...props} />
    </DesignGridScope.Provider>
  );
}

function DesignDetailsBody({
  projectId: scopedProjectId,
  id,
  version,
  values,
  onChange,
  readOnly,
  tab,
  onReview,
  revision,
  dirty = false,
  canRegisterParts = false,
  focusPath,
  focusQuote,
  onSelectProcessingStep,
  registerApi,
  defaultGroup,
  openSpecification,
  openField,
  openCanvas,
  startLayout,
  layoutOnly = false,
  selectedPreviewField,
  onPreviewField,
}: DesignDetailsProps) {
  const projectId = scopedProjectId ?? 0;
  const { content } = values;
  const formatCollections = useQuery({
    queryKey: [...designKey(projectId), "collections"],
    queryFn: () => readDesignCollections(projectId),
    enabled: tab === "output" && content.type !== "screen" && projectId > 0,
  });
  const annotationId = focusPath?.match(/^content\/annotations\/([^/]+)$/)?.[1];
  const annotation =
    content.type === "screen" && annotationId
      ? content.annotations?.find((item) => item.id === annotationId)
      : undefined;
  type ScreenLayout = "wireframe" | "html" | "image" | "references";
  const [chosenLayout, setChosenLayout] = useState<{
    focus?: string | null;
    choice: ScreenLayout;
  }>();
  const layout =
    chosenLayout && chosenLayout.focus === focusPath
      ? chosenLayout.choice
      : (startLayout ??
        annotation?.target_kind ??
        (focusPath?.startsWith("content/mockups/") ? "html" : "wireframe"));
  const setLayout = (choice: ScreenLayout) =>
    setChosenLayout({ focus: focusPath, choice });
  const set = (next: Content) => onChange({ ...values, content: next });
  const isBasic =
    content.type === "screen" ? tab === "basic" : tab === "content";
  const collections = useQuery({
    queryKey: [...designKey(projectId), "collections"],
    queryFn: () => readDesignCollections(projectId),
    enabled: Boolean(
      scopedProjectId && isBasic && content.type !== "screen" && !revision,
    ),
  });
  function title(label: string, field: "title" | "summary") {
    return (
      <TextField
        path={field}
        label={label}
        value={values[field]}
        readOnly={readOnly}
        onChange={(value) => onChange({ ...values, [field]: value })}
        multiline={field === "summary"}
        maxLength={field === "title" ? 200 : 10000}
        onReview={onReview}
      />
    );
  }
  if (isBasic) {
    const focusTable = content.type === "database" && focusPath === "content";
    return (
      <section
        className="grid min-w-0 max-w-4xl gap-4 sm:grid-cols-2"
        id={focusTable ? reviewElementId("content") : undefined}
        tabIndex={focusTable ? -1 : undefined}
        aria-label={focusTable ? "テーブル全体" : undefined}
      >
        {title(
          content.type === "screen"
            ? "画面名"
            : content.type === "api"
              ? "API名"
              : "論理テーブル名",
          "title",
        )}
        {content.type === "screen" && (
          <>
            <label className="flex flex-col gap-2 text-sm font-medium">
              画面種別
              <DefinitionSelect
                className={select}
                value={content.screen_kind ?? "other"}
                readOnly={readOnly}
                onChange={(event) =>
                  set({
                    ...content,
                    screen_kind: event.target
                      .value as ScreenSpecification["screen_kind"],
                  })
                }
              >
                {Object.entries(screenKinds).map(([kind, label]) => (
                  <option value={kind} key={kind}>
                    {label}
                  </option>
                ))}
              </DefinitionSelect>
            </label>
            <TextField
              path="content/route"
              label="URL・識別子"
              value={content.route}
              readOnly={readOnly}
              onChange={(route) => set({ ...content, route })}
              onReview={onReview}
            />
            {scopedProjectId &&
              !revision &&
              content.screen_kind !== "layout" && (
                <div className="sm:col-span-2">
                  <SharedScreenLayouts
                    projectId={projectId}
                    content={content}
                    readOnly={readOnly}
                    onChange={(shared_layouts) =>
                      set({ ...content, shared_layouts })
                    }
                  />
                </div>
              )}
          </>
        )}
        {content.type === "api" && (
          <>
            <label className="flex flex-col gap-2 text-sm font-medium">
              HTTPメソッド
              <DefinitionSelect
                className={select}
                value={content.method ?? ""}
                readOnly={readOnly}
                onChange={(event) =>
                  set({
                    ...content,
                    method: (event.target.value ||
                      null) as ApiSpecification["method"],
                  })
                }
              >
                <option value="">未確定</option>
                {[
                  "GET",
                  "POST",
                  "PUT",
                  "PATCH",
                  "DELETE",
                  "HEAD",
                  "OPTIONS",
                  "TRACE",
                ].map((method) => (
                  <option key={method}>{method}</option>
                ))}
              </DefinitionSelect>
            </label>
            <TextField
              path="content/path"
              label="APIパス"
              value={content.path}
              readOnly={readOnly}
              onChange={(path) => set({ ...content, path })}
              onReview={onReview}
            />
            <div className="sm:col-span-2">
              <ApiOperationMetadata
                content={content}
                onChange={(operation) => set({ ...content, operation })}
                readOnly={readOnly}
                onReview={onReview}
              />
              {content.operation &&
                content.method &&
                content.path &&
                (readOnly ? (
                  <p className="mt-3 text-sm">
                    詳細設計：{content.detail_confirmed ? "確認済み" : "確認前"}
                  </p>
                ) : (
                  <label className="mt-3 flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={content.detail_confirmed ?? false}
                      onChange={(event) =>
                        set({
                          ...content,
                          detail_confirmed: event.target.checked,
                        })
                      }
                    />
                    詳細設計の確認済み
                  </label>
                ))}
            </div>
          </>
        )}
        {content.type === "database" && (
          <>
            <TextField
              path="content/physical_name"
              label="物理テーブル名"
              value={content.physical_name}
              readOnly={readOnly}
              onChange={(physical_name) => set({ ...content, physical_name })}
              onReview={onReview}
              maxLength={63}
            />
            <TextField
              path="content/namespace"
              label="スキーマ"
              value={content.namespace}
              readOnly={readOnly}
              onChange={(namespace) => set({ ...content, namespace })}
              onReview={onReview}
              maxLength={63}
            />
          </>
        )}
        {content.type !== "screen" && !revision && (
          <label className="flex flex-col gap-2 text-sm font-medium">
            {content.type === "api" ? "API仕様セット" : "DBモデル"}
            <DefinitionSelect
              className={select}
              value={content.collection_id ?? ""}
              readOnly={readOnly}
              onChange={(event) =>
                set({ ...content, collection_id: event.target.value || null })
              }
            >
              <option value="">既定</option>
              {collections.data
                ?.filter(
                  (item) =>
                    item.kind ===
                    (content.type === "api" ? "api_set" : "db_model"),
                )
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </DefinitionSelect>
          </label>
        )}
        <div className="sm:col-span-2">{title("目的", "summary")}</div>
        <div className="sm:col-span-2">
          <TextField
            path="content/notes"
            label="補足・未確定事項"
            value={content.notes}
            collapsible={!revision && focusPath !== "content/notes"}
            readOnly={readOnly}
            multiline
            maxLength={20000}
            onChange={(notes) => set({ ...content, notes })}
            onReview={onReview}
          />
        </div>
      </section>
    );
  }
  if (content.type === "screen") {
    if (tab === "content")
      return (
        <section className="min-w-0 space-y-3">
          {!layoutOnly &&
            !readOnly &&
            !(
              content.artboards?.length ||
              content.mockups?.length ||
              content.representative_preview
            ) && (
              <div className="rounded-md border bg-muted/30 px-5 py-6">
                <h2 className="text-lg font-semibold">画面の設計を始める</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  用意した項目やイベントは、どの方法で始めても使えます。
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setLayout("wireframe")}
                  >
                    白紙・テンプレート
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setLayout("html")}
                  >
                    HTML・CSSを使用
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setLayout("image")}
                  >
                    画像を使用
                  </Button>
                  {openSpecification && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={openSpecification}
                    >
                      画面仕様書から始める
                    </Button>
                  )}
                </div>
              </div>
            )}
          <div className="flex flex-wrap gap-1">
            {(
              [
                ["wireframe", "ワイヤーフレーム"],
                ["html", "HTMLモックアップ"],
                ["image", "代表プレビュー・画像"],
                ["references", "参考資料"],
              ] as const
            ).map(([key, label]) => (
              <Button
                key={key}
                variant={layout === key ? "secondary" : "ghost"}
                size="sm"
                aria-pressed={layout === key}
                onClick={() => setLayout(key)}
              >
                {label}
              </Button>
            ))}
          </div>
          {layout === "wireframe" ? (
            <Wireframes
              projectId={projectId}
              canRegisterParts={canRegisterParts}
              items={content.artboards ?? []}
              sharedLayouts={content.shared_layouts}
              fields={content.fields ?? []}
              events={content.actions ?? []}
              states={content.states ?? []}
              readOnly={readOnly}
              onReview={onReview}
              focusPath={focusPath}
              layoutOnly={layoutOnly}
              renderField={
                layoutOnly
                  ? undefined
                  : (field, update) => (
                      <ScreenElementField
                        projectId={projectId}
                        groupId={defaultGroup}
                        field={field}
                        readOnly={readOnly}
                        update={update}
                        register={registerApi}
                      />
                    )
              }
              onChangeField={(field) =>
                set({
                  ...content,
                  fields: content.fields?.map((value) =>
                    value.id === field.id ? field : value,
                  ),
                })
              }
              renderEvent={
                layoutOnly
                  ? undefined
                  : (event) => (
                      <ScreenEventSteps
                        key={event.id}
                        projectId={projectId}
                        groupId={defaultGroup}
                        content={content}
                        event={event}
                        readOnly={readOnly}
                        onChange={(next) => set({ ...next, type: "screen" })}
                        onReview={onReview}
                        register={registerApi}
                      />
                    )
              }
              onChange={(artboards) =>
                set({
                  ...content,
                  artboards,
                  representative_preview:
                    content.representative_preview?.kind === "wireframe" &&
                    !artboards.some(
                      (item) =>
                        item.id === content.representative_preview?.target_id,
                    )
                      ? null
                      : content.representative_preview,
                })
              }
              onCreateReference={(kind, item, artboards) => {
                if (kind === "field")
                  set({
                    ...content,
                    artboards,
                    fields: [...(content.fields ?? []), item],
                  });
                else
                  set({
                    ...content,
                    artboards,
                    actions: [...(content.actions ?? []), item],
                  });
              }}
            />
          ) : layout === "html" ? (
            <HtmlMockups
              projectId={projectId}
              items={content.mockups ?? []}
              readOnly={readOnly}
              onChange={(mockups) =>
                set({
                  ...content,
                  mockups,
                  representative_preview:
                    content.representative_preview?.kind === "html" &&
                    !mockups.some(
                      (item) =>
                        item.id === content.representative_preview?.target_id,
                    )
                      ? null
                      : content.representative_preview,
                })
              }
              onReview={onReview}
              focusPath={focusPath}
              focusQuote={focusQuote}
              annotations={content.annotations}
              focusAnnotation={annotationId}
              fields={content.fields}
              states={content.states}
              actions={content.actions}
              onField={openField}
              onAnnotations={(annotations, field) =>
                set({
                  ...content,
                  annotations,
                  fields: field
                    ? [...(content.fields ?? []), field]
                    : content.fields,
                })
              }
            />
          ) : layout === "image" ? (
            <RepresentativePreview
              projectId={projectId}
              content={content}
              readOnly={readOnly}
              initialOpen
              onField={openField}
              onReview={onReview}
              focusAnnotation={annotationId}
              onAnnotations={
                readOnly
                  ? undefined
                  : (annotations, field) =>
                      set({
                        ...content,
                        annotations,
                        fields: field
                          ? [...(content.fields ?? []), field]
                          : content.fields,
                      })
              }
              onChange={(representative_preview, layout_images) =>
                set({
                  ...content,
                  representative_preview,
                  layout_images: layout_images ?? content.layout_images,
                })
              }
            />
          ) : (
            <TextField
              path="content/reference_url"
              label="外部デザイン資料URL"
              value={content.reference_url}
              readOnly={readOnly}
              onChange={(reference_url) =>
                set({ ...content, reference_url: reference_url || null })
              }
              onReview={onReview}
            />
          )}
        </section>
      );
    if (tab === "fields")
      return (
        <FieldGrid
          rows={content.fields ?? []}
          onChange={(fields) => set({ ...content, fields })}
          path="content/fields"
          readOnly={readOnly}
          onReview={onReview}
          screenOptions={{
            projectId,
            defaultGroup,
            registerApi,
            selectedPreviewField,
            onPreviewField,
            onCanvas: openCanvas
              ? (fieldId) => {
                  const board = content.artboards?.find((item) =>
                    item.components?.some(
                      (component) => component.field_id === fieldId,
                    ),
                  );
                  const component = board?.components?.find(
                    (item) => item.field_id === fieldId,
                  );
                  if (board?.id && component?.id)
                    openCanvas(board.id, component.id);
                }
              : undefined,
            placedFields: new Set(
              content.artboards?.flatMap((board) =>
                (board.components ?? [])
                  .filter((item) => item.field_id)
                  .map((item) => item.field_id!),
              ),
            ),
          }}
        />
      );
    if (tab === "events") {
      const editor = (
        <ScreenEvents
          projectId={projectId}
          content={content}
          onChange={(next) => set({ ...next, type: "screen" })}
          readOnly={readOnly}
          onReview={onReview}
          revision={revision}
          focusPath={focusPath}
          register={registerApi}
          groupId={defaultGroup}
        />
      );
      if (!readOnly || !content.actions?.length) return editor;
      return (
        <div className="min-w-0 space-y-3">
          <ScreenOperationGuide projectId={projectId} content={content} />
          <details
            key={focusPath}
            className="rounded-md border px-3 py-2"
            open={
              /^content\/(?:actions|transitions)\//.test(focusPath ?? "") ||
              undefined
            }
          >
            <summary className="cursor-pointer text-sm font-medium">
              開発者向け：処理手順・API・画面遷移の定義
            </summary>
            <div className="pt-3">{editor}</div>
          </details>
        </div>
      );
    }
    if (tab === "states")
      return (
        <section className="space-y-3">
          <ScreenStateMatrix
            key={focusPath}
            projectId={projectId}
            values={content}
            readOnly={readOnly}
            canCreateAudience={canRegisterParts}
            focusPath={focusPath}
            onReview={onReview}
            onChange={(states) => set({ ...content, states })}
          />
          <details className="space-y-3">
            <summary className="cursor-pointer text-sm font-medium">
              状態・権限の詳細設定
            </summary>
            <TextField
              path="content/audience"
              label="対象システムの利用者・操作権限"
              value={content.audience}
              readOnly={readOnly}
              multiline
              onChange={(audience) => set({ ...content, audience })}
              onReview={onReview}
            />
            <DesignGrid<ScreenState>
              editCell
              rows={content.states ?? []}
              onChange={(states) => set({ ...content, states })}
              create={() => ({
                id: uid(),
                name: "",
                display: "unchanged",
                access: "unchanged",
              })}
              columns={[
                { key: "name", label: "状態" },
                { key: "audience", label: "利用者区分" },
                {
                  key: "display",
                  label: "表示",
                  choices: [
                    ["unchanged", "共通"],
                    ["visible", "表示"],
                    ["hidden", "非表示"],
                  ],
                },
                {
                  key: "access",
                  label: "操作",
                  choices: [
                    ["unchanged", "共通"],
                    ["enabled", "有効"],
                    ["disabled", "無効"],
                    ["read_only", "読取専用"],
                  ],
                },
              ]}
              label="状態"
              path="content/states"
              readOnly={readOnly}
              onReview={onReview}
              details={(row, update) => (
                <>
                  <label className="flex flex-col gap-1 text-xs">
                    対象項目
                    <DefinitionSelect
                      className={select}
                      value={row.field_id ?? ""}
                      readOnly={readOnly}
                      onChange={(event) =>
                        update({ ...row, field_id: event.target.value || null })
                      }
                    >
                      <option value="">画面全体</option>
                      {content.fields?.map((field) => (
                        <option value={field.id} key={field.id}>
                          {field.name}
                        </option>
                      ))}
                    </DefinitionSelect>
                  </label>
                  <Property
                    label="メッセージ"
                    value={row.message}
                    readOnly={readOnly}
                    onChange={(message) => update({ ...row, message })}
                  />
                  <Property
                    label="値"
                    value={row.value}
                    readOnly={readOnly}
                    onChange={(value) => update({ ...row, value })}
                  />
                  <Property
                    label="説明"
                    value={row.description}
                    readOnly={readOnly}
                    onChange={(description) => update({ ...row, description })}
                  />
                </>
              )}
            />
          </details>
        </section>
      );
    return null;
  }
  if (tab === "output" && id)
    return (
      <DesignFormats
        key={revision ?? version ?? "draft"}
        projectId={projectId}
        kind={content.type}
        designId={id}
        revision={revision}
        title={values.title}
        version={version}
        collectionId={content.collection_id ?? undefined}
        namespace={content.type === "database" ? content.namespace : undefined}
        collections={formatCollections.data}
        dataChanged={dirty}
      />
    );
  if (content.type === "api") {
    if (["contract", "request", "responses"].includes(tab))
      return (
        <ApiContract
          projectId={projectId}
          id={id}
          revision={revision}
          collectionId={content.collection_id}
          section={tab}
          render={(tab) => (
            <ApiOperationEditor
              content={content}
              onChange={(next) => set({ ...next, type: "api" })}
              tab={tab}
              onReview={onReview}
              focusPath={focusPath}
              readOnly={readOnly}
              legacy={
                <FieldGrid
                  rows={
                    tab === "request"
                      ? (content.request_fields ?? [])
                      : (content.response_fields ?? [])
                  }
                  readOnly={readOnly}
                  path={
                    tab === "request"
                      ? "content/request_fields"
                      : "content/response_fields"
                  }
                  onReview={onReview}
                  onChange={(rows) =>
                    set({
                      ...content,
                      [tab === "request"
                        ? "request_fields"
                        : "response_fields"]: rows,
                    })
                  }
                />
              }
            />
          )}
        />
      );
    if (tab === "security")
      return (
        <section className="grid max-w-4xl gap-3 sm:grid-cols-2">
          <TextField
            path="content/authentication"
            label="認証仕様"
            value={content.authentication}
            onChange={(authentication) => set({ ...content, authentication })}
            readOnly={readOnly}
            onReview={onReview}
            multiline
          />
          <TextField
            path="content/authorization"
            label="操作権限"
            value={content.authorization}
            onChange={(authorization) => set({ ...content, authorization })}
            readOnly={readOnly}
            onReview={onReview}
            multiline
          />
        </section>
      );
    if (tab === "processing")
      return (
        <ProcessingGrid
          projectId={projectId}
          revision={revision}
          dirty={dirty}
          focusPath={focusPath}
          onSelectStep={onSelectProcessingStep}
          steps={content.processing_steps ?? []}
          onChange={(processing_steps) => set({ ...content, processing_steps })}
          readOnly={readOnly}
          onReview={onReview}
          path="content/processing_steps"
        />
      );
    return null;
  }
  return (
    <DatabaseDetails
      projectId={projectId}
      id={id}
      tab={tab}
      content={content}
      readOnly={readOnly}
      revision={revision}
      focusPath={focusPath}
      onReview={onReview}
      onChange={(next) => set({ ...next, type: "database" })}
    />
  );
}

function ApiContract({
  projectId,
  id,
  revision,
  collectionId,
  section,
  render,
}: {
  projectId: number;
  id?: number;
  revision?: number;
  collectionId?: string | null;
  section: string;
  render: (tab: "request" | "responses") => React.ReactNode;
}) {
  const live = useQuery({
    queryKey: [...designKey(projectId), "collections"],
    queryFn: () => readDesignCollections(projectId),
    enabled: Boolean(collectionId && !revision),
  });
  const fixed = useQuery({
    queryKey: [
      ...specificationKeys.detail(projectId, id ?? 0),
      "openapi",
      revision,
    ],
    queryFn: () =>
      exportOpenApi(projectId, { design_id: id, revision, inspect: true }),
    enabled: Boolean(id && revision),
    retry: false,
  });
  const document = revision
    ? fixed.data?.document
    : live.data?.find((item) => item.id === collectionId)?.configuration;
  const value = {
    document,
    pending: revision
      ? fixed.isPending
      : Boolean(collectionId && live.isPending),
    failed: revision ? fixed.isError : live.isError,
  };
  // 現行版は従来の直リンクを維持。履歴は背後の現行版と同じ文書内に残る。
  const prefix = revision ? `api-contract-${id}-v${revision}` : "api-contract";
  const sections =
    section === "responses"
      ? (["responses", "request"] as const)
      : (["request", "responses"] as const);
  return (
    <ApiReferenceDocument.Provider value={value}>
      <div className="space-y-3">
        <SectionLinks
          label={revision ? `版${revision}の契約内を移動` : "契約内を移動"}
          className="gap-x-3 border-y-0 py-0"
          sections={[
            { id: `${prefix}-request`, name: "リクエスト" },
            { id: `${prefix}-responses`, name: "レスポンス" },
          ]}
        />
        {sections.map((tab) => (
          <section
            key={tab}
            id={`${prefix}-${tab}`}
            tabIndex={-1}
            className={`min-w-0 scroll-mt-24 space-y-2 rounded-md border p-3 ${sectionTargetClass}`}
          >
            <h2 className="font-semibold">
              {tab === "request" ? "リクエスト" : "レスポンス"}
            </h2>
            {render(tab)}
          </section>
        ))}
      </div>
    </ApiReferenceDocument.Provider>
  );
}

function Property({
  label,
  path,
  value,
  readOnly,
  onChange,
  multiline,
}: {
  multiline?: boolean;
  label: string;
  /** 編集中に変えた値を、比べる相手と並べる欄だけに指定する。 */
  path?: string;
  value?: string | null;
  readOnly: boolean;
  onChange: (value: string) => void;
}) {
  const Control = multiline ? DefinitionTextarea : DefinitionInput;
  return (
    <label className="flex flex-col gap-1 text-xs">
      {label}
      <Control
        value={value ?? ""}
        readOnly={readOnly}
        onChange={(
          event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
        ) => onChange(event.target.value)}
      />
      {!readOnly && <ChangedValueNote path={path} />}
    </label>
  );
}

function FieldGrid({
  rows,
  onChange,
  readOnly,
  onReview,
  path,
  screenOptions,
}: {
  rows: SpecificationField[];
  onChange: (data: SpecificationField[]) => void;
  readOnly: boolean;
  onReview?: Review;
  path: string;
  screenOptions?: {
    projectId: number;
    defaultGroup?: string;
    registerApi?: RegisterRelatedApi;
    onCanvas?: (fieldId: string) => void;
    placedFields: Set<string>;
    selectedPreviewField?: string;
    onPreviewField?: (id: string) => void;
  };
}) {
  return (
    <DesignGrid<SpecificationField>
      editCell={Boolean(screenOptions)}
      initiallyHidden={
        screenOptions ? ["logical_id", "location", "ui_component"] : undefined
      }
      highlightedId={screenOptions?.selectedPreviewField}
      onRowSelect={screenOptions?.onPreviewField}
      rows={rows}
      onChange={onChange}
      readOnly={readOnly}
      onReview={onReview}
      bulkLimit={200}
      label="項目"
      path={path}
      create={() => ({
        id: uid(),
        location: "body",
        data_type: "string",
        name: "",
      })}
      columns={[
        { key: "logical_id", label: "論理ID" },
        { key: "name", label: "項目名" },
        ...(screenOptions
          ? [
              {
                key: "category" as const,
                label: "分類",
                emptyLabel: "要分類",
                nullable: true,
                choices: [
                  ["input", "入力"],
                  ["select", "選択"],
                  ["display", "表示"],
                  ["action", "操作"],
                  ["list", "一覧"],
                  ["decoration", "装飾"],
                ] as const,
              },
            ]
          : []),
        {
          key: "location",
          label: "従来の項目種別",
          choices: [
            ["body", "入力"],
            ["display", "表示"],
            ["action", "操作"],
            ["path", "Path"],
            ["query", "Query"],
            ["header", "Header"],
            ["cookie", "Cookie"],
          ],
        },
        { key: "ui_component", label: "UI種別" },
        { key: "data_type", label: "型" },
        { key: "required", label: "必須", type: "boolean" },
      ]}
      details={(row, update) => (
        <>
          {screenOptions && (
            <>
              {row.id &&
                screenOptions.onCanvas &&
                screenOptions.placedFields.has(row.id) && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => screenOptions.onCanvas?.(row.id!)}
                  >
                    レイアウト上の位置を開く
                  </Button>
                )}
              <label className="grid gap-1 text-xs">
                親項目
                <DefinitionSelect
                  className={select}
                  value={row.parent_id ?? ""}
                  readOnly={readOnly}
                  onChange={(event) =>
                    update({ ...row, parent_id: event.target.value || null })
                  }
                >
                  <option value="">なし</option>
                  {rows
                    .filter((item) => item.id !== row.id)
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                </DefinitionSelect>
              </label>
              {row.category === "select" && (
                <ScreenElementField
                  field={row}
                  projectId={screenOptions.projectId}
                  groupId={screenOptions.defaultGroup}
                  readOnly={readOnly}
                  update={update}
                  register={screenOptions.registerApi}
                />
              )}
            </>
          )}
          {(
            [
              ["description", "説明"],
              ["default_value", "初期値"],
              ["format", "入力形式"],
              ["pattern", "正規表現"],
              ["validation", "入力規則の補足"],
              ["constraints", "制約の補足"],
              ["visibility", "表示条件"],
              ["enabled_when", "活性条件"],
              ["error_message", "エラーメッセージ"],
              ["example", "例"],
            ] as const
          ).map(([key, label]) => (
            <Property
              key={key}
              label={label}
              value={row[key]}
              readOnly={readOnly}
              onChange={(value) => update({ ...row, [key]: value })}
            />
          ))}
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["minimum", "最小値"],
                ["maximum", "最大値"],
                ["min_length", "最小文字数"],
                ["max_length", "最大文字数"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex flex-col gap-1 text-xs">
                {label}
                <DefinitionInput
                  type="number"
                  step={key.endsWith("_length") ? 1 : "any"}
                  min={key.endsWith("_length") ? 0 : undefined}
                  value={row[key] ?? ""}
                  readOnly={readOnly}
                  onChange={(event) =>
                    update({
                      ...row,
                      [key]: Number.isFinite(event.target.valueAsNumber)
                        ? event.target.valueAsNumber
                        : null,
                    })
                  }
                />
              </label>
            ))}
          </div>
          <label className="flex flex-col gap-1 text-xs">
            選択肢（1行に1つ）
            <DefinitionTextarea
              key={`${row.id}:${(row.choices ?? []).join("\n")}`}
              defaultValue={(row.choices ?? []).join("\n")}
              readOnly={readOnly}
              onBlur={(event) =>
                update({
                  ...row,
                  choices: event.target.value
                    .split(/\r?\n/)
                    .map((value) => value.trim())
                    .filter(Boolean),
                })
              }
            />
          </label>
        </>
      )}
    />
  );
}

function ProcessingGrid({
  projectId,
  revision,
  dirty,
  focusPath,
  onSelectStep,
  steps,
  onChange,
  readOnly,
  onReview,
  path,
}: {
  projectId: number;
  revision?: number;
  dirty?: boolean;
  focusPath?: string | null;
  onSelectStep?: (id: string) => void;
  steps: ProcessingStep[];
  onChange: (steps: ProcessingStep[]) => void;
  readOnly: boolean;
  onReview?: Review;
  path: string;
}) {
  return (
    <div className="space-y-3">
      <DesignGrid<ProcessingStep>
        rows={steps}
        onRowSelect={onSelectStep}
        highlightedId={
          focusPath?.startsWith(`${path}/`)
            ? focusPath.split("/")[2]
            : undefined
        }
        onChange={onChange}
        path={path}
        label="処理ステップ"
        readOnly={readOnly}
        onReview={onReview}
        create={() => ({ id: uid(), name: "", kind: "other" })}
        columns={[
          { key: "name", label: "処理" },
          { key: "kind", label: "種別", choices: Object.entries(stepKinds) },
          { key: "condition", label: "条件" },
        ]}
        details={(row, update) => (
          <>
            <Property
              label="処理内容"
              multiline
              value={row.description}
              readOnly={readOnly}
              onChange={(description) => update({ ...row, description })}
            />
            <Property
              label="条件"
              multiline
              value={row.condition}
              readOnly={readOnly}
              onChange={(condition) => update({ ...row, condition })}
            />
            {revision ? (
              row.specification_id && (
                <p className="text-xs">
                  固定版の参照 ID {row.specification_id}
                </p>
              )
            ) : (
              <DesignReferenceField
                projectId={projectId}
                id={row.specification_id}
                kind={
                  row.kind === "db_read" || row.kind === "db_write"
                    ? "database"
                    : row.kind === "transition"
                      ? "screen"
                      : "api"
                }
                beforeNavigate={() =>
                  !dirty ||
                  window.confirm(
                    "未保存の変更があります。この画面を離れますか？",
                  )
                }
                onSelect={
                  readOnly
                    ? undefined
                    : (id) => update({ ...row, specification_id: id })
                }
              />
            )}
            {(["on_success", "on_failure"] as const).map((key) => (
              <label className="flex flex-col gap-1 text-xs" key={key}>
                {key === "on_success" ? "成功時" : "失敗時"}
                <DefinitionSelect
                  className={select}
                  value={row[key] ?? ""}
                  readOnly={readOnly}
                  onChange={(event) =>
                    update({ ...row, [key]: event.target.value || null })
                  }
                >
                  <option value="">指定なし</option>
                  {steps
                    .filter((step) => step.id !== row.id)
                    .map((step) => (
                      <option key={step.id} value={step.id}>
                        {step.name}
                      </option>
                    ))}
                </DefinitionSelect>
              </label>
            ))}
          </>
        )}
      />
      {!!steps.length && (
        <ol
          aria-label="処理フロー"
          className="flex flex-wrap items-start gap-2 rounded-md border bg-muted/30 p-3"
        >
          {steps.map((step, index) => (
            <li
              key={step.id}
              className="min-w-28 rounded border bg-background p-2 text-xs"
            >
              <strong>
                {index + 1}. {step.name || stepKinds[step.kind ?? "other"]}
              </strong>
              {step.condition && <p>{step.condition}</p>}
              {step.on_success && (
                <p>
                  成功 →{" "}
                  {steps.find((item) => item.id === step.on_success)?.name}
                </p>
              )}
              {step.on_failure && (
                <p>
                  失敗 →{" "}
                  {steps.find((item) => item.id === step.on_failure)?.name}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function ScreenElementField({
  projectId,
  groupId,
  field,
  readOnly,
  update,
  register,
}: {
  projectId: number;
  groupId?: string;
  field: SpecificationField;
  update: (value: SpecificationField) => void;
  readOnly: boolean;
  register?: RegisterRelatedApi;
}) {
  const [picking, setPicking] = useState(false);
  const categories = {
    input: "入力",
    select: "選択",
    display: "表示",
    action: "操作",
    list: "一覧",
    decoration: "装飾",
  } as const;
  const path = (key: string) => `content/fields/${field.id}/${key}`;
  return (
    <div className="space-y-2 border-t pt-2">
      <Property
        label="項目名"
        path={path("name")}
        value={field.name}
        readOnly={readOnly}
        onChange={(name) => update({ ...field, name })}
      />
      <label className="grid gap-1 text-xs">
        分類
        <DefinitionSelect
          className={select}
          value={field.category ?? ""}
          readOnly={readOnly}
          onChange={(event) =>
            update({
              ...field,
              category: (event.target.value ||
                null) as SpecificationField["category"],
            })
          }
        >
          <option value="">要分類</option>
          {Object.entries(categories).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </DefinitionSelect>
      </label>
      {!readOnly && <ChangedValueNote path={path("category")} />}
      {field.category === "input" && (
        <>
          <Property
            label="入力形式"
            path={path("data_type")}
            value={field.data_type}
            readOnly={readOnly}
            onChange={(data_type) => update({ ...field, data_type })}
          />
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={field.required ?? false}
              disabled={readOnly}
              onChange={(event) =>
                update({ ...field, required: event.target.checked })
              }
            />
            必須
          </label>
          {!readOnly && <ChangedValueNote path={path("required")} />}
          <Property
            label="入力制約"
            path={path("constraints")}
            multiline
            value={field.constraints}
            readOnly={readOnly}
            onChange={(constraints) => update({ ...field, constraints })}
          />
        </>
      )}
      {field.category === "select" && (
        <>
          <Property
            label="選択肢"
            path={path("choices")}
            value={field.choices?.join(", ")}
            readOnly={readOnly}
            onChange={(choices) =>
              update({
                ...field,
                choices: choices
                  .split(",")
                  .map((value) => value.trim())
                  .filter(Boolean),
              })
            }
          />
          {field.options_api_id && (
            <DesignReferenceField
              projectId={projectId}
              id={field.options_api_id}
            />
          )}
          {!readOnly && field.id && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPicking(true)}
            >
              取得元APIを検索
            </Button>
          )}
          {picking && field.id && (
            <ScreenApiPicker
              projectId={projectId}
              groupId={groupId}
              location={{ field_id: field.id }}
              currentId={field.options_api_id}
              onSelect={(id) => update({ ...field, options_api_id: id })}
              onRegister={register}
              onClose={() => setPicking(false)}
            />
          )}
        </>
      )}
      <Property
        label="項目の仕様"
        path={path("description")}
        multiline
        value={field.description}
        readOnly={readOnly}
        onChange={(description) => update({ ...field, description })}
      />
    </div>
  );
}

export function ScreenEventSteps({
  projectId,
  groupId,
  content,
  event,
  readOnly,
  onChange,
  onReview,
  register,
  focusedStep,
  focusPath,
  revision,
  compact = false,
}: {
  projectId: number;
  groupId?: string;
  content: ScreenSpecification;
  event: ScreenEvent;
  readOnly: boolean;
  onChange: (value: ScreenSpecification) => void;
  onReview?: Review;
  register?: RegisterRelatedApi;
  focusedStep?: string;
  focusPath?: string | null;
  revision?: number;
  compact?: boolean;
}) {
  const steps = event.steps ?? [];
  const [selected, setSelected] = useState(focusedStep);
  const [picker, setPicker] = useState(false);
  const [usageOpen, setUsageOpen] = useState(() =>
    Boolean(
      focusedStep &&
      steps.find((candidate) => candidate.id === focusedStep)?.api_use,
    ),
  );
  const step = steps.find((item) => item.id === selected);
  const [kind, setKind] = useState<NonNullable<ProcessingStep["kind"]>>("api");
  const updateEvent = (value: ScreenEvent) =>
    onChange({
      ...content,
      actions: content.actions?.map((item) =>
        item.id === value.id ? value : item,
      ),
    });
  const updateStep = (value: ProcessingStep) =>
    updateEvent({
      ...event,
      steps: steps.map((item) => (item.id === value.id ? value : item)),
    });
  const base = `content/actions/${event.id}/steps`;
  return (
    <section className="space-y-2" aria-label="イベントの処理">
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <strong>{event.name || "イベント"}</strong>
          <span className="text-muted-foreground">
            {event.trigger || "トリガー未定"}
          </span>
        </div>
      )}
      {!compact && !readOnly && (
        <label className="grid gap-1 text-xs">
          実行のきっかけ
          <select
            className={select}
            value={event.trigger ?? ""}
            onChange={(e) => updateEvent({ ...event, trigger: e.target.value })}
          >
            <option value="">未定</option>
            {[
              ...new Set(
                [
                  "初期表示",
                  "クリック",
                  "入力変更",
                  "送信",
                  "行選択",
                  "タブ切替",
                  "モーダル表示",
                  "モーダル終了",
                  "その他",
                  event.trigger,
                ].filter(Boolean),
              ),
            ].map((trigger) => (
              <option key={trigger}>{trigger}</option>
            ))}
          </select>
        </label>
      )}
      {!steps.length && (
        <p className="text-xs text-muted-foreground">処理未定義</p>
      )}
      <ol className="space-y-1">
        {steps.map((item, index) => (
          <li key={item.id} className="flex items-center gap-1">
            <Button
              className="h-auto min-h-8 min-w-0 flex-1 justify-start whitespace-normal text-left"
              size="sm"
              variant={item.id === selected ? "secondary" : "outline"}
              aria-pressed={item.id === selected}
              aria-label={`${index + 1}. ${item.name || stepKinds[item.kind ?? "other"]}`}
              onClick={() => {
                setSelected(item.id);
                setUsageOpen(false);
              }}
            >
              <span className="min-w-0 break-words">
                <span className="block">
                  {index + 1}. {item.name || stepKinds[item.kind ?? "other"]}
                </span>
                <span className="block text-xs font-normal text-muted-foreground">
                  {[
                    item.kind && stepKinds[item.kind],
                    item.condition && `条件 ${item.condition}`,
                    item.on_success &&
                      `成功時 ${steps.find((value) => value.id === item.on_success)?.name || "未定"}`,
                    item.on_failure &&
                      `失敗時 ${steps.find((value) => value.id === item.on_failure)?.name || "未定"}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            </Button>
            {!readOnly && (
              <Button
                size="sm"
                variant="ghost"
                aria-label={`${index + 1}番目のステップを上へ`}
                disabled={index === 0}
                onClick={() => {
                  const next = [...steps];
                  [next[index], next[index - 1]] = [
                    next[index - 1],
                    next[index],
                  ];
                  updateEvent({ ...event, steps: next });
                }}
              >
                ↑
              </Button>
            )}
          </li>
        ))}
      </ol>
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-1">
          <select
            className={select}
            aria-label="追加する処理の種別"
            value={kind}
            onChange={(e) => setKind(e.target.value as typeof kind)}
          >
            {Object.entries(stepKinds).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="outline"
            disabled={steps.length >= 100}
            onClick={() => {
              const id = uid();
              updateEvent({
                ...event,
                steps: [...steps, { id, kind, name: stepKinds[kind] }],
              });
              setSelected(id);
            }}
          >
            処理を追加
          </Button>
        </div>
      )}
      {step && (
        <div
          className="space-y-2 rounded-md border bg-background p-2"
          tabIndex={-1}
          id={reviewElementId(`${base}/${step.id}`)}
        >
          <Property
            label="処理名"
            value={step.name}
            readOnly={readOnly}
            onChange={(name) => updateStep({ ...step, name })}
          />
          <Property
            label="条件・処理内容"
            multiline
            value={step.description}
            readOnly={readOnly}
            onChange={(description) => updateStep({ ...step, description })}
          />
          <Property
            label="条件"
            multiline
            value={step.condition}
            readOnly={readOnly}
            onChange={(condition) => updateStep({ ...step, condition })}
          />
          {(["on_success", "on_failure"] as const).map(
            (key) =>
              (steps.length > 1 || step[key]) && (
                <label key={key} className="grid gap-1 text-xs">
                  {key === "on_success" ? "成功時の処理" : "失敗時の処理"}
                  <DefinitionSelect
                    className={select}
                    value={step[key] ?? ""}
                    readOnly={readOnly}
                    onChange={(e) =>
                      updateStep({ ...step, [key]: e.target.value || null })
                    }
                  >
                    <option value="">指定なし</option>
                    {steps
                      .filter((item) => item.id !== step.id)
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                  </DefinitionSelect>
                </label>
              ),
          )}
          {step.kind === "api" && (
            <>
              {step.specification_id && !revision && (
                <DesignReferenceField
                  projectId={projectId}
                  id={step.specification_id}
                  beforeNavigate={() =>
                    readOnly ||
                    window.confirm(
                      "未保存の編集がある場合は保存してください。この画面を離れますか？",
                    )
                  }
                />
              )}
              {!readOnly && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setPicker(true)}
                >
                  {step.specification_id
                    ? "APIを付け替え"
                    : "APIを検索・再利用"}
                </Button>
              )}
              {picker && event.id && step.id && (
                <ScreenApiPicker
                  projectId={projectId}
                  groupId={groupId}
                  location={{ event_id: event.id, step_id: step.id }}
                  currentId={step.specification_id}
                  onSelect={(id) => {
                    if (
                      step.specification_id &&
                      step.specification_id !== id &&
                      step.api_use?.items?.length &&
                      !window.confirm(
                        `利用要求${step.api_use.items.length}件を新しいAPIへ移し、従来の正式契約との対応を解除します。続けますか？`,
                      )
                    )
                      return false;
                    updateStep({
                      ...step,
                      specification_id: id,
                      api_use:
                        step.specification_id === id
                          ? (step.api_use ?? { id: uid() })
                          : {
                              ...step.api_use,
                              id: step.api_use?.id ?? uid(),
                              status: "pending",
                              items: step.api_use?.items?.map((item) => ({
                                ...item,
                                contract_path: "",
                                contract_version: null,
                              })),
                            },
                    });
                  }}
                  requirementCount={step.api_use?.items?.length}
                  onRegister={register}
                  onClose={() => setPicker(false)}
                />
              )}
              {step.specification_id &&
                !revision &&
                (step.api_use ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setUsageOpen(true)}
                      >
                        {readOnly ? "利用要求を見る" : "利用要求を編集"}
                      </Button>
                      <span className="text-xs text-muted-foreground">
                        {step.api_use.items?.length ?? 0}件の利用要求
                      </span>
                    </div>
                    <Dialog open={usageOpen} onOpenChange={setUsageOpen}>
                      <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-3xl">
                        <DialogHeader>
                          <DialogTitle>APIの利用要求</DialogTitle>
                          <DialogDescription>
                            {readOnly
                              ? event.name
                              : "画面の保存で利用要求を確定します。"}
                          </DialogDescription>
                        </DialogHeader>
                        <ScreenApiRequirementEditor
                          projectId={projectId}
                          apiId={step.specification_id}
                          usage={step.api_use}
                          fields={content.fields ?? []}
                          readOnly={readOnly}
                          path={`${base}/${step.id}/api_use/items`}
                          focusPath={focusPath}
                          onReview={
                            onReview
                              ? (path) => {
                                  setUsageOpen(false);
                                  onReview(path);
                                }
                              : undefined
                          }
                          onChange={(api_use) =>
                            updateStep({ ...step, api_use })
                          }
                        />
                        <DialogFooter>
                          <Button onClick={() => setUsageOpen(false)}>
                            {readOnly ? "閉じる" : "画面に反映"}
                          </Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                  </>
                ) : (
                  !readOnly && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        updateStep({ ...step, api_use: { id: uid() } })
                      }
                    >
                      利用要求を追加
                    </Button>
                  )
                ))}
              {revision && step.specification_id && (
                <div className="text-xs">
                  <p>
                    API-{step.specification_id} {step.api_use?.name}
                  </p>
                  {step.api_use?.items?.map((item) => {
                    const path = `${base}/${step.id}/api_use/items/${item.id}`;
                    return (
                      <div
                        key={item.id}
                        id={reviewElementId(path)}
                        tabIndex={-1}
                        className={
                          focusPath?.startsWith(path)
                            ? "rounded border px-2 py-1"
                            : undefined
                        }
                      >
                        <p>
                          {item.direction === "input" ? "入力" : "出力"}　
                          {item.name}
                        </p>
                        {item.contract_path && (
                          <p
                            id={reviewElementId(`${path}/contract_path`)}
                            tabIndex={-1}
                          >
                            対応先　{item.contract_path}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
          {step.kind === "transition" && (
            <label className="grid gap-1 text-xs">
              遷移図と共有する遷移
              <DefinitionSelect
                className={select}
                value={step.transition_id ?? ""}
                readOnly={readOnly}
                onChange={(e) =>
                  updateStep({
                    ...step,
                    transition_id: e.target.value || null,
                    specification_id: null,
                  })
                }
              >
                <option value="">
                  {step.specification_id
                    ? `従来の遷移先ID ${step.specification_id}`
                    : "未定"}
                </option>
                {content.transitions
                  ?.filter(
                    (item) => !item.event_id || item.event_id === event.id,
                  )
                  .map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.name || `画面 ${item.target_id}`}
                    </option>
                  ))}
              </DefinitionSelect>
            </label>
          )}
          {onReview && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onReview(`${base}/${step.id}/name`)}
            >
              処理を指摘
            </Button>
          )}
          {!readOnly && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                if (
                  window.confirm("処理ステップとその利用要求を削除しますか？")
                )
                  updateEvent({
                    ...event,
                    steps: steps
                      .filter((item) => item.id !== step.id)
                      .map((item) => ({
                        ...item,
                        on_success:
                          item.on_success === step.id ? null : item.on_success,
                        on_failure:
                          item.on_failure === step.id ? null : item.on_failure,
                      })),
                  });
              }}
            >
              処理を削除
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

function ScreenEvents({
  projectId,
  content,
  onChange,
  readOnly,
  onReview,
  revision,
  focusPath,
  register,
  groupId,
}: {
  projectId: number;
  content: ScreenSpecification;
  onChange: (value: ScreenSpecification) => void;
  readOnly: boolean;
  onReview?: Review;
  revision?: number;
  focusPath?: string | null;
  register?: RegisterRelatedApi;
  groupId?: string;
}) {
  const focus = focusPath?.match(
    /^content\/actions\/([^/]+)(?:\/steps\/([^/]+))?/,
  );
  const initialTransition = focusPath?.match(
    /^content\/transitions\/([^/]+)/,
  )?.[1];
  const events = content.actions ?? [];
  const transitions = content.transitions ?? [];
  const [search, setSearch] = useState("");
  const options = useQuery({
    queryKey: [...designKey(projectId), "transition-targets", search],
    queryFn: ({ signal }) =>
      readDesignDiagram(
        projectId,
        { kind: "screen", q: search, page_size: 50 },
        { signal },
      ),
    enabled: !revision && !readOnly,
  });
  const byEvent = new Map(
    events.flatMap((event) => (event.id ? [[event.id, event]] : [])),
  );
  const owner = (transition: ScreenTransition) => {
    if (transition.event_id && byEvent.has(transition.event_id))
      return transition.event_id;
    const references = events.filter((event) =>
      event.steps?.some(
        (step) =>
          step.kind === "transition" && step.transition_id === transition.id,
      ),
    );
    return references.length === 1 ? references[0].id : undefined;
  };
  const initialEdge = transitions.find(
    ({ id }) => id && id === initialTransition,
  );
  const initialEvent = focus?.[1] ?? (initialEdge && owner(initialEdge));
  const [open, setOpen] = useState<string[]>(() =>
    initialEvent ? [initialEvent] : [],
  );
  const unassigned = transitions.filter((transition) => !owner(transition));
  const changeEvent = (event: ScreenEvent) =>
    onChange({
      ...content,
      actions: events.map((item) => (item.id === event.id ? event : item)),
    });
  const changeTransition = (transition: ScreenTransition) =>
    onChange({
      ...content,
      transitions: transitions.map((item) =>
        item.id === transition.id ? transition : item,
      ),
    });
  const newEvent = (transition?: ScreenTransition) => {
    const id = uid();
    onChange({
      ...content,
      actions: [
        ...events,
        {
          id,
          name: transition?.name || "新しいイベント",
          trigger: transition?.trigger ?? "",
        },
      ],
      transitions: transition
        ? transitions.map((item) =>
            item.id === transition.id ? { ...item, event_id: id } : item,
          )
        : transitions,
    });
    setOpen((previous) => [...previous, id]);
  };
  const showTransition = (edge: ScreenTransition, unassigned: boolean) => (
    <details
      key={edge.id}
      open={initialTransition === edge.id || undefined}
      className="rounded border px-2 py-1 text-sm"
    >
      <summary className="cursor-pointer break-words py-1">
        {edge.name || "画面遷移"} →{" "}
        {specificationCode({ id: edge.target_id, kind: "screen" })}
        {edge.condition && ` · ${edge.condition}`}
      </summary>
      <div className="grid min-w-0 gap-2 py-2">
        {!revision && (
          <Link
            className="text-primary underline"
            href={specificationHref(projectId, edge.target_id)}
          >
            遷移先の画面設計を開く
          </Link>
        )}
        {(
          [
            ["name", "遷移名"],
            ["trigger", "トリガー"],
            ["condition", "遷移条件"],
            ["parameters", "引き渡す値"],
            ["description", "補足仕様"],
          ] as const
        ).map(([key, label]) => (
          <TextField
            key={key}
            path={`content/transitions/${edge.id}/${key}`}
            label={label}
            value={edge[key]}
            readOnly={readOnly}
            multiline={key === "description"}
            onReview={onReview}
            onChange={(value) => changeTransition({ ...edge, [key]: value })}
          />
        ))}
        <label className="grid gap-1 text-xs">
          遷移方式
          <DefinitionSelect
            className={select}
            readOnly={readOnly}
            value={edge.mode ?? "page"}
            onChange={(event) =>
              changeTransition({
                ...edge,
                mode: event.target.value as ScreenTransition["mode"],
              })
            }
          >
            <option value="page">ページ</option>
            <option value="modal">モーダル</option>
            <option value="drawer">ドロワー</option>
            <option value="new_tab">別タブ</option>
            <option value="other">その他</option>
          </DefinitionSelect>
        </label>
        {!readOnly && (
          <>
            <label className="grid gap-1 text-xs">
              接続先
              <select
                className={select}
                value={edge.target_id}
                onChange={(event) =>
                  changeTransition({
                    ...edge,
                    target_id: Number(event.target.value),
                  })
                }
              >
                {!options.data?.nodes.some(
                  (node) => node.id === edge.target_id,
                ) && (
                  <option value={edge.target_id}>
                    画面ID {edge.target_id}
                  </option>
                )}
                {options.data?.nodes.map((node) => (
                  <option key={node.id} value={node.id}>
                    {node.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-xs">
              イベントへの割当
              <select
                className={select}
                value={edge.event_id ?? ""}
                onChange={(event) =>
                  changeTransition({
                    ...edge,
                    event_id: event.target.value || null,
                  })
                }
              >
                <option value="">未割当</option>
                {events.map((event) => (
                  <option key={event.id} value={event.id}>
                    {event.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-2">
              {unassigned && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => newEvent(edge)}
                >
                  新しいイベントへ割り当て
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (
                    !window.confirm(
                      "この画面遷移を削除しますか？関連する処理ステップは未割当になります。",
                    )
                  )
                    return;
                  onChange({
                    ...content,
                    transitions: transitions.filter(
                      (item) => item.id !== edge.id,
                    ),
                    actions: events.map((event) => ({
                      ...event,
                      steps: event.steps?.map((step) =>
                        step.transition_id === edge.id
                          ? { ...step, transition_id: null }
                          : step,
                      ),
                    })),
                  });
                }}
              >
                遷移を削除
              </Button>
            </div>
          </>
        )}
      </div>
    </details>
  );
  return (
    <div className="min-w-0 space-y-3">
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => newEvent()}>
            イベントを追加
          </Button>
          <Input
            className="h-8 max-w-56"
            aria-label="遷移先の画面を検索"
            placeholder="遷移先の画面を検索"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <select
            aria-label="遷移先を選択して追加"
            className={select}
            value=""
            onChange={(event) => {
              if (!event.target.value) return;
              onChange({
                ...content,
                transitions: [
                  ...transitions,
                  {
                    id: uid(),
                    target_id: Number(event.target.value),
                    name: "画面遷移",
                    mode: "page",
                  },
                ],
              });
            }}
          >
            <option value="">未割当の画面遷移を追加</option>
            {options.data?.nodes.map((node) => (
              <option key={node.id} value={node.id}>
                {node.title}
              </option>
            ))}
          </select>
        </div>
      )}
      {!events.length && !unassigned.length && (
        <p className="text-sm text-muted-foreground">
          イベントと画面遷移は未定義です。
        </p>
      )}
      {events.map((event) => {
        const linked = transitions.filter(
          (transition) => owner(transition) === event.id,
        );
        const expanded = !!event.id && open.includes(event.id);
        const field = content.fields?.find(
          (item) => item.id === event.field_id,
        );
        return (
          <details
            key={event.id}
            open={expanded}
            onToggle={(change) => {
              if (!event.id) return;
              const opened = change.currentTarget.open;
              setOpen((previous) =>
                opened
                  ? previous.includes(event.id!)
                    ? previous
                    : [...previous, event.id!]
                  : previous.filter((id) => id !== event.id),
              );
            }}
            className="min-w-0 rounded-md border px-3 py-2"
          >
            <summary className="cursor-pointer break-words text-sm">
              <span className="font-semibold">
                {event.name || "名称未定のイベント"}
              </span>{" "}
              <span className="text-xs text-muted-foreground">
                {event.trigger || "トリガー未定"} · {field?.name || "画面全体"}
                {event.steps?.length
                  ? ` · 処理 ${event.steps.length}件`
                  : " · 処理未定義"}
              </span>
            </summary>
            {event.description && !expanded && (
              <p className="mt-1 line-clamp-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                {event.description}
              </p>
            )}
            {expanded && (
              <div className="mt-2 space-y-3 border-t pt-2">
                {(
                  [
                    ["name", "イベント名"],
                    ["trigger", "トリガー"],
                    ["description", "処理概要"],
                  ] as const
                ).map(([key, label]) => (
                  <TextField
                    key={key}
                    path={`content/actions/${event.id}/${key}`}
                    label={label}
                    value={event[key]}
                    readOnly={readOnly}
                    multiline={key === "description"}
                    onReview={onReview}
                    onChange={(value) =>
                      changeEvent({ ...event, [key]: value })
                    }
                  />
                ))}
                {!readOnly && (
                  <label className="grid gap-1 text-xs">
                    対象項目
                    <select
                      className={select}
                      value={event.field_id ?? ""}
                      onChange={(e) =>
                        changeEvent({
                          ...event,
                          field_id: e.target.value || null,
                        })
                      }
                    >
                      <option value="">画面全体</option>
                      {content.fields?.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <ScreenEventSteps
                  key={`${event.id}:${focus?.[2] ?? ""}`}
                  projectId={projectId}
                  groupId={groupId}
                  content={content}
                  event={event}
                  readOnly={readOnly}
                  onChange={onChange}
                  onReview={onReview}
                  register={register}
                  revision={revision}
                  focusedStep={event.id === focus?.[1] ? focus?.[2] : undefined}
                  focusPath={focusPath}
                />
                {!!linked.length && (
                  <div className="grid gap-1">
                    <h3 className="text-xs font-semibold">
                      このイベントの遷移
                    </h3>
                    {linked.map((edge) => showTransition(edge, false))}
                  </div>
                )}
                {!readOnly && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const impacted = (content.states ?? []).filter(
                        (rule) => rule.event_id === event.id,
                      );
                      if (
                        !window.confirm(
                          impacted.length
                            ? `イベントと関連する状態・権限ルール${impacted.length}件を削除しますか？遷移は未割当として残ります。`
                            : "このイベントを削除しますか？遷移は未割当として残ります。",
                        )
                      )
                        return;
                      onChange({
                        ...content,
                        actions: events.filter((item) => item.id !== event.id),
                        states: content.states?.filter(
                          (item) => !impacted.includes(item),
                        ),
                        transitions: transitions.map((edge) =>
                          edge.event_id === event.id
                            ? { ...edge, event_id: null }
                            : edge,
                        ),
                      });
                    }}
                  >
                    イベントを削除
                  </Button>
                )}
              </div>
            )}
          </details>
        );
      })}
      {!!unassigned.length && (
        <section
          className="space-y-2 border-t pt-2"
          aria-label="未割当の画面遷移"
        >
          <h3 className="text-sm font-semibold">未割当の画面遷移</h3>
          {unassigned.map((edge) => showTransition(edge, true))}
        </section>
      )}
    </div>
  );
}

const columnLabel = (columns: DatabaseColumn[], id?: string) => {
  if (!id) return "未指定";
  const match = columns.find((column) => column.id === id);
  return match?.physical_name || match?.name || "参照列未確認";
};
const orderedColumns = (columns: DatabaseColumn[], ids?: string[]) =>
  ids
    ?.map((id, index) => `${index + 1}. ${columnLabel(columns, id)}`)
    .join(" → ") || "—";

function ColumnPicker({
  columns,
  label,
  value,
  onSelect,
}: {
  columns: DatabaseColumn[];
  label: string;
  value?: string;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const term = query.trim().toLocaleLowerCase();
  const matches = columns.filter(
    (column) =>
      column.id &&
      `${column.physical_name} ${column.name ?? ""}`
        .toLocaleLowerCase()
        .includes(term),
  );
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          aria-label={label}
          title={label}
          aria-expanded={open}
        >
          {value ? columnLabel(columns, value) : label}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64" aria-label={label}>
        <Input
          aria-label={`${label}を検索`}
          placeholder="カラム名を検索"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="grid max-h-52 gap-1 overflow-auto">
          {matches.map((column) => (
            <Button
              key={column.id}
              variant="ghost"
              size="sm"
              className="justify-start"
              onClick={() => {
                onSelect(column.id!);
                setOpen(false);
              }}
            >
              {column.physical_name || column.name}{" "}
              <span className="text-xs text-muted-foreground">
                {databaseColumnType(column)}
              </span>
            </Button>
          ))}
          {!matches.length && (
            <p className="p-1 text-xs text-muted-foreground">
              選択できるカラムがありません。
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ColumnSelection({
  columns,
  value,
  disabled,
  onChange,
  label,
}: {
  columns: DatabaseColumn[];
  value: string[];
  disabled: boolean;
  onChange: (value: string[]) => void;
  label: string;
}) {
  return (
    <fieldset className="space-y-1 text-xs">
      <legend className="font-medium">{label}</legend>
      <ol className="flex flex-wrap items-center gap-1">
        {value.map((id, index) => (
          <li
            key={id}
            className="inline-flex items-center gap-1 rounded-md border px-1.5"
          >
            {index + 1}. {columnLabel(columns, id)}
            {!disabled && (
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-5"
                aria-label={`${columnLabel(columns, id)}を解除`}
                onClick={() => onChange(value.filter((item) => item !== id))}
              >
                <XIcon />
              </Button>
            )}
          </li>
        ))}
      </ol>
      {!value.length && disabled && <p>未指定</p>}
      {!disabled && (
        <ColumnPicker
          columns={columns.filter((column) => !value.includes(column.id ?? ""))}
          label={`${label}を追加`}
          onSelect={(id) => onChange([...value, id])}
        />
      )}
    </fieldset>
  );
}

function ForeignKeyPairs({
  columns,
  remote,
  value,
  readOnly,
  onChange,
}: {
  columns: DatabaseColumn[];
  remote: DatabaseColumn[];
  value: DatabaseConstraint;
  readOnly: boolean;
  onChange: (value: DatabaseConstraint) => void;
}) {
  const [adding, setAdding] = useState<{ local?: string; target?: string }>();
  const local = value.column_ids ?? [];
  const target = value.target_column_ids ?? [];
  const pairs = Array.from(
    { length: Math.max(local.length, target.length) },
    (_, index) => [local[index], target[index]] as const,
  );
  const save = (
    next: Array<readonly [string | undefined, string | undefined]>,
  ) =>
    onChange({
      ...value,
      column_ids: next.flatMap(([source]) => (source ? [source] : [])),
      target_column_ids: next.flatMap(([, destination]) =>
        destination ? [destination] : [],
      ),
    });
  const localCandidates = (index: number) =>
    columns.filter(
      (column) =>
        !local.includes(column.id ?? "") || column.id === local[index],
    );
  const targetCandidates = (index: number) =>
    remote.filter(
      (column) =>
        !target.includes(column.id ?? "") || column.id === target[index],
    );
  return (
    <div className="space-y-2">
      <DesignResults
        label="外部キーのカラム対応"
        headers={[
          "順序",
          "自カラム",
          "参照先カラム",
          ...(readOnly ? [] : ["操作"]),
        ]}
      >
        {pairs.map(([source, destination], index) => (
          <tr key={`${source ?? ""}:${destination ?? ""}:${index}`}>
            <td>{index + 1}</td>
            <td>
              {readOnly ? (
                columnLabel(columns, source)
              ) : (
                <ColumnPicker
                  columns={localCandidates(index)}
                  label={`自カラム ${index + 1}`}
                  value={source}
                  onSelect={(id) =>
                    save(
                      pairs.map((pair, at) =>
                        index === at ? [id, pair[1]] : pair,
                      ),
                    )
                  }
                />
              )}
            </td>
            <td>
              {readOnly || !remote.length ? (
                columnLabel(remote, destination)
              ) : (
                <ColumnPicker
                  columns={targetCandidates(index)}
                  label={`参照先カラム ${index + 1}`}
                  value={destination}
                  onSelect={(id) =>
                    save(
                      pairs.map((pair, at) =>
                        index === at ? [pair[0], id] : pair,
                      ),
                    )
                  }
                />
              )}
            </td>
            {!readOnly && (
              <td className="text-nowrap">
                {([-1, 1] as const).map((step) => (
                  <Button
                    key={step}
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`対応 ${index + 1} を${step < 0 ? "上" : "下"}へ移動`}
                    disabled={
                      index + step < 0 ||
                      index + step >= pairs.length ||
                      local.length !== target.length
                    }
                    onClick={() => {
                      const next = [...pairs];
                      [next[index], next[index + step]] = [
                        next[index + step],
                        next[index],
                      ];
                      save(next);
                    }}
                  >
                    {step < 0 ? <ArrowUpIcon /> : <ArrowDownIcon />}
                  </Button>
                ))}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`対応 ${index + 1} を解除`}
                  onClick={() => save(pairs.filter((_, at) => index !== at))}
                >
                  <XIcon />
                </Button>
              </td>
            )}
          </tr>
        ))}
        {!readOnly && adding && (
          <tr>
            <td>{pairs.length + 1}</td>
            <td>
              <ColumnPicker
                columns={localCandidates(pairs.length)}
                label="新しい自カラム"
                value={adding.local}
                onSelect={(local) => setAdding({ ...adding, local })}
              />
            </td>
            <td>
              <ColumnPicker
                columns={targetCandidates(pairs.length)}
                label="新しい参照先カラム"
                value={adding.target}
                onSelect={(target) => setAdding({ ...adding, target })}
              />
            </td>
            <td className="text-nowrap">
              <Button
                size="sm"
                disabled={!adding.local || !adding.target}
                onClick={() => {
                  save([...pairs, [adding.local, adding.target]]);
                  setAdding(undefined);
                }}
              >
                対応を追加
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setAdding(undefined)}
              >
                取消
              </Button>
            </td>
          </tr>
        )}
      </DesignResults>
      {!pairs.length && !adding && (
        <p className="text-xs text-muted-foreground">
          カラムの対応は未設定です。
        </p>
      )}
      {!readOnly && !adding && (
        <Button
          size="sm"
          variant="outline"
          disabled={!remote.length || local.length !== target.length}
          onClick={() => setAdding({})}
        >
          <PlusIcon /> 対応を追加
        </Button>
      )}
      {local.length !== target.length && (
        <p role="status" className="text-xs">
          自カラムと参照先カラムの対応を確認してください。
        </p>
      )}
    </div>
  );
}

function DatabaseDetails({
  projectId,
  id,
  content,
  onChange,
  tab,
  readOnly,
  onReview,
  revision,
  focusPath,
}: {
  projectId: number;
  id?: number;
  content: DatabaseSpecification;
  onChange: (value: DatabaseSpecification) => void;
  tab: string;
  readOnly: boolean;
  onReview?: Review;
  revision?: number;
  focusPath?: string | null;
}) {
  const options = useQuery({
    queryKey: [...designKey(projectId), "tables"],
    queryFn: () =>
      readDesignDiagram(projectId, { kind: "database", page_size: 100 }),
    enabled: tab === "relationships" && !revision,
  });
  const columns = content.columns ?? [];
  const relations = useQuery({
    queryKey: [...designKey(projectId), "table-relations", id],
    queryFn: ({ signal }) =>
      readDesignDiagram(
        projectId,
        {
          kind: "database",
          q: specificationCode({ kind: "database", id: id! }),
          page_size: 1,
          include_references: true,
        },
        { signal },
      ),
    enabled: Boolean(
      id && !revision && ["constraints", "relationships"].includes(tab),
    ),
  });
  const label = (target?: number | null) => {
    if (!target) return "—";
    if (id === target) return `${content.namespace}.${content.physical_name}`;
    const node = relations.data?.nodes.find((node) => node.id === target);
    return node
      ? `${node.subtype}.${node.identifier || node.title}`
      : specificationCode({ kind: "database", id: target });
  };
  const keys = databaseColumnKeys(content);
  const focusedRow = focusPath?.startsWith(`content/${tab}/`)
    ? focusPath.split("/")[2]
    : undefined;

  if (tab === "columns")
    return (
      <DesignGrid<DatabaseColumn>
        editCell
        detailsBelow
        highlightedId={focusedRow}
        rows={columns}
        onChange={(columns) => onChange({ ...content, columns })}
        create={() => ({
          id: uid(),
          name: "",
          physical_name: "",
          data_type: "text",
          nullable: true,
        })}
        columns={[
          { key: "name", label: "論理名" },
          { key: "physical_name", label: "物理名" },
          {
            key: "data_type",
            label: "型",
            format: databaseColumnType,
            choices: databaseTypes.map((type) => [type, type]),
          },
          {
            key: "identity",
            label: "PK / FK",
            displayOnly: true,
            format: (column) =>
              [...(keys.get(column.id ?? "") ?? [])].join(" / ") || "—",
          },
          { key: "nullable", label: "NULL許容", type: "boolean" },
          { key: "default_value", label: "既定値" },
          { key: "logical_type", label: "論理型" },
          { key: "logical_constraint", label: "業務上の制約" },
          { key: "length", label: "長さ", type: "number" },
          { key: "precision", label: "精度", type: "number" },
          { key: "scale", label: "スケール", type: "number" },
          { key: "generated_expression", label: "生成式", nullable: true },
          { key: "description", label: "説明" },
        ]}
        initiallyHidden={[
          "logical_type",
          "logical_constraint",
          "length",
          "precision",
          "scale",
          "generated_expression",
          "description",
        ]}
        bulkLimit={250}
        label="カラム"
        path="content/columns"
        readOnly={readOnly}
        onReview={onReview}
        details={(row, update) => (
          <>
            <Property
              label="論理型"
              value={row.logical_type}
              readOnly={readOnly}
              onChange={(logical_type) => update({ ...row, logical_type })}
            />
            <Property
              label="業務上の制約"
              value={row.logical_constraint}
              readOnly={readOnly}
              onChange={(logical_constraint) =>
                update({ ...row, logical_constraint })
              }
            />
            <Property
              label="生成式"
              value={row.generated_expression}
              readOnly={readOnly}
              onChange={(generated_expression) =>
                update({
                  ...row,
                  generated_expression: generated_expression.trim()
                    ? generated_expression
                    : null,
                })
              }
            />
            <Property
              label="説明"
              value={row.description}
              readOnly={readOnly}
              onChange={(description) => update({ ...row, description })}
            />
            {(["length", "precision", "scale"] as const).map((key, index) => (
              <label key={key} className="flex flex-col gap-1 text-xs">
                {["長さ", "精度", "スケール"][index]}
                <DefinitionInput
                  type="number"
                  min={0}
                  value={row[key] ?? ""}
                  readOnly={readOnly}
                  onChange={(event) =>
                    update({
                      ...row,
                      [key]: event.target.value
                        ? Number(event.target.value)
                        : null,
                    })
                  }
                />
              </label>
            ))}
            <label className="flex flex-col gap-1 text-xs">
              IDENTITY
              <DefinitionSelect
                className={select}
                value={row.identity ?? ""}
                readOnly={readOnly}
                onChange={(event) =>
                  update({
                    ...row,
                    identity: (event.target.value ||
                      null) as DatabaseColumn["identity"],
                  })
                }
              >
                <option value="">なし</option>
                <option value="always">ALWAYS</option>
                <option value="by_default">BY DEFAULT</option>
              </DefinitionSelect>
            </label>
          </>
        )}
      />
    );
  if (tab === "constraints")
    return (
      <DesignGrid<DatabaseConstraint>
        editCell
        detailsBelow
        highlightedId={focusedRow}
        rows={content.constraints ?? []}
        onChange={(constraints) => onChange({ ...content, constraints })}
        create={() => ({
          id: uid(),
          kind: "primary_key",
          name: "",
          column_ids: [],
        })}
        columns={[
          { key: "name", label: "制約名" },
          {
            key: "kind",
            label: "種別",
            choices: [
              ["primary_key", "PRIMARY KEY"],
              ["foreign_key", "FOREIGN KEY"],
              ["unique", "UNIQUE"],
              ["check", "CHECK"],
              ["not_null", "NOT NULL"],
            ],
          },
          {
            key: "column_ids",
            label: "対象カラム・順序",
            displayOnly: true,
            format: (row) => orderedColumns(columns, row.column_ids),
          },
          {
            key: "target_id",
            label: "参照先",
            displayOnly: true,
            format: (row) => label(row.target_id),
          },
          {
            key: "on_delete",
            label: "削除時",
            displayOnly: true,
            format: (row) =>
              row.kind === "foreign_key" ? (row.on_delete ?? "未指定") : "—",
          },
          {
            key: "on_update",
            label: "更新時",
            displayOnly: true,
            format: (row) =>
              row.kind === "foreign_key" ? (row.on_update ?? "未指定") : "—",
          },
          { key: "expression", label: "式" },
          { key: "description", label: "説明" },
        ]}
        label="制約"
        path="content/constraints"
        readOnly={readOnly}
        onReview={onReview}
        details={(row, update) => (
          <ConstraintDetails
            projectId={projectId}
            id={id}
            value={row}
            collectionId={content.collection_id ?? null}
            columns={columns}
            readOnly={readOnly}
            revision={revision}
            onChange={update}
          />
        )}
      />
    );
  if (tab === "indexes")
    return (
      <DesignGrid<DatabaseIndex>
        editCell
        detailsBelow
        highlightedId={focusedRow}
        rows={content.indexes ?? []}
        onChange={(indexes) => onChange({ ...content, indexes })}
        create={() => ({
          id: uid(),
          name: "",
          method: "btree",
          column_ids: [],
        })}
        columns={[
          { key: "name", label: "名前" },
          {
            key: "method",
            label: "方式",
            choices: ["btree", "hash", "gin", "gist", "brin", "spgist"].map(
              (value) => [value, value],
            ),
          },
          { key: "unique", label: "一意", type: "boolean" },
          {
            key: "column_ids",
            label: "キー列・順序",
            displayOnly: true,
            format: (row) => orderedColumns(columns, row.column_ids),
          },
          {
            key: "descending",
            label: "降順の列",
            displayOnly: true,
            format: (row) => orderedColumns(columns, row.descending),
          },
          { key: "predicate", label: "条件" },
        ]}
        label="インデックス"
        path="content/indexes"
        readOnly={readOnly}
        onReview={onReview}
        details={(row, update) => (
          <>
            <ColumnSelection
              columns={columns}
              value={row.column_ids ?? []}
              disabled={readOnly}
              label="対象カラム（選択順）"
              onChange={(column_ids) =>
                update({
                  ...row,
                  column_ids,
                  descending: row.descending?.filter((id) =>
                    column_ids.includes(id),
                  ),
                })
              }
            />
            <ColumnSelection
              columns={columns.filter(
                (column) => !!column.id && row.column_ids?.includes(column.id),
              )}
              value={row.descending ?? []}
              disabled={readOnly}
              label="降順"
              onChange={(descending) => update({ ...row, descending })}
            />
            <Property
              label="条件"
              multiline
              value={row.predicate}
              readOnly={readOnly}
              onChange={(predicate) => update({ ...row, predicate })}
            />
          </>
        )}
      />
    );
  if (tab === "relationships")
    return (
      <section className="min-w-0 space-y-3">
        <div className="rounded-md border p-3">
          <h2 className="font-semibold">物理外部キー</h2>
          <p className="text-xs text-muted-foreground">
            PostgreSQLの制約として保存します。変更は参照元の制約を開いて行います。
          </p>
          {relations.isPending && !revision && id && (
            <p role="status" className="text-xs">
              参照元を読み込み中…
            </p>
          )}
          {relations.isError && <FormApiError error={relations.error} />}
          {(["outgoing", "incoming"] as const).map((direction) => {
            const edges =
              direction === "incoming"
                ? (relations.data?.edges ?? []).filter(
                    (edge) =>
                      edge.kind === "foreign_key" && edge.target_id === id,
                  )
                : [];
            const own =
              direction === "outgoing"
                ? (content.constraints ?? []).filter(
                    (constraint) => constraint.kind === "foreign_key",
                  )
                : [];
            return (
              <div key={direction} className="mt-2 space-y-1 text-sm">
                <h3>
                  {direction === "outgoing" ? "参照先" : "参照元"}{" "}
                  {revision && direction === "incoming"
                    ? "（固定版で取得なし）"
                    : `${own.length + edges.length}件`}
                </h3>
                {own.map((constraint) => (
                  <p key={constraint.id} className="wrap-anywhere">
                    {revision ? (
                      constraint.name
                    ) : (
                      <Link
                        className="text-primary hover:underline"
                        href={`${specificationHref(projectId, id)}?tab=constraints&focus=${encodeURIComponent(`content/constraints/${constraint.id}`)}`}
                      >
                        {constraint.name}
                      </Link>
                    )}
                    <span className="mx-2">
                      {orderedColumns(columns, constraint.column_ids)} →{" "}
                      {label(constraint.target_id)}
                    </span>
                  </p>
                ))}
                {edges.map((edge) => (
                  <p
                    key={`${edge.source_id}:${edge.id}`}
                    className="wrap-anywhere"
                  >
                    <Link
                      className="text-primary hover:underline"
                      href={`${specificationHref(projectId, edge.source_id)}?tab=constraints&focus=${encodeURIComponent(`content/constraints/${edge.id}`)}`}
                    >
                      {label(edge.source_id)} · {edge.name}
                    </Link>
                  </p>
                ))}
              </div>
            );
          })}
        </div>
        <div className="space-y-1">
          <h2 className="font-semibold">論理関連</h2>
          <p className="text-xs text-muted-foreground">
            設計上の関係です。外部キー制約とは別に管理します。参照先{" "}
            {content.relationships?.length ?? 0}件。
          </p>
          {!revision && relations.data && (
            <details className="text-sm">
              <summary>
                参照元{" "}
                {
                  relations.data.edges.filter(
                    (edge) => edge.kind === "logical" && edge.target_id === id,
                  ).length
                }
                件
              </summary>
              {relations.data.edges
                .filter(
                  (edge) => edge.kind === "logical" && edge.target_id === id,
                )
                .map((edge) => (
                  <p key={`${edge.source_id}:${edge.id}`}>
                    <Link
                      className="text-primary hover:underline"
                      href={`${specificationHref(projectId, edge.source_id)}?tab=relationships&focus=${encodeURIComponent(`content/relationships/${edge.id}`)}`}
                    >
                      {label(edge.source_id)} · {edge.name}
                    </Link>
                  </p>
                ))}
            </details>
          )}
        </div>
        <DesignGrid<DatabaseRelationship>
          rows={content.relationships ?? []}
          onChange={(relationships) => onChange({ ...content, relationships })}
          create={() => ({
            id: uid(),
            name: "",
            target_id: id ?? options.data?.nodes[0]?.id ?? 1,
            cardinality: null,
          })}
          columns={[
            { key: "name", label: "論理関連名" },
            {
              key: "cardinality",
              label: "多重度",
              nullable: true,
              choices: [
                ["one_to_one", "1 対 1"],
                ["one_to_many", "1 対 多"],
                ["many_to_many", "多 対 多"],
              ],
            },
            { key: "optional", label: "任意", type: "boolean" },
          ]}
          label="論理リレーション"
          path="content/relationships"
          readOnly={readOnly}
          onReview={onReview}
          details={(row, update) => (
            <>
              <label className="flex flex-col gap-1 text-xs">
                対象テーブル
                <DefinitionSelect
                  className={select}
                  readOnly={readOnly}
                  value={row.target_id}
                  onChange={(event) =>
                    update({ ...row, target_id: Number(event.target.value) })
                  }
                >
                  {!options.data?.nodes.some(
                    (node) => node.id === row.target_id,
                  ) && (
                    <option value={row.target_id}>DB-ID {row.target_id}</option>
                  )}
                  {options.data?.nodes.map((node) => (
                    <option value={node.id} key={node.id}>
                      {node.title}
                    </option>
                  ))}
                </DefinitionSelect>
              </label>
              <label className="flex flex-col gap-1 text-xs">
                対応する外部キー
                <DefinitionSelect
                  className={select}
                  readOnly={readOnly}
                  value={row.constraint_id ?? ""}
                  onChange={(event) =>
                    update({
                      ...row,
                      constraint_id: event.target.value || null,
                    })
                  }
                >
                  <option value="">未設定</option>
                  {content.constraints
                    ?.filter(
                      (item) =>
                        item.kind === "foreign_key" &&
                        item.target_id === row.target_id,
                    )
                    .map((item) => (
                      <option value={item.id} key={item.id}>
                        {item.name}
                      </option>
                    ))}
                </DefinitionSelect>
              </label>
              <Property
                label="論理仕様"
                value={row.description}
                readOnly={readOnly}
                onChange={(description) => update({ ...row, description })}
              />
            </>
          )}
        />
      </section>
    );
  return null;
}

export function ConstraintDetails({
  projectId,
  id,
  value,
  collectionId,
  columns,
  readOnly,
  revision,
  onChange,
  hideTarget = false,
}: {
  projectId: number;
  id?: number;
  value: DatabaseConstraint;
  collectionId?: string | null;
  columns: DatabaseColumn[];
  readOnly: boolean;
  revision?: number;
  onChange: (item: DatabaseConstraint) => void;
  hideTarget?: boolean;
}) {
  const targetId = value.target_id;
  const target = useQuery({
    queryKey: specificationKeys.detail(projectId, targetId ?? 0),
    queryFn: () => readSpecification(projectId, targetId!),
    enabled: Boolean(
      targetId && targetId !== id && value.kind === "foreign_key" && !revision,
    ),
  });
  const remote =
    targetId === id
      ? columns
      : target.data?.content.type === "database"
        ? (target.data.content.columns ?? [])
        : [];
  return (
    <>
      {value.kind !== "foreign_key" && (
        <ColumnSelection
          columns={columns}
          label="対象カラム（選択順）"
          value={value.column_ids ?? []}
          disabled={readOnly}
          onChange={(column_ids) => onChange({ ...value, column_ids })}
        />
      )}
      {value.kind === "check" && (
        <label className="flex flex-col gap-1 text-xs">
          CHECK式
          <DefinitionTextarea
            value={value.expression ?? ""}
            readOnly={readOnly}
            onChange={(event) =>
              onChange({ ...value, expression: event.target.value })
            }
          />
        </label>
      )}
      {value.kind === "foreign_key" && (
        <>
          {!hideTarget &&
            (revision ? (
              <p className="text-xs">
                固定版の参照先{" "}
                {targetId
                  ? specificationCode({ kind: "database", id: targetId })
                  : "未指定"}
              </p>
            ) : (
              <DesignReferenceField
                projectId={projectId}
                id={targetId}
                kind="database"
                fixedKind
                collectionId={collectionId}
                onSelect={
                  readOnly
                    ? undefined
                    : (id) => {
                        if (id === targetId) return;
                        if (
                          value.target_column_ids?.length &&
                          !window.confirm(
                            "参照先を変更すると、参照先カラムの選択を解除します。変更しますか？",
                          )
                        )
                          return;
                        onChange({
                          ...value,
                          target_id: id,
                          target_column_ids: [],
                        });
                      }
                }
              />
            ))}
          {target.isError && <FormApiError error={target.error} />}
          <ForeignKeyPairs
            key={targetId}
            columns={columns}
            remote={remote}
            value={value}
            readOnly={readOnly}
            onChange={onChange}
          />
          {(["on_delete", "on_update"] as const).map((key) => (
            <label className="flex flex-col gap-1 text-xs" key={key}>
              {key === "on_delete" ? "ON DELETE" : "ON UPDATE"}
              <DefinitionSelect
                className={select}
                readOnly={readOnly}
                value={value[key] ?? ""}
                onChange={(event) =>
                  onChange({ ...value, [key]: event.target.value })
                }
              >
                <option value="">未指定</option>
                {actions.map((action) => (
                  <option key={action}>{action}</option>
                ))}
              </DefinitionSelect>
            </label>
          ))}
        </>
      )}
    </>
  );
}
