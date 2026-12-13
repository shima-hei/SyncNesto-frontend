"use client";

import { useListNavigation } from "./use-list-navigation";
import {
  managementHref,
  managementReturn,
} from "@/lib/navigation/management-return";

export function useManagementNavigation(list: string) {
  const navigation = useListNavigation(list);
  const returnTo = managementReturn(navigation.returnTo, list);
  return {
    returnTo,
    to: (href: string) => managementHref(href, list, returnTo),
  };
}
