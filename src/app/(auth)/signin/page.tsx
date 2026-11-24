import AuthScreen from "@/features/auth/components/AuthScreen";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign In | SynQ",
  description: "Secure sign in experience for SynQ users.",
};

/** Fixed notices only: the query string never reaches the page as free text. */
const NOTICES = new Map<string, string>([["session-expired", "Your licence review session expired. Sign in again to continue."]]);

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  return <AuthScreen notice={notice ? NOTICES.get(notice) : undefined} />;
}
