import { redirect } from "@/i18n/routing";
import { getLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import prisma from "@/lib/prisma";

interface Props {
  params: Promise<{ id: string; locale: string }>;
}

export default async function LegacyFriendCollectionRedirect({ params }: Props) {
  const { id } = await params;
  const target = await prisma.user.findUnique({
    where: { id },
    select: { username: true },
  });
  if (!target) notFound();
  redirect({ href: `/u/${target.username}/collection`, locale: await getLocale() });
}
