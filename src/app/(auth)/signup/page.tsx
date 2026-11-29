import type { Metadata } from "next";
import { SignupScreen } from "@/features/auth/components/SignupScreen";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("auth.meta.signup.title"), description: t("auth.meta.signup.description") };
}

export default function SignupPage() {
  return <SignupScreen />;
}
