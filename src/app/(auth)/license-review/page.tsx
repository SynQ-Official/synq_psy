import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { dropLicenseReviewCookie, getLicenseReviewToken } from "@/lib/api/api-client";
import { ApiError } from "@/lib/api/errors";
import { psychologistApi, type LicenseStatus } from "@/lib/api/psychologist";
import { LicenseReviewForm } from "@/features/auth/components/LicenseReviewForm";

export const metadata: Metadata = {
  title: "Licence review | SynQ",
  description: "Correct and resubmit a rejected clinician licence.",
};

function ReviewMessage({ title, body }: { title: string; body: string }) {
  return (
    <div className="w-full max-w-[440px] space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
      <h1 className="text-xl font-semibold tracking-tight text-slate-900">{title}</h1>
      <p className="text-sm text-slate-600">{body}</p>
      <Link href="/signin" className="inline-flex text-sm font-medium text-teal-700 underline-offset-4 hover:underline">
        Back to sign in
      </Link>
    </div>
  );
}

/**
 * Reached only after a LICENSE_REJECTED sign-in, which leaves a 15-minute review token in an httpOnly cookie.
 * Lives outside /dashboard, so the route proxy (matcher /dashboard/*) does not guard it.
 */
export default async function LicenseReviewPage() {
  const token = await getLicenseReviewToken();
  if (!token) redirect("/signin");

  let status: LicenseStatus;
  try {
    status = await psychologistApi.licenseStatus(token);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      await dropLicenseReviewCookie();
      redirect("/signin?notice=session-expired");
    }
    if (error instanceof ApiError && error.code === "LICENSE_NOT_RESUBMITTABLE") {
      return <ReviewMessage title="This licence can't be resubmitted" body="The review for this licence is closed. Contact your clinic administrator for next steps." />;
    }
    return (
      <ReviewMessage
        title="We couldn't load your licence review"
        body={error instanceof ApiError ? error.message : "Something went wrong. Please try again in a moment."}
      />
    );
  }

  return <LicenseReviewForm status={status} />;
}
