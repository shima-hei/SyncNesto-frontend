"use client";

import { useState } from "react";

export function useListSearchInput(query: string) {
  const [draft, setDraft] = useState({ query, value: query });
  if (draft.query !== query) setDraft({ query, value: query });

  return [
    draft.query === query ? draft.value : query,
    (value: string) => setDraft({ query, value }),
  ] as const;
}
