import { redirect } from "@/i18n/routing";

interface PageProps {
  params: Promise<{ locale: string; username: string }>;
}

export default async function UserProfileIndex({ params }: PageProps) {
  const { locale, username } = await params;
  redirect({ locale, href: `/u/${username.toLowerCase()}/collection` });
}
