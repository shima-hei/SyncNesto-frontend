"use client";

import { ListIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  useProjectViewPreference,
  type ViewScope,
} from "@/hooks/use-project-view-preference";

export function useGridDensity(projectId: ViewScope, view: string) {
  return useProjectViewPreference<boolean>(
    projectId,
    `${view}:standard-density`,
    false,
    true,
  );
}

export function GridDensityButton({
  standard,
  onChange,
}: {
  standard: boolean;
  onChange: (standard: boolean) => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-pressed={standard}
      aria-label="標準の行間隔"
      onClick={() => onChange(!standard)}
    >
      <ListIcon aria-hidden />
      {standard ? "標準" : "コンパクト"}
    </Button>
  );
}
