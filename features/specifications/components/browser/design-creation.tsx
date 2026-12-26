import { selectClass } from "./browser-controls";

import {
  type useDesignLocation,
  type DesignBrowserProps,
} from "./design-location";
import { type useDesignCatalog } from "./design-catalog";
import { type useDiagramSelection } from "./diagram-inspector";

import { useDesignDeparture } from "./use-design-departure";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type MouseEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import {
  MutationFeedback,
  mutationFailure,
} from "@/components/shared/forms/mutation-feedback";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { SpecificationRead } from "@/lib/api/generated/model";
import { createSpecification } from "../../lib/api";
import { initialValues, specificationCode } from "../../lib/specification";
import {
  saveScreenListEdits,
  savePlacements,
  updateMemberships,
} from "../../lib/workspace";
import { designDetailHref } from "../../lib/design-navigation";
import { ScreenWorkPane } from "../workspace/screen-work-pane";
import { useDesignFormGuard } from "../workspace/use-design-form-guard";
import { DesignQuickAddRow } from "../workspace/design-quick-add-row";
import { DesignBatchCreate } from "../workspace/design-batch-create";

const draftMethods = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
  "TRACE",
] as const;

type DraftMethod = (typeof draftMethods)[number];

const emptyCreateDetails = {
  method: "" as DraftMethod | "",
  path: "",
  physical: "",
  summary: "",
};

export function useDesignCreation(
  location: ReturnType<typeof useDesignLocation>,
  props: DesignBrowserProps,
  selection: ReturnType<typeof useDiagramSelection>,
  catalog: ReturnType<typeof useDesignCatalog>,
  departure: ReturnType<typeof useDesignDeparture>,
) {
  const {
    setId,
    namespace,
    screenView,
    isScreen,
    canEdit,
    group,
    view,
    browserParams,
    canCreate,
    apiId,
  } = location;
  const { kind, projectId } = props;
  const { groupedEr, select } = selection;
  const { refresh, graphAccessDenied, selectedSet } = catalog;
  const router = useRouter();

  const [name, setName] = useState("");
  const [screenAdding, setScreenAdding] = useState(false);
  const [newScreenResult, setNewScreenResult] = useState<{
    id: number;
    title: string;
  }>();

  const screenAddingTrigger = useRef<HTMLElement | null>(null);
  const layoutAddingTrigger = useRef<HTMLButtonElement | null>(null);
  const closeScreenAdd = () => {
    setScreenAdding(false);
    requestAnimationFrame(() =>
      screenAddingTrigger.current?.focus({ preventScroll: true }),
    );
  };
  const [creation, setCreation] = useState<{
    x?: number;
    y?: number;
  } | null>(null);
  const [batchCreate, setBatchCreate] = useState<{
    setId: string;
    namespace: string;
    group: string;
    label: string;
  } | null>(null);
  const [quickCreate, setQuickCreate] = useState(false);
  const quickTrigger = useRef<HTMLButtonElement>(null);
  const quickInput = useRef<HTMLInputElement>(null);
  const creating = useRef(false);
  const [createDetails, setCreateDetails] = useState(emptyCreateDetails);
  const [lastCreated, setLastCreated] = useState<SpecificationRead>();
  const createTrigger = useRef<HTMLButtonElement>(null);
  const batchTrigger = useRef<HTMLButtonElement>(null);

  function createDesignDraft(
    title: string,
    context = { setId, namespace },
    details = emptyCreateDetails,
  ) {
    const { content } = initialValues(kind);
    if (content.type === "api") {
      content.method = details.method || null;
      content.path = details.path.trim();
      content.provisional = !content.method || !content.path;
    }
    if (content.type === "screen" && screenView === "layouts")
      content.screen_kind = "layout";
    if (
      (content.type === "api" || content.type === "database") &&
      context.setId
    )
      content.collection_id = context.setId;
    if (content.type === "database") {
      if (context.namespace) content.namespace = context.namespace;
      if (details.physical.trim())
        content.physical_name = details.physical.trim();
    }
    return createSpecification(projectId, {
      title,
      summary: details.summary.trim(),
      content,
    });
  }
  const create = useMutation({
    mutationFn: async ({
      title,
      asGroup,
    }: {
      title: string;
      asGroup: string;
      openDetail?: boolean;
    }) => {
      if (isScreen && canEdit) {
        const request = {
          request_id: crypto.randomUUID(),
          edits: [
            {
              title,
              group_ids: asGroup ? [asGroup] : undefined,
              screen_kind: (screenView === "layouts" ? "layout" : "other") as
                "layout" | "other",
            },
          ],
        };
        const [created] = await saveScreenListEdits(projectId, request);
        return {
          row: created,
          createdKind: screenView === "layouts" ? "layout" : "screen",
        };
      }
      const created = await createDesignDraft(
        title,
        { setId, namespace },
        quickCreate ? emptyCreateDetails : createDetails,
      );
      if (asGroup) {
        try {
          await updateMemberships(projectId, created.id, {
            version: created.version,
            group_ids: [asGroup],
          });
        } catch {
          return {
            row: created,
            partial:
              "設計を作成しました。グループへの登録はプロパティから再試行できます。",
          };
        }
      }
      try {
        if (
          creation?.x !== undefined &&
          creation.y !== undefined &&
          kind !== "api"
        ) {
          await savePlacements(projectId, {
            group_id: group && group !== "unclassified" ? group : null,
            placements: [
              { specification_id: created.id, x: creation.x, y: creation.y },
            ],
          });
        }
      } catch {
        return {
          row: created,
          partial:
            "設計を作成しました。配置または接続の保存を再試行してください。",
        };
      }
      return { row: created };
    },
    onSuccess: async ({ row, partial }, variables) => {
      setName("");
      setCreation(null);
      setQuickCreate(false);
      setCreateDetails(emptyCreateDetails);
      if (!isScreen && "kind" in row) {
        setLastCreated(row);
        if (variables.openDetail && !partial) {
          router.push(designDetailHref(projectId, row.id, view, browserParams));
        } else if (view === "diagram" && !groupedEr) {
          select(row.id);
        } else if (quickCreate) {
          requestAnimationFrame(() =>
            quickTrigger.current?.focus({ preventScroll: true }),
          );
        }
      }
      await refresh();
    },
    onSettled: () => {
      creating.current = false;
    },
  });
  const allowCreateDeparture = useDesignFormGuard({
    busy: creating,
    pending: !isScreen && create.isPending,
    dirty: Boolean(
      !isScreen &&
      (creation || quickCreate) &&
      (name.trim() ||
        Object.values(createDetails).some((field) => field.trim())),
    ),
    message: "登録フォームの入力内容を破棄しますか？",
  });

  const createLabel = kind === "api" ? "APIを追加" : "テーブルを追加";
  const saveName = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      !name.trim() ||
      creating.current ||
      create.isPending ||
      createUnconfirmed
    )
      return;
    if (
      !quickCreate &&
      kind === "api" &&
      Boolean(createDetails.method) !== Boolean(createDetails.path.trim())
    )
      return;
    creating.current = true;
    create.mutate({
      title: name.trim(),
      asGroup: group === "unclassified" ? "" : group,
      openDetail:
        event.nativeEvent instanceof SubmitEvent &&
        (event.nativeEvent.submitter as HTMLButtonElement | null)?.value ===
          "detail",
    });
  };

  const createUnconfirmed = Boolean(
    create.error && mutationFailure(create.error) === "unknown",
  );
  function closeCreate() {
    if (!allowCreateDeparture()) return;
    setCreation(null);
    setCreateDetails(emptyCreateDetails);
    setName("");
    requestAnimationFrame(() =>
      createTrigger.current?.focus({ preventScroll: true }),
    );
  }
  function closeBatch() {
    setBatchCreate(null);
    requestAnimationFrame(() =>
      batchTrigger.current?.focus({ preventScroll: true }),
    );
  }

  const newScreen = () => {
    screenAddingTrigger.current = document.activeElement as HTMLElement | null;
    setNewScreenResult(undefined);
    setScreenAdding(true);
  };
  const closeScreenOnDeparture = () => {
    if (!departure.allowScreenCreate()) return false;
    if (screenAdding) setScreenAdding(false);
    return true;
  };
  const addLayout = (event: MouseEvent<HTMLButtonElement>) => {
    layoutAddingTrigger.current = event.currentTarget;
    create.reset();
    setCreation({});
  };

  function cancelCreation() {
    setBatchCreate(null);
    setCreation(null);
    setQuickCreate(false);
    setCreateDetails(emptyCreateDetails);
    setName("");
  }
  const startAt = (position?: { x: number; y: number }) =>
    setCreation(position ?? {});

  const createButtons = canCreate &&
    !apiId &&
    !graphAccessDenied &&
    view !== "diagram" && (
      <>
        {view === "list" && (
          <Button
            ref={batchTrigger}
            size="sm"
            variant="outline"
            disabled={Boolean(creation || batchCreate || quickCreate)}
            onClick={() =>
              setBatchCreate({
                setId,
                namespace,
                group,
                label:
                  selectedSet?.name ??
                  (kind === "api" ? "未所属のAPI" : "未所属のテーブル"),
              })
            }
          >
            一括登録
          </Button>
        )}
        <Button
          ref={createTrigger}
          size="sm"
          aria-label={createLabel}
          disabled={Boolean(creation || batchCreate || quickCreate)}
          onClick={() => {
            create.reset();
            setCreation({});
          }}
        >
          <PlusIcon />
          <span className="hidden sm:inline">{createLabel}</span>
          <span className="sm:hidden">追加</span>
        </Button>
      </>
    );
  function quickAddRow(columnCount: number) {
    return (
      canCreate &&
      view === "list" && (
        <DesignQuickAddRow
          open={quickCreate}
          columns={columnCount + 1}
          label={createLabel}
          triggerRef={quickTrigger}
          onOpen={() => {
            if (creation || batchCreate) return;
            create.reset();
            setQuickCreate(true);
            requestAnimationFrame(() =>
              quickInput.current?.focus({
                preventScroll: true,
              }),
            );
          }}
          onKeyDown={(event) => {
            if (
              event.key !== "Escape" ||
              event.defaultPrevented ||
              creating.current ||
              create.isPending ||
              event.nativeEvent.isComposing
            )
              return;
            event.preventDefault();
            if (
              name.trim() &&
              !window.confirm("クイック登録の入力を破棄しますか？")
            )
              return;
            setQuickCreate(false);
            setName("");
            requestAnimationFrame(() =>
              quickTrigger.current?.focus({
                preventScroll: true,
              }),
            );
          }}
        >
          <tr className="h-11">
            <td colSpan={columnCount + 1} className="border-t px-1">
              <form
                className="sticky left-0 flex max-w-[min(26rem,70vw)] items-center gap-2"
                onSubmit={saveName}
              >
                <Input
                  ref={quickInput}
                  aria-label="クイック登録の名称"
                  placeholder="名称"
                  value={name}
                  readOnly={create.isPending}
                  required
                  maxLength={200}
                  onChange={(event) => setName(event.target.value)}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" &&
                      (event.nativeEvent.isComposing || event.keyCode === 229)
                    )
                      event.preventDefault();
                  }}
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={
                    !name.trim() ||
                    create.isPending ||
                    Boolean(createUnconfirmed)
                  }
                >
                  追加
                </Button>
              </form>
              <div className="sticky left-0 max-w-[min(26rem,70vw)]">
                {create.isPending && <MutationFeedback state="pending" />}
                <FormApiError error={create.error} />
              </div>
              {createUnconfirmed && (
                <p role="status" className="text-xs">
                  登録結果を一覧で確認してください。
                </p>
              )}
            </td>
          </tr>
        </DesignQuickAddRow>
      )
    );
  }
  return {
    creation,
    createLabel,
    create,
    closeCreate,
    saveName,
    name,
    setName,
    createDetails,
    setCreateDetails,
    createUnconfirmed,
    batchCreate,
    closeBatch,
    createDesignDraft,
    closeScreenOnDeparture,
    screenAdding,
    closeScreenAdd,
    setNewScreenResult,
    router,
    newScreen,
    newScreenResult,
    addLayout,
    setCreation,
    layoutAddingTrigger,
    allowCreateDeparture,
    quickAddRow,
    cancelCreation,
    createButtons,
    startAt,
    lastCreated,
    quickCreate,
  } as const;
}

export function renderDesignCreationDialogsView(
  props: DesignBrowserProps,
  creationFlow: ReturnType<typeof useDesignCreation>,
  location: ReturnType<typeof useDesignLocation>,
  catalog: ReturnType<typeof useDesignCatalog>,
  departure: ReturnType<typeof useDesignDeparture>,
) {
  const { kind, projectId } = props;
  const {
    creation,
    createLabel,
    create,
    closeCreate,
    saveName,
    name,
    setName,
    createDetails,
    setCreateDetails,
    createUnconfirmed,
    batchCreate,
    closeBatch,
    createDesignDraft,
  } = creationFlow;
  const { canCreate, group } = location;
  const { groups, graph, refresh } = catalog;
  const overlay =
    kind === "screen" ? null : (
      <>
        {creation && canCreate && (
          <ScreenWorkPane
            projectId={projectId}
            preference={`design:${kind}:create`}
            title={createLabel}
            busy={create.isPending}
            close={closeCreate}
          >
            <form
              className="flex min-h-0 min-w-0 flex-1 flex-col"
              onSubmit={saveName}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  (event.nativeEvent.isComposing || event.keyCode === 229)
                )
                  event.preventDefault();
              }}
            >
              <div className="min-h-0 flex-1 space-y-3 overflow-auto p-4">
                <fieldset
                  disabled={create.isPending}
                  className="grid min-w-0 gap-3"
                >
                  <p className="text-sm text-muted-foreground">
                    下書きを作成します。{" "}
                    {group && group !== "unclassified"
                      ? groups.find((item) => item.id === group)?.name
                      : "未分類"}
                  </p>
                  <Input
                    aria-label="新しい設計の名前"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={200}
                    autoFocus
                    required
                    placeholder="名称"
                  />
                  {kind === "api" && (
                    <ApiCreationFields
                      createDetails={createDetails}
                      setCreateDetails={setCreateDetails}
                    />
                  )}
                  {kind === "database" && (
                    <label className="grid gap-1 text-sm">
                      物理名
                      <Input
                        value={createDetails.physical}
                        maxLength={63}
                        onChange={(event) =>
                          setCreateDetails({
                            ...createDetails,
                            physical: event.target.value,
                          })
                        }
                      />
                    </label>
                  )}
                  <label className="grid gap-1 text-sm">
                    目的
                    <Textarea
                      value={createDetails.summary}
                      maxLength={5000}
                      onChange={(event) =>
                        setCreateDetails({
                          ...createDetails,
                          summary: event.target.value,
                        })
                      }
                    />
                  </label>
                </fieldset>
                {create.isPending && <MutationFeedback state="pending" />}
                <FormApiError error={create.error} />
                {createUnconfirmed && (
                  <div className="grid gap-2">
                    <MutationFeedback state="unknown" />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        const lookup = await graph.refetch();
                        if (
                          !lookup.isError &&
                          window.confirm("一覧で登録結果を照合しましたか？")
                        )
                          create.reset();
                      }}
                    >
                      一覧を再取得して照合
                    </Button>
                  </div>
                )}
              </div>
              <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t p-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={create.isPending}
                  onClick={closeCreate}
                >
                  取消
                </Button>
                <Button
                  type="submit"
                  variant="outline"
                  disabled={
                    create.isPending || !name.trim() || createUnconfirmed
                  }
                >
                  下書きを作成
                </Button>
                <Button
                  type="submit"
                  value="detail"
                  disabled={
                    create.isPending || !name.trim() || createUnconfirmed
                  }
                >
                  作成して詳細へ
                </Button>
              </footer>
            </form>
          </ScreenWorkPane>
        )}
        {batchCreate && canCreate && (
          <DesignBatchCreate
            projectId={projectId}
            kind={kind}
            title={kind === "api" ? "APIを表から登録" : "テーブルを表から登録"}
            scope={batchCreate.label}
            guardRef={departure.batchGuard}
            close={closeBatch}
            refresh={refresh}
            save={async (title) => {
              const row = await createDesignDraft(title, batchCreate);
              if (batchCreate.group) {
                try {
                  await updateMemberships(projectId, row.id, {
                    version: row.version,
                    group_ids: [batchCreate.group],
                  });
                } catch {
                  return `${specificationCode(row)} · グループへの登録を確認してください。`;
                }
              }
              return specificationCode(row);
            }}
          />
        )}
      </>
    );

  return { overlay } as const;
}

function ApiCreationFields({
  createDetails,
  setCreateDetails,
}: {
  createDetails: typeof emptyCreateDetails;
  setCreateDetails: (value: typeof emptyCreateDetails) => void;
}) {
  return (
    <>
      <label className="grid gap-1 text-sm">
        HTTPメソッド
        <select
          className={selectClass}
          value={createDetails.method}
          onChange={(event) =>
            setCreateDetails({
              ...createDetails,
              method: event.target.value as DraftMethod | "",
            })
          }
        >
          <option value="">未定</option>
          {draftMethods.map((method) => (
            <option key={method} value={method}>
              {method}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        APIパス
        <Input
          value={createDetails.path}
          maxLength={512}
          placeholder="/items"
          required={Boolean(createDetails.method)}
          onChange={(event) =>
            setCreateDetails({
              ...createDetails,
              path: event.target.value,
            })
          }
        />
      </label>
      {createDetails.path.trim() && !createDetails.method && (
        <p role="status" className="text-xs">
          パスとメソッドを一緒に入力してください。
        </p>
      )}
    </>
  );
}
