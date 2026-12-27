"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useReturnLink } from "@/hooks/use-list-return-links";
import { ArchiveIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useArtifactActionVisibility } from "@/features/projects/hooks/use-artifact-action-visibility";
import { artifactReleasesHref, type ArtifactKind } from "../lib/navigation";

export function ArtifactReleaseLink({
  projectId,
  projectRoleKey,
  kind,
  sourceId,
  version,
  label = "バージョン履歴・添付資料",
}: {
  projectId: number;
  projectRoleKey?: string | null;
  kind: ArtifactKind;
  sourceId: number;
  version: number;
  label?: string;
}) {
  const visible = useArtifactActionVisibility(projectId, projectRoleKey);
  const pathname = usePathname();
  const query = useSearchParams();
  const returnLink = useReturnLink(
    `release-link:${projectId}:${kind}:${sourceId}:${pathname}`,
    Boolean(visible),
  );
  if (!visible) return null;
  return (
    <Button
      asChild
      variant="outline"
      className="h-auto min-h-8 max-w-full py-1 whitespace-normal [overflow-wrap:anywhere]"
    >
      <Link
        {...returnLink}
        href={artifactReleasesHref(
          projectId,
          kind,
          sourceId,
          version,
          `${pathname}${query.size ? `?${query}` : ""}`,
        )}
      >
        <ArchiveIcon data-icon="inline-start" />
        {label}
      </Link>
    </Button>
  );
}
