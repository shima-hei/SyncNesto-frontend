"use client";

import { useRef, useState, type ComponentType, type Ref } from "react";
import { CopyIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toSpreadsheetTsv } from "@/lib/tables/tabular-text";

export function TableCopyButton({
  count,
  getRows,
  label = "表示中の行をコピー",
  compactLabel,
  trigger: Trigger,
}: {
  count: number;
  getRows: () => readonly (readonly (string | number | null | undefined)[])[];
  label?: string;
  compactLabel?: string;
  trigger?: ComponentType<{
    count: number;
    onCopy: () => void;
    ref?: Ref<HTMLButtonElement>;
  }>;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const textArea = useRef<HTMLTextAreaElement>(null);
  const [manualCopy, setManualCopy] = useState("");

  async function copy() {
    const text = toSpreadsheetTsv(getRows());
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${count}行をコピーしました。`);
    } catch {
      setManualCopy(text);
    }
  }

  return (
    <>
      {Trigger ? (
        <Trigger count={count} onCopy={() => void copy()} ref={trigger} />
      ) : (
        <Button
          ref={trigger}
          type="button"
          variant="outline"
          size="sm"
          // 文字を拡大した狭い画面では、ラベルを折り返して画面内に収める。
          className="h-auto min-h-8 max-w-full shrink whitespace-normal"
          aria-label={compactLabel ? label : undefined}
          disabled={count === 0}
          onClick={() => void copy()}
        >
          <CopyIcon data-icon="inline-start" />
          {compactLabel ? (
            <>
              <span className="@lg:hidden">{compactLabel}</span>
              <span className="hidden @lg:inline">{label}</span>
            </>
          ) : (
            label
          )}
        </Button>
      )}
      <Dialog
        open={Boolean(manualCopy)}
        onOpenChange={(open) => !open && setManualCopy("")}
      >
        <DialogContent
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            textArea.current?.focus();
            textArea.current?.select();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus({ preventScroll: true });
          }}
        >
          <DialogHeader>
            <DialogTitle>表を手動でコピー</DialogTitle>
            <DialogDescription>
              選択したテキストをコピーして表計算ソフトに貼り付けられます。
            </DialogDescription>
          </DialogHeader>
          <Textarea
            ref={textArea}
            aria-label="表のコピー用テキスト"
            value={manualCopy}
            readOnly
            className="max-h-[45dvh] font-mono"
            rows={8}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
