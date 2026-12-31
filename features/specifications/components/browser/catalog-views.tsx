import { type useCatalogGrid } from "./catalog-grid";

import {
  type useDesignLocation,
  type DesignBrowserProps,
} from "./design-location";
import { type useDesignCatalog } from "./design-catalog";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OrderedGridColumnSettings } from "@/components/shared/grids/ordered-grid-column-settings";
import { DatabaseDictionary } from "../workspace/design-results";
import { GridToolbar } from "@/components/shared/grids/grid-toolbar";
import { GridDensityButton } from "@/components/shared/grids/grid-density";

export function renderDesignDictionaryView(
  location: ReturnType<typeof useDesignLocation>,
  grid: ReturnType<typeof useCatalogGrid>,
  catalog: ReturnType<typeof useDesignCatalog>,
  props: DesignBrowserProps,
) {
  const {
    dictionaryQuery,
    setBrowser,
    dictionaryAll,
    dictionarySearch,
    dictionaryHref,
    view,
    pageSize,
  } = location;
  const {
    dictionaryLayout,
    measureDictionary,
    standardDensity,
    setDensity,
    dictionaryNode,
  } = grid;
  const { matches, graph } = catalog;
  const { projectId } = props;
  function renderDictionary() {
    return (
      <>
        <GridToolbar label="データ辞書の操作">
          <Input
            className="h-8 min-w-32 max-w-xs"
            aria-label="表示中のカラムを検索"
            placeholder="カラム名・型・説明"
            value={dictionaryQuery}
            onChange={(event) =>
              setBrowser({ columnQuery: event.target.value }, true)
            }
          />
          <OrderedGridColumnSettings {...dictionaryLayout} />
          <GridDensityButton standard={standardDensity} onChange={setDensity} />
        </GridToolbar>
        <div ref={measureDictionary}>
          {dictionaryAll ? (
            <div className="divide-y">
              {matches.map((node) => (
                <DatabaseDictionary
                  standardDensity={standardDensity}
                  layout={dictionaryLayout}
                  query={dictionarySearch}
                  key={node.id}
                  projectId={projectId}
                  node={node}
                  href={(column) => dictionaryHref(node, column)}
                />
              ))}
              {!matches.length && (
                <p className="p-3 text-sm text-muted-foreground">
                  対象となるテーブルがありません。
                </p>
              )}
            </div>
          ) : dictionaryNode ? (
            <DatabaseDictionary
              standardDensity={standardDensity}
              layout={dictionaryLayout}
              query={dictionarySearch}
              projectId={projectId}
              node={dictionaryNode}
              tableTotal={graph.data?.total ?? 0}
              href={(column) => dictionaryHref(dictionaryNode, column)}
            />
          ) : (
            <p className="p-3 text-sm text-muted-foreground">
              対象となるテーブルがありません。
            </p>
          )}
        </div>
      </>
    );
  }
  function dictionaryScope() {
    return (
      <>
        {" "}
        {view === "dictionary" && (
          <div
            className="flex flex-wrap items-center gap-2 border-b p-2"
            aria-label="データ辞書の表示範囲"
          >
            <Button
              size="sm"
              variant={dictionaryAll ? "ghost" : "secondary"}
              aria-pressed={!dictionaryAll}
              onClick={() => {
                if (dictionaryAll)
                  setBrowser({ dictionary: "", page: "" }, true);
              }}
            >
              選択テーブル
            </Button>
            <Button
              size="sm"
              variant={dictionaryAll ? "secondary" : "ghost"}
              aria-pressed={dictionaryAll}
              onClick={() => {
                if (!dictionaryAll)
                  setBrowser({ dictionary: "all", page: "" }, true);
              }}
            >
              テーブル横断
            </Button>
            {dictionaryAll && graph.data && (
              <span className="text-xs text-muted-foreground" role="status">
                対象テーブル {graph.data.total}件 · {pageSize}
                テーブルずつ表示
              </span>
            )}
          </div>
        )}
      </>
    );
  }
  return { dictionaryScope, renderDictionary } as const;
}
