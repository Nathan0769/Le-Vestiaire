"use client";

import { useSyncExternalStore } from "react";
import { isChristmasSeason } from "@/lib/christmas-season";

const subscribe = () => () => {};
const getSnapshot = () => isChristmasSeason(new Date());
// Faux au rendu serveur : le layout et le classement peuvent être générés à
// l'avance, une date lue à ce moment resterait figée jusqu'au déploiement suivant.
const getServerSnapshot = () => false;

/** Vrai en décembre (heure de Paris), lu dans le navigateur après l'hydratation. */
export function useChristmasSeason(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
