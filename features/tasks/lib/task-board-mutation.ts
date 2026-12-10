import type { MutationState } from "@/components/shared/forms/mutation-feedback";
import type { TaskRead } from "@/lib/api/generated/model";
import type { TaskBoardPlacement } from "../hooks/use-update-task-status";

export type BoardMove = {
  order: number;
  task: TaskRead;
  destination: string;
  placement?: TaskBoardPlacement;
  state: MutationState;
  message?: string;
  overdue?: boolean;
  forbidden?: boolean;
  saved?: TaskRead;
};

type PendingBoardMove = Pick<
  BoardMove,
  "order" | "destination" | "placement"
> & {
  task: Pick<TaskRead, "id" | "version" | "status" | "sort_order">;
};

export function readPendingBoardMoves(key: string): PendingBoardMove[] {
  try {
    const pending: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    if (!Array.isArray(pending)) return [];
    return pending.filter(
      (move) =>
        move &&
        Number.isInteger(move.task?.id) &&
        Number.isInteger(move.task?.version) &&
        Number.isInteger(move.order) &&
        typeof move.destination === "string",
    );
  } catch {
    return [];
  }
}

export function storePendingBoardMoves(key: string, moves: BoardMove[]) {
  try {
    const pending: PendingBoardMove[] = moves
      .filter(({ state }) => state === "pending" || state === "unknown")
      .map(({ task, order, destination, placement }) => ({
        task: {
          id: task.id,
          version: task.version,
          status: task.status,
          sort_order: task.sort_order,
        },
        order,
        destination,
        placement,
      }));
    if (pending.length > 0)
      sessionStorage.setItem(key, JSON.stringify(pending));
    else sessionStorage.removeItem(key);
  } catch {
    // The active board still retains the operation when storage is unavailable.
  }
}

export function projectBoardMoves(
  tasks: TaskRead[],
  moves: BoardMove[],
  visibleStatuses: ReadonlySet<string>,
) {
  const displayed = [...tasks];
  const counts = new Map<string, number>();
  const adjust = (status: string | undefined, difference: number) => {
    if (status) counts.set(status, (counts.get(status) ?? 0) + difference);
  };
  for (const move of moves) {
    if (!["pending", "unknown", "success"].includes(move.state)) continue;
    const previousIndex = displayed.findIndex(({ id }) => id === move.task.id);
    const previous = displayed[previousIndex];
    if (move.saved && previous && previous.version >= move.saved.version)
      continue;
    if (previous) displayed.splice(previousIndex, 1);
    const inScope = visibleStatuses.has(move.destination);
    if (previous?.status !== move.destination) {
      adjust(previous?.status, -1);
      if (inScope) adjust(move.destination, 1);
    }
    if (!inScope) continue;
    const task = move.saved ?? { ...move.task, status: move.destination };
    const placement = move.placement;
    const anchor = placement?.anchorTaskId
      ? displayed.findIndex(({ id }) => id === placement.anchorTaskId)
      : -1;
    const last = displayed.findLastIndex(
      ({ status }) => status === move.destination,
    );
    const first = displayed.findIndex(
      ({ status }) => status === move.destination,
    );
    const position =
      anchor >= 0
        ? anchor + Number(Boolean(placement?.afterAnchor))
        : placement && last >= 0
          ? last + 1
          : first >= 0
            ? first
            : displayed.length;
    displayed.splice(position, 0, task);
  }
  return { displayed, counts };
}
