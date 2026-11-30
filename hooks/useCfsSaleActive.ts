"use client";

import { useSyncExternalStore } from "react";
import { CFS_SALE, isCfsSaleActive } from "@/lib/cfs-sale";

// Au-delà, setTimeout se déclenche tout de suite.
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

/** Masque la mention à l'heure de fin, même sur une page restée ouverte. */
function subscribe(onChange: () => void) {
  const remaining = CFS_SALE.endsAt.getTime() - Date.now();
  if (remaining <= 0 || remaining > MAX_TIMEOUT_MS) return () => {};
  const timer = setTimeout(onChange, remaining);
  return () => clearTimeout(timer);
}

const getSnapshot = () => isCfsSaleActive(new Date());
const getServerSnapshot = () => false;

export function useCfsSaleActive(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
