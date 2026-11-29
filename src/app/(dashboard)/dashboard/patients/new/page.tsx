import Link from "next/link";
import { ShieldX } from "lucide-react";
import { CreatePatientForm } from "@/features/patients/components/CreatePatientForm";
import { canCreatePatients } from "@/features/patients/lib/create-patient";
import { getT } from "@/i18n/server";
import { psychologistApi } from "@/lib/api/psychologist";

export default async function NewPatientPage() {
  const { role } = await psychologistApi.getMe();
  if (canCreatePatients(role)) return <CreatePatientForm />;

  const t = await getT();
  return (
    <section role="alert" className="mx-auto mt-10 max-w-md rounded-2xl border border-slate-200/80 bg-white p-6 text-center shadow-sm">
      <ShieldX size={24} className="mx-auto text-red-500" aria-hidden />
      <h1 className="mt-3 text-base font-semibold text-slate-900">{t("patientCreate.forbidden.title")}</h1>
      <p className="mt-1 text-sm text-slate-600">{t("patientCreate.forbidden.body")}</p>
      <Link href="/dashboard/requests" className="mt-4 inline-block text-sm font-medium text-teal-700 hover:underline">{t("patientCreate.forbidden.backToRequests")}</Link>
    </section>
  );
}
