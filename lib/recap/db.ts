import type prisma from "@/lib/prisma";

/** Client Prisma ou transaction : la répétition fait le même calcul dans une transaction en lecture seule. */
export type RecapDb = Omit<
  typeof prisma,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends" | "$use"
>;
