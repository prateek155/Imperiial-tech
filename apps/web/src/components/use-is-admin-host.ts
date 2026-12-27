"use client";

import { useSyncExternalStore } from "react";
import { isAdminPortalHost } from "@/lib/admin-host";

const emptySubscribe = () => () => {};

export function useIsAdminPortalHost(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => isAdminPortalHost(window.location.hostname),
    () => isAdminPortalHost(""),
  );
}
