"use client";

import { useEffect, useEffectEvent, useMemo } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import type { Design } from "../lib/design";
import { designTargetHref, type DesignTarget } from "../lib/design-navigation";

type Location = {
  kind: DesignTarget | "list" | "usage";
  id: string;
};

export function useDesignTargets(
  saved: Design,
  restore: (location: Location) => void,
) {
  const pathname = usePathname();
  const params = useSearchParams();
  const path = pathname + "?" + params.toString();
  const records = useMemo(
    () => ({
      item: new Set(
        saved.items.filter((item) => !item.is_spacer).map((item) => item.id),
      ),
      table: new Set(saved.pattern_tables?.map((table) => table.id)),
    }),
    [saved],
  );

  function href(kind: DesignTarget, id: string) {
    // A draft has no server-side target to open in another tab.
    if (records[kind].has(id)) return designTargetHref(path, kind, id);
  }

  function visit(kind: DesignTarget, id: string, parentId?: string) {
    const next = href(kind, id);
    if (!next || next === location.pathname + location.search) return;
    const previous: Location | undefined =
      kind === "table"
        ? { kind: "list", id }
        : parentId
          ? { kind: "usage", id: parentId }
          : undefined;
    history.replaceState(
      { testCaseList: history.state?.testCaseList, designView: previous },
      "",
      location.href,
    );
    history.pushState({ designView: { kind, id } }, "", next);
  }

  function dismissNotice() {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("patternComment")) return;
    url.searchParams.delete("patternComment");
    const { testCaseList, designView } = history.state ?? {};
    history.replaceState({ testCaseList, designView }, "", url);
  }

  function hidePanel() {
    const url = new URL(window.location.href);
    const tab = url.searchParams.get("tab");
    if (
      !url.searchParams.has("table") &&
      !url.searchParams.has("patternComment") &&
      tab !== "patterns"
    )
      return;
    url.searchParams.delete("patternComment");
    url.searchParams.delete("table");
    if (tab === "patterns") url.searchParams.delete("tab");
    history.replaceState(
      { testCaseList: history.state?.testCaseList },
      "",
      url,
    );
  }

  function closeTable() {
    const url = new URL(window.location.href);
    if (url.searchParams.has("patternComment")) {
      url.searchParams.delete("patternComment");
      url.searchParams.set("tab", "patterns");
      history.replaceState(
        { testCaseList: history.state?.testCaseList },
        "",
        url,
      );
      return;
    }
    if (!url.searchParams.has("table")) return;
    if (history.state?.designView?.kind === "table") {
      history.back();
      return;
    }
    url.searchParams.delete("table");
    history.replaceState(null, "", url);
  }

  const onPop = useEffectEvent((event: PopStateEvent) => {
    const target = event.state?.designView as Location | undefined;
    if (target && location.pathname === pathname) restore(target);
  });
  useEffect(() => {
    const handle = (event: PopStateEvent) => onPop(event);
    window.addEventListener("popstate", handle);
    return () => window.removeEventListener("popstate", handle);
  }, []);

  return { href, visit, closeTable, hidePanel, dismissNotice };
}
