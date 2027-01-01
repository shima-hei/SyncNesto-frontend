"use client";

import { useState } from "react";
import { CheckIcon, ChevronsUpDownIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type NameOption = { id: number; name: string; note?: string };

/** 番号ではなく名前で選ぶ、絞り込み用の選択欄。同名は補足と番号で見分ける。 */
export function NameSelect({
  id,
  label,
  value,
  options,
  isLoading,
  allLabel = "すべて",
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: readonly NameOption[];
  isLoading?: boolean;
  allLabel?: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => String(option.id) === value);
  const choose = (next: string) => {
    onChange(next);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          aria-expanded={open}
          className={cn(
            "w-full min-w-0 justify-between font-normal",
            !value && "text-muted-foreground",
          )}
        >
          <span className="truncate">
            {selected?.name ?? (value ? `番号 ${value}` : allLabel)}
          </span>
          <ChevronsUpDownIcon data-icon="inline-end" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-64 p-0"
      >
        <Command>
          <CommandInput
            aria-label={`${label}を検索`}
            placeholder={`${label}を検索`}
          />
          <CommandList>
            <CommandEmpty>
              {isLoading
                ? "候補を読み込み中です。"
                : "一致する候補がありません。"}
            </CommandEmpty>
            <CommandGroup>
              <CommandItem value={allLabel} onSelect={() => choose("")}>
                <CheckIcon className={cn(value && "opacity-0")} />
                {allLabel}
              </CommandItem>
              {options.map((option) => (
                <CommandItem
                  key={option.id}
                  value={`${option.name} ${option.id}`}
                  onSelect={() => choose(String(option.id))}
                >
                  <CheckIcon
                    className={cn(String(option.id) !== value && "opacity-0")}
                  />
                  <span className="min-w-0 flex-1 truncate">{option.name}</span>
                  {option.note && (
                    <span className="text-xs text-muted-foreground">
                      {option.note}
                    </span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
