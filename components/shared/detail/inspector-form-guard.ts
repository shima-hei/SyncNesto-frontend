"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
} from "react";
import { toast } from "sonner";
import { draftTraversal } from "@/components/shared/navigation/draft-traversal";
import { sameTabLink } from "@/components/shared/navigation/same-tab-link";

type FormState = "clean" | "dirty" | "pending";
type RegisterForm = (state: Exclude<FormState, "clean">) => () => void;

export const InspectorFormRegistration = createContext<RegisterForm | null>(
  null,
);

export function useInspectorRegistration(
  onActiveChange?: (active: boolean) => void,
) {
  const forms = useRef(new Map<symbol, Exclude<FormState, "clean">>());
  const warnBeforeUnload = useCallback((event: BeforeUnloadEvent) => {
    event.preventDefault();
    event.returnValue = "";
  }, []);
  const register = useCallback<RegisterForm>(
    (state) => {
      const form = Symbol();
      if (!forms.current.size) {
        window.addEventListener("beforeunload", warnBeforeUnload);
        onActiveChange?.(true);
      }
      forms.current.set(form, state);
      return () => {
        forms.current.delete(form);
        if (!forms.current.size) {
          window.removeEventListener("beforeunload", warnBeforeUnload);
          onActiveChange?.(false);
        }
      };
    },
    [warnBeforeUnload, onActiveChange],
  );

  const allowLeave = useCallback(() => {
    if ([...forms.current.values()].includes("pending")) {
      toast.info("保存が完了してから移動してください。");
      return false;
    }
    return (
      forms.current.size === 0 ||
      window.confirm("未保存の入力を破棄して移動しますか？")
    );
  }, []);

  return { forms, register, allowLeave };
}

export function useInspectorFormGuard(
  onActiveChange?: (active: boolean) => void,
) {
  const { forms, register, allowLeave } =
    useInspectorRegistration(onActiveChange);
  useEffect(() => {
    const traverse = (event: NavigateEvent) => {
      if (
        forms.current.size &&
        draftTraversal(event, location) &&
        !allowLeave()
      )
        event.preventDefault();
    };
    const follow = (event: MouseEvent) => {
      if (!forms.current.size) return;
      const target = sameTabLink(event);
      if (
        !target ||
        target.local ||
        // 通常リンクはブラウザの離脱確認を使う。保存中はページ自体に留まる。
        (target.link.hasAttribute("data-document-navigation") &&
          ![...forms.current.values()].includes("pending")) ||
        target.destination.origin !== location.origin
      )
        return;
      if (!allowLeave()) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.navigation?.addEventListener("navigate", traverse);
    window.addEventListener("click", follow, true);
    return () => {
      window.navigation?.removeEventListener("navigate", traverse);
      window.removeEventListener("click", follow, true);
    };
  }, [allowLeave, forms]);

  return { register, allowLeave };
}

export function useInspectorFormState(dirty: boolean, pending: boolean) {
  const register = useContext(InspectorFormRegistration);
  const state: FormState = pending ? "pending" : dirty ? "dirty" : "clean";
  useEffect(() => {
    if (state !== "clean") return register?.(state);
  }, [register, state]);
}
