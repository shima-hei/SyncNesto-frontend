"use client";

import { CheckIcon } from "lucide-react";
import { UserDisplay } from "@/components/shared/display/user-avatar";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";

export function AssigneeChoices({
  users,
  value,
  clear,
  search,
  onSearch,
  status,
  onSelect,
  identifySameNames,
}: {
  users: readonly { id: number; name: string; avatar_url?: string | null }[];
  value?: number | null;
  clear: boolean;
  search: string;
  onSearch: (value: string) => void;
  status?: string;
  identifySameNames?: ReadonlySet<number>;
  onSelect: (value: number | null) => void;
}) {
  return (
    <Command shouldFilter={false}>
      <CommandInput
        aria-label="担当者を検索"
        placeholder="担当者を検索"
        value={search}
        onValueChange={onSearch}
      />
      <CommandList>
        <CommandEmpty>{status || "候補がありません。"}</CommandEmpty>
        <CommandGroup>
          {clear && (
            <CommandItem value="clear" onSelect={() => onSelect(null)}>
              <UserDisplay emptyLabel="未割り当て" />
              {value === null && <CheckIcon className="ml-auto" />}
            </CommandItem>
          )}
          {users.map((user) => (
            <CommandItem
              key={user.id}
              value={String(user.id)}
              onSelect={() => onSelect(user.id)}
            >
              <UserDisplay name={user.name} src={user.avatar_url} truncate />
              {identifySameNames?.has(user.id) && (
                <span className="text-xs text-muted-foreground">
                  #{user.id}
                </span>
              )}
              {value === user.id && <CheckIcon className="ml-auto" />}
            </CommandItem>
          ))}
        </CommandGroup>
        {status && clear && (
          <p className="px-3 py-1 text-xs text-muted-foreground" role="status">
            {status}
          </p>
        )}
      </CommandList>
    </Command>
  );
}
