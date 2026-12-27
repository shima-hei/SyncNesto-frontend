import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import {
  canLeaveDesign,
  canLeaveInspector,
  type DepartureCheck,
} from "../../lib/design-departure";

export function useDesignDeparture(isScreen: boolean) {
  const inlineGuard = useRef<DepartureCheck>(null);
  const listGuard = useRef<DepartureCheck>(null);
  const screenCreateGuard = useRef<DepartureCheck>(null);
  const batchGuard = useRef<DepartureCheck>(null);
  const [review, reportReview] = useState(false);
  const [connection, reportConnection] = useState(false);
  const [saving, reportSaving] = useState(false);
  const registerInline = useCallback(
    (guard: DepartureCheck) => {
      inlineGuard.current = guard;
      if (isScreen) listGuard.current = guard;
    },
    [isScreen],
  );
  const allowWorkspace = useCallback(
    (create: DepartureCheck) =>
      canLeaveDesign(
        () => canLeaveDesign(inlineGuard.current),
        () => canLeaveDesign(batchGuard.current),
        create,
      ),
    [],
  );
  return {
    registerInline,
    listGuard,
    screenCreateGuard,
    batchGuard,
    reportReview,
    reportConnection,
    saving,
    reportSaving,
    allowWorkspace,
    allowInline: () => canLeaveDesign(inlineGuard.current),
    allowBatch: () => canLeaveDesign(batchGuard.current),
    allowScreenCreate: () => canLeaveDesign(screenCreateGuard.current),
    allowInspector: () =>
      canLeaveInspector(saving, review, connection, (message) =>
        window.confirm(message),
      ),
  };
}
export function useWorkspaceDeparture(
  isScreen: boolean,
  workspaceGuardRef: MutableRefObject<DepartureCheck>,
  check: ReturnType<typeof useDesignDeparture>["allowWorkspace"],
  allowCreate: () => boolean,
) {
  const allow = useCallback(() => check(allowCreate), [check, allowCreate]);
  useEffect(() => {
    if (isScreen) return;
    workspaceGuardRef.current = allow;
    return () => {
      if (workspaceGuardRef.current === allow) workspaceGuardRef.current = null;
    };
  }, [allow, isScreen, workspaceGuardRef]);
  return allow;
}
