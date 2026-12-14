import { NextResponse } from "next/server";
import { z } from "zod";
import { withRecapAdmin } from "@/lib/recap/admin-guard";
import { setYearRecapDisabled } from "@/lib/recap/run";

const bodySchema = z.strictObject({ disabled: z.boolean() });

/** Interrupteur : agit tout de suite, même pendant le calcul, sans déploiement. */
export async function POST(request: Request) {
  return withRecapAdmin("POST /api/admin/recap/disable", async () => {
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Données invalides" }, { status: 400 });
    await setYearRecapDisabled(parsed.data.disabled);
    return NextResponse.json({ disabled: parsed.data.disabled });
  });
}
