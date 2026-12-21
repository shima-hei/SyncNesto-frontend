"use client";

import { useRef } from "react";
import type { LocalDraftReason } from "@/lib/draft/form-draft-sync";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type DraftRestoreDialogProps = {
  open: boolean;
  updatedAt?: string;
  localOnly?: LocalDraftReason;
  onRestore: () => void;
  onDiscard: () => void;
};

export function DraftRestoreDialog({
  open,
  updatedAt,
  localOnly,
  onRestore,
  onDiscard,
}: DraftRestoreDialogProps) {
  const restore = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open={open}>
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          if (restore.current) {
            event.preventDefault();
            restore.current.focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>保存済みの下書き</DialogTitle>
        </DialogHeader>
        <DialogDescription>
          {localOnly === "unverified" &&
            "サーバーの下書きを確認できません。復元・破棄するのはこの端末の下書きだけです。"}
          {localOnly === "different" &&
            "サーバーに内容の異なる下書きがあります。復元・破棄するのはこの端末の下書きだけです。"}
          {updatedAt
            ? `${new Date(updatedAt).toLocaleString()} に保存された下書きがあります。`
            : "保存された下書きがあります。"}
        </DialogDescription>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onDiscard}>
            破棄
          </Button>
          <Button ref={restore} type="button" onClick={onRestore}>
            復元
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
