import { NextResponse } from "next/server";
import { localizedPath } from "@/lib/site-url";

type Params = { params: Promise<{ locale: string; id: string }> };

// Garde la langue de l'adresse : /en/w/{id} mène à /en/wishlist/share/{id}.
// Lue dans les params : le middleware réécrit /w/{id} en /fr/w/{id} en interne.
export async function GET(request: Request, { params }: Params) {
  const { locale, id } = await params;
  const origin = new URL(request.url).origin;
  return NextResponse.redirect(new URL(localizedPath(locale, `/wishlist/share/${encodeURIComponent(id)}`), origin));
}
