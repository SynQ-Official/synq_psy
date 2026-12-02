import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { listInvitationsServer } from "@/features/patients/actions/patients";
import { canCreatePatients } from "@/features/patients/lib/create-patient";
import { isInvitationFilter } from "@/features/patients/lib/invitations";
import { InvitationsPanel } from "@/features/patients/components/InvitationsPanel";
import { psychologistApi } from "@/lib/api/psychologist";
import { getT } from "@/i18n/server";

type Params = Record<string, string | string[] | undefined>;

/** Invitations the clinician sent that the patient has not accepted yet: resend or revoke them from here. */
export default async function PatientInvitationsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const requested = typeof params.status === "string" ? params.status : undefined;
  const status = isInvitationFilter(requested) ? requested : "pending";

  const [me, result, t] = await Promise.all([psychologistApi.getMe(), listInvitationsServer(status), getT()]);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/patients" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900">
          <ArrowLeft size={13} aria-hidden /> {t("patients.invitations.back")}
        </Link>
        <p className="mt-3 text-xs font-medium text-teal-700">{t("patients.invitations.eyebrow")}</p>
        <h1 className="mt-1 text-[1.625rem] font-semibold leading-tight tracking-tight text-slate-900">{t("patients.invitations.title")}</h1>
        <p className="mt-1 text-sm text-slate-500">{t("patients.invitations.subtitle")}</p>
      </div>

      <InvitationsPanel status={status} result={result} canManage={canCreatePatients(me.role)} />
    </div>
  );
}
