"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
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
  if (!visible) return null;
  return (
    <Button
      asChild
      variant="outline"
      className="h-auto min-h-8 max-w-full py-1 whitespace-normal [overflow-wrap:anywhere]"
    >
      <Link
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
