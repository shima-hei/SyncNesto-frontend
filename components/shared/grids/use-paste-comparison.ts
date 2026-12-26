"use client";

import { useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useProjectViewKey } from "@/hooks/use-project-view-preference";
import type { GridConflict } from "@/lib/tables/grid-conflict";

// 保存に伴う並べ替えや検索結果の変化では、既に受け取った比較を消さない。
// 表示条件や閲覧主体が変わった場合は破棄する。端末には保存しない。
export function usePasteComparison(
  projectId: number,
  canUpdate: boolean,
  view?: string | number,
) {
  const { key } = useProjectViewKey(projectId, "paste-comparison");
  const path = usePathname();
  const search = useSearchParams();
  const scope =
    key && canUpdate
      ? JSON.stringify([key, path, search.toString(), view])
      : null;
  const [entry, setEntry] = useState<{
    scope: string;
    value: GridConflict;
  }>();

  if (entry && entry.scope !== scope) setEntry(undefined);

  function setComparison(value?: GridConflict) {
    setEntry(scope && value ? { scope, value } : undefined);
  }

  return {
    comparison: entry?.scope === scope ? entry.value : undefined,
    setComparison,
  };
}
