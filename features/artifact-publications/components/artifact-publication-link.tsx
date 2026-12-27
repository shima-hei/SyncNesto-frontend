"use client";

import Link from "next/link";
import { Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useArtifactActionVisibility } from "@/features/projects/hooks/use-artifact-action-visibility";

export function ArtifactPublicationLink({
  projectId,
  projectRoleKey,
  kind,
  id,
  version,
  dirty = false,
  label = "共有",
}: {
  projectId: number;
  projectRoleKey?: string | null;
  kind: "specification" | "test_design";
  id: number;
  version: number;
  dirty?: boolean;
  label?: string;
}) {
  const visible = useArtifactActionVisibility(projectId, projectRoleKey);
  if (!visible) return null;
  if (dirty)
    return (
      <Button
        type="button"
        variant="outline"
        disabled
        title="編集内容を保存してから共有します"
      >
        <Share2 data-icon="inline-start" />
        {label}
      </Button>
    );
  const query = new URLSearchParams({
    sourceKind: kind,
    sourceId: String(id),
    sourceVersion: String(version),
  });
  return (
    <Button asChild variant="outline">
      <Link
        href={`/projects/joined/${projectId}/artifact-publications?${query}`}
      >
        <Share2 data-icon="inline-start" />
        {label}
      </Link>
    </Button>
  );
}
