import { type useDesignCreation } from "./design-creation";

import {
  type useDesignLocation,
  type useScreenHistory,
  type DesignBrowserProps,
} from "./design-location";
import { type useDesignCatalog, type useDiagramSave } from "./design-catalog";

import { useDesignDeparture } from "./use-design-departure";
import Link from "next/link";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  screenListDetailHref,
  specificationCode,
  specificationHref,
} from "../../lib/specification";
import { designDetailHref } from "../../lib/design-navigation";
import { SpecificationPage } from "../specification-page";
import { ScreenDiagramEditor } from "../workspace/screen-diagram-editor";
import { ScreenLayoutsView } from "../workspace/screen-layouts-view";
import { ScreenListTable } from "../workspace/screen-list-table";
import { ScreenCreatePane } from "../workspace/screen-create-pane";

export function renderScreenPanelView(
  location: ReturnType<typeof useDesignLocation>,
  historyView: ReturnType<typeof useScreenHistory>,
  props: DesignBrowserProps,
  departure: ReturnType<typeof useDesignDeparture>,
  creationFlow: ReturnType<typeof useDesignCreation>,
  catalog: ReturnType<typeof useDesignCatalog>,
  diagramSave: ReturnType<typeof useDiagramSave>,
) {
  const { browserParams, screenView, canCreate, canEdit } = location;
  const {
    screenSearchInput,
    listPage,
    listGroup,
    listUnclassified,
    diagramGroup,
    screenId,
    diagramExpanded,
    setListPage,
    lastList,
    screenSearch,
    changeScreenSearch,
  } = historyView;
  const { projectId, workspaceGuardRef, detail, onNavigate } = props;
  const {
    closeScreenOnDeparture,
    screenAdding,
    closeScreenAdd,
    setNewScreenResult,
    router,
    newScreen,
    newScreenResult,
    addLayout,
    create,
    creation,
    setCreation,
    layoutAddingTrigger,
    saveName,
    name,
    setName,
  } = creationFlow;
  const { groups, refresh, groupStatus, graph } = catalog;
  const { place, routeSave, diagramSaveNotice } = diagramSave;
  function renderScreen() {
    const screenListParams = new URLSearchParams(browserParams);
    screenListParams.set("q", screenSearchInput);
    screenListParams.set("page", String(listPage));
    const screenDetailHref = (id: number) =>
      screenView === "list"
        ? screenListDetailHref(
            projectId,
            id,
            listGroup,
            listUnclassified,
            undefined,
            screenListParams,
          )
        : designDetailHref(projectId, id, "diagram", browserParams);

    return (
      <ScreenDiagramEditor
        projectId={projectId}
        view={screenView}
        groupId={diagramGroup}
        screenId={screenId}
        expanded={diagramExpanded}
        listGroup={listGroup}
        listUnclassified={listUnclassified}
        listGuard={departure.listGuard}
        workspaceGuardRef={workspaceGuardRef}
        onListScopeChange={() => setListPage(1)}
        onPaneDeparture={closeScreenOnDeparture}
        rightPane={
          canCreate &&
          screenAdding && (
            <ScreenCreatePane
              projectId={projectId}
              groups={groups}
              groupId={(screenView === "list" ? listGroup : diagramGroup) || ""}
              canEdit={canEdit}
              close={closeScreenAdd}
              guardRef={departure.screenCreateGuard}
              created={(row, open) => {
                setNewScreenResult(row);
                closeScreenAdd();
                void refresh();
                if (open)
                  router.push(
                    screenView === "list"
                      ? screenListDetailHref(
                          projectId,
                          row.id,
                          listGroup,
                          listUnclassified,
                          undefined,
                          screenListParams,
                        )
                      : specificationHref(projectId, row.id),
                  );
              }}
            />
          )
        }
        renderAlternate={(diagramReturn) =>
          detail?.id ? (
            <div className="min-h-0 min-w-0 flex-1 overflow-auto px-3">
              <SpecificationPage
                projectId={projectId}
                id={detail?.id}
                routeRole={detail.role}
                workspaceActions={diagramReturn}
                onGuard={departure.registerInline}
              />
            </div>
          ) : (
            <>
              {(lastList.visited || screenView === "list") && (
                <div
                  className={
                    screenView === "list"
                      ? "flex min-h-0 flex-1 flex-col"
                      : "hidden"
                  }
                >
                  <ScreenListTable
                    projectId={projectId}
                    canEdit={canEdit}
                    canCreate={canCreate}
                    groups={groups}
                    groupId={listGroup}
                    unclassified={listUnclassified}
                    search={screenSearch}
                    searchValue={screenSearchInput}
                    onSearch={changeScreenSearch}

                    page={listPage}
                    onPage={setListPage}
                    onCreate={newScreen}
                    created={newScreenResult}
                    onCreated={setNewScreenResult}
                    guardCreateDeparture={closeScreenOnDeparture}
                    diagramReturn={diagramReturn}
                    navigationGuardRef={departure.listGuard}
                    active={screenView === "list"}
                  />
                </div>
              )}
              {screenView === "layouts" && (
                <ScreenLayoutsView
                  projectId={projectId}
                  canCreate={canCreate}
                  onCreate={addLayout}
                  onGuard={departure.registerInline}
                  createdId={
                    create.data?.createdKind === "layout"
                      ? create.data.row.id
                      : undefined
                  }
                />
              )}
            </>
          )
        }
        canEdit={canEdit}
        canCreate={canCreate}
        groups={groups}
        groupStatus={groupStatus}
        graph={graph.data}
        loading={graph.isPending}
        graphError={graph.error}
        onRetry={() => void graph.refetch()}
        onNavigate={onNavigate}
        detailHref={screenDetailHref}
        onOpen={(id) => router.push(screenDetailHref(id))}
        onAddScreen={newScreen}
        createdId={
          create.data?.createdKind === "screen" ? create.data.row.id : undefined
        }
        onPlace={(positions) => place.mutateAsync(positions)}
        onRoute={(edge, route) => routeSave.mutateAsync({ edge, route })}
        busy={place.isPending || routeSave.isPending}
        saveNotice={diagramSaveNotice}
        onSave={refresh}
        footerAlert={
          (screenView === "diagram" && newScreenResult) ||
          place.error ||
          graph.data?.has_more_references ||
          (graph.data?.total ?? 0) > 500 ? (
            <div className="shrink-0 px-2 py-1 text-xs text-muted-foreground">
              {screenView === "diagram" && newScreenResult && (
                <p
                  role="status"
                  className="truncate"
                  title={newScreenResult.title}
                >
                  {newScreenResult.title}を下書きに追加しました。{" "}
                  <Link
                    className="text-primary underline"
                    href={specificationHref(projectId, newScreenResult.id)}
                  >
                    {specificationCode({ ...newScreenResult, kind: "screen" })}
                    を開く
                  </Link>
                </p>
              )}
              <FormApiError error={place.error} />
              {graph.data?.has_more_references && (
                <p role="status">
                  参照先の表示上限に達しました。機能別の図で絞り込めます。
                </p>
              )}
              {(graph.data?.total ?? 0) > 500 && (
                <p role="status">
                  図に表示できるのは先頭500画面です。機能別の図で確認できます。
                </p>
              )}
            </div>
          ) : null
        }
        dialogs={
          <Dialog
            open={Boolean(creation)}
            onOpenChange={(open) => {
              if (!open && !create.isPending) setCreation(null);
            }}
          >
            <DialogContent
              onCloseAutoFocus={(event) => {
                const trigger = layoutAddingTrigger.current;
                if (!trigger?.isConnected) return;
                event.preventDefault();
                trigger.focus({ preventScroll: true });
              }}
            >
              <DialogHeader>
                <DialogTitle>共通レイアウトを追加</DialogTitle>
                <DialogDescription>
                  共通レイアウトの下書きを登録します。
                </DialogDescription>
              </DialogHeader>
              <form className="space-y-3" onSubmit={saveName}>
                <Input
                  autoFocus
                  aria-label="新しい画面名"
                  placeholder="画面名"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  maxLength={200}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" &&
                      (event.nativeEvent.isComposing || event.keyCode === 229)
                    )
                      event.preventDefault();
                  }}
                />
                <FormApiError error={create.error} />
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={create.isPending}
                    onClick={() => setCreation(null)}
                  >
                    取消
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={create.isPending || !name.trim()}
                  >
                    画面を追加
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        }
      />
    );
  }
  return { renderScreen } as const;
}
