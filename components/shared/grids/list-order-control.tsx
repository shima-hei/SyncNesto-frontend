"use client";

import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ListOrder } from "@/lib/tables/list-order";

export function ListOrderControl({
  fields,
  order,
  onChange,
  pageOnly,
  allowDefault = false,
}: {
  fields: readonly { key: string; label: string }[];
  order?: ListOrder;
  onChange: (value: string) => void;
  pageOnly?: boolean;
  allowDefault?: boolean;
}) {
  const desc = order?.direction === "desc";
  const Arrow = desc ? ArrowDownIcon : ArrowUpIcon;
  const label = pageOnly ? "このページ内" : "並び順";
  return (
    <div
      className="flex min-w-0 flex-wrap items-center gap-1.5"
      role="group"
      aria-label={label}
    >
      <span className="text-xs text-muted-foreground">{label}</span>
      <Select
        value={order?.key ?? "default"}
        onValueChange={(key) =>
          onChange(
            key === "default" ? "" : key + "_" + (order?.direction ?? "asc"),
          )
        }
      >
        <SelectTrigger size="sm" aria-label="並べ替える項目">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {allowDefault && (
              <SelectItem value="default">標準の順序</SelectItem>
            )}
            {fields.map(({ key, label }) => (
              <SelectItem key={key} value={key}>
                {label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      <Button
        variant="outline"
        size="sm"
        type="button"
        disabled={!order}
        aria-label={
          order
            ? desc
              ? "降順。昇順に変更"
              : "昇順。降順に変更"
            : "項目を選択して並び順を変更"
        }
        onClick={() => order && onChange(order.key + (desc ? "_asc" : "_desc"))}
      >
        <Arrow data-icon="inline-start" />
        {desc ? "降順" : "昇順"}
      </Button>
    </div>
  );
}
