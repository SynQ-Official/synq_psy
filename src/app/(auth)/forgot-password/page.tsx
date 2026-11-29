import type { Metadata } from "next";
import ForgotPasswordScreen from "@/features/auth/components/ForgotPasswordScreen";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("auth.meta.forgot.title"),
    description: t("auth.meta.forgot.description"),
    robots: { index: false, follow: false },
  };
}

export default function ForgotPasswordPage() {
  return <ForgotPasswordScreen />;
}
