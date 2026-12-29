import { redirect } from "@/i18n/routing";

export const dynamic = "force-static";

export default async function FriendsRedirectPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect({ href: "/network", locale });
}
