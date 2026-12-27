"use client";

import { useRef, useState } from "react";
import { useListReturnLinks } from "@/hooks/use-list-return-links";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { SearchFilterBar } from "@/components/shared/filters/search-filter-bar";
import {
  MutationFeedback,
  mutationFailure,
  type MutationState,
} from "@/components/shared/forms/mutation-feedback";
import { LinkCandidateResults } from "../shared/link-candidate-results";
import { Button } from "@/components/ui/button";
import { getApiErrorMessage } from "@/lib/messages/api-error-message";
import {
  createDesignRequirementLinkProjectsProjectIdTestDesignsDesignIdRequirementLinksPost as createLink,
  deleteDesignRequirementLinkProjectsProjectIdTestDesignsDesignIdRequirementLinksLinkIdDelete as deleteLink,
  listDesignRequirementLinksProjectsProjectIdTestDesignsDesignIdRequirementLinksGet as listLinks,
} from "@/lib/api/generated/test-collaboration/test-collaboration";
import { listRequirementsProjectsProjectIdRequirementsGet as searchRequirements } from "@/lib/api/generated/requirements/requirements";

export function requirementLinksScope(projectId: number, designId: number) {
  return `design-requirements:${projectId}:${designId}`;
}

export function RequirementLinksPanel({
  projectId,
  designId,
  itemId,
  itemCode,
  disabled,
  disabledMessage,
}: {
  projectId: number;
  designId: number;
  itemId: string;
  itemCode: string;
  disabled: boolean;
  disabledMessage?: string;
}) {
  const client = useQueryClient();
  const key = ["design-requirement-links", projectId, designId];
  const [queryText, setQueryText] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const input = useRef<HTMLInputElement>(null);
  const [change, setChange] = useState<{
    itemId: string;
    requirementId: number;
    label: string;
    state: MutationState;
    checking?: boolean;
    message?: string;
  } | null>(null);
  const links = useQuery({
    queryKey: key,
    queryFn: () => listLinks(projectId, designId),
    retry: false,
  });
  const canSearch = !disabled && links.isSuccess;
  const candidates = useQuery({
    queryKey: ["requirement-link-candidates", projectId, search, page],
    queryFn: () =>
      searchRequirements(projectId, { q: search, page, page_size: 50 }),
    enabled: canSearch && Boolean(search),
    retry: false,
  });
  const related = (links.data ?? []).filter((link) => link.item_id === itemId);
  const root = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  function focusHeading() {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "nearest" });
  }
  const returnLink = useListReturnLinks(
    root,
    requirementLinksScope(projectId, designId),
    !links.isPending && !links.isFetching,
  );
  const existing = new Set(related.map((link) => link.requirement_id));
  const busy = change?.state === "pending";
  const locked = disabled || busy || links.isFetching;

  async function mutate(
    requirementId: number,
    requirement: { document_id: number; requirement_code: string },
    action: () => Promise<unknown>,
    success: string,
  ) {
    if (locked || !links.isSuccess) return;
    // The action disappears when the refreshed list replaces its row.
    focusHeading();
    const target = {
      itemId,
      requirementId,
      label: `定義書 #${requirement.document_id} の ${requirement.requirement_code}`,
    };
    setChange({ ...target, state: "pending" });
    let failure: typeof change = null;
    try {
      await action();
      toast.success(success);
    } catch (error) {
      const state = mutationFailure(error);
      failure = {
        ...target,
        state,
        message:
          state === "error"
            ? (getApiErrorMessage(error) ?? undefined)
            : undefined,
      };
    }
    // A lost response can mean the server has already changed the link.
    // Read back the pair without attributing the current state to this request.
    setChange({ ...target, state: "pending", checking: true });
    await Promise.all([
      client.invalidateQueries({ queryKey: key, refetchType: "all" }),
      client.invalidateQueries({
        queryKey: ["requirement-test-coverage", projectId],
      }),
    ]);
    setChange(failure);
  }

  return (
    <section ref={root} className="flex min-w-0 flex-col gap-2">
      <h3
        ref={heading}
        tabIndex={-1}
        className="scroll-my-2 rounded-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring"
      >
        {itemCode} の関連要件
      </h3>
      {disabledMessage && (
        <p className="text-xs text-muted-foreground">{disabledMessage}</p>
      )}
      {busy ? (
        <MutationFeedback
          state="pending"
          label={change.checking ? "紐付けを確認中…" : "紐付けを更新中…"}
        />
      ) : change?.itemId === itemId ? (
        <div className="space-y-1 text-sm wrap-anywhere" role="alert">
          <MutationFeedback
            announce={false}
            state={change.state}
            label={
              change.state === "conflict" ? "紐付けが競合しました" : undefined
            }
          />
          {change.message ? (
            <p>{change.message}</p>
          ) : links.isSuccess && !links.isFetching ? (
            <p>
              {change.label} は現在
              {existing.has(change.requirementId)
                ? "紐付け済みです。"
                : "紐付けられていません。"}
            </p>
          ) : null}
        </div>
      ) : null}
      {links.isError ? (
        <DataLoadError
          resourceName="関連要件"
          error={links.error}
          isRetrying={links.isFetching}
          onRetry={() => {
            focusHeading();
            void links.refetch();
          }}
        />
      ) : links.isPending ? (
        <p role="status">関連要件を読み込み中…</p>
      ) : related.length ? (
        <ul className="mt-2 space-y-2">
          {related.map((link) => (
            <li
              key={link.id}
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <Link
                {...returnLink(`${itemId}:${link.id}`)}
                className="rounded-sm underline [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-ring"
                href={`/projects/joined/${projectId}/requirements/${link.document_id}/items/${link.requirement_id}`}
              >
                定義書 #{link.document_id} · {link.requirement_code}{" "}
                {link.requirement_title}
              </Link>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={locked}
                aria-label={`定義書 #${link.document_id} の ${link.requirement_code} の紐付けを解除`}
                onClick={() =>
                  void mutate(
                    link.requirement_id,
                    link,
                    () => deleteLink(projectId, designId, link.id),
                    "紐付けを解除しました",
                  )
                }
              >
                解除
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">
          関連要件はありません。
        </p>
      )}
      {canSearch && (
        <div className="mt-3 space-y-2">
          <SearchFilterBar
            variant="compact"
            searchInputRef={input}
            searchLabel="紐付ける要件を検索"
            searchPlaceholder="要件コード・名称・内容"
            searchValue={queryText}
            onSearchValueChange={setQueryText}
            onSearch={() => {
              setSearch(queryText.trim());
              setPage(1);
            }}
            applied={{
              query: search,
              clearQuery: () => {
                setQueryText("");
                setSearch("");
                setPage(1);
              },
            }}
          />
          {search && (
            <LinkCandidateResults
              key={`${search}:${page}`}
              name="要件"
              result={candidates}
              existing={existing}
              disabled={locked}
              onRetry={() => {
                input.current?.focus();
                void candidates.refetch();
              }}
              onPageChange={(next) => {
                setPage(next);
                input.current?.focus();
              }}
              renderCandidate={(row) => (
                <>
                  <p className="text-xs text-muted-foreground">
                    定義書 #{row.document_id} · {row.requirement_code}
                  </p>
                  {row.title}
                </>
              )}
              actionLabel="紐付ける"
              describeAction={(row) =>
                `定義書 #${row.document_id} の ${row.requirement_code} を紐付ける`
              }
              onLink={(row) =>
                void mutate(
                  row.id,
                  row,
                  () =>
                    createLink(projectId, designId, {
                      requirement_id: row.id,
                      item_id: itemId,
                    }),
                  "要件を紐付けました",
                )
              }
            />
          )}
        </div>
      )}
    </section>
  );
}
