"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { RequirementSectionRead } from "@/lib/api/generated/model";

import { RequirementSectionForm } from "../../forms/requirement-section-form";
import type { RequirementSectionFormValues } from "../../../types/requirement-section-form";

type RequirementSectionEditDialogProps = {
  projectId: number;
  open: boolean;
  section: RequirementSectionRead;
  isPending: boolean;
  error?: Error | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (
    sectionId: number,
    version: number,
    values: RequirementSectionFormValues,
  ) => Promise<unknown>;
};

export function RequirementSectionEditDialog({
  projectId,
  open,
  section,
  isPending,
  error,
  onOpenChange,
  onSubmit,
}: RequirementSectionEditDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] w-[min(94vw,960px)] overflow-y-auto p-6 sm:max-w-none">
        <DialogHeader>
          <DialogTitle>セクション編集</DialogTitle>
          <DialogDescription>
            選択中のセクション情報と本文を編集します。
          </DialogDescription>
        </DialogHeader>
        <RequirementSectionForm
          projectId={projectId}
          initialValues={toSectionFormValues(section)}
          submitLabel="セクション更新"
          resetOnSuccess={false}
          isPending={isPending}
          error={error}
          onSubmit={(values) => onSubmit(section.id, section.version, values)}
          onSuccess={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function toSectionFormValues(
  section: RequirementSectionRead,
): RequirementSectionFormValues {
  return {
    title: section.title,
    sectionType: section.section_type,
    content: section.content ?? "",
    sortOrder: String(section.sort_order ?? 10),
    status: section.status ?? "draft",
  };
}
