import { redirect } from "next/navigation";
import { localizedPath } from "@/lib/site-url";

interface PageProps {
  params: Promise<{ locale: string; username: string }>;
}

export default async function UserProfileIndex({ params }: PageProps) {
  const { locale, username } = await params;
  redirect(localizedPath(locale, `/u/${username.toLowerCase()}/collection`));
}
