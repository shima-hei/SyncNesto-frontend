"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  canCreateDocument,
  canUpdateDocument,
} from "@/features/auth/utils/authorization";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import { specificationHref, specificationKeys } from "../../lib/specification";
import { designKey, readDesignCollections } from "../../lib/workspace";
import { DiagramTree, type GroupChange } from "./diagram-groups";
import { DesignTreeStatus } from "./design-tree-feedback";

export function ScreenNavigation({
  projectId,
  activeId,
  onNavigate,
  onClose,
}: {
  projectId: number;
  activeId: number;
  onNavigate: (event: { preventDefault: () => void }) => void;
  onClose?: () => void;
}) {
  const router = useRouter();
  const cache = useQueryClient();
  const { currentProjectRole } = useCurrentProjectRole(projectId);
  const [change, setChange] = useState<GroupChange | null>(null);
  const base = specificationHref(projectId);
  const catalog = useQuery({
    queryKey: [...designKey(projectId), "collections"],
    queryFn: () => readDesignCollections(projectId),
  });
  const groups = catalog.data?.filter((item) => item.kind === "group") ?? [];
  const navigate = (href: string) => {
    let cancelled = false;
    onNavigate({
      preventDefault: () => {
        cancelled = true;
      },
    });
    if (!cancelled) router.push(href, { scroll: false });
  };
  return (
    <aside className="max-h-[62dvh] min-w-0 overflow-auto rounded-md border bg-muted/25 p-2">
      <DiagramTree
        detailHref={(id) => specificationHref(projectId, id)}
        projectId={projectId}
        groups={groups}
        groupStatus={
          catalog.isPending || catalog.isError ? (
            <DesignTreeStatus query={catalog} />
          ) : null
        }
        group=""
        overview={false}
        canCreate={canCreateDocument(currentProjectRole)}
        canEdit={canUpdateDocument(currentProjectRole)}
        selected={new Set([activeId])}
        change={change}
        onChange={setChange}
        onGroup={(id) =>
          navigate(`${base}?kind=screen${id ? `&group=${id}` : ""}`)
        }
        onView={(value) =>
          navigate(
            `${base}?kind=screen&view=${value === "unclassified" ? "list&unclassified=1" : value}`,
          )
        }
        onSelect={(node) => navigate(specificationHref(projectId, node.id))}
        onOpen={(node) => navigate(specificationHref(projectId, node.id))}
        onSave={async () => {
          await Promise.all([
            cache.invalidateQueries({ queryKey: designKey(projectId) }),
            cache.invalidateQueries({
              queryKey: specificationKeys.all(projectId),
            }),
          ]);
        }}
        onClose={onClose}
      />
    </aside>
  );
}
