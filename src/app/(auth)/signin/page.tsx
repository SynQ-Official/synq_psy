import type { Metadata } from "next";
import AuthScreen from "@/features/auth/components/AuthScreen";
import type { TKey } from "@/i18n/messages";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("auth.meta.signin.title"), description: t("auth.meta.signin.description") };
}

/** Fixed notices only: the query string never reaches the page as free text. */
const NOTICES = new Map<string, TKey>([["session-expired", "auth.notice.sessionExpired"]]);

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  const key = notice ? NOTICES.get(notice) : undefined;
  const t = await getT();
  return <AuthScreen notice={key ? t(key) : undefined} />;
}
