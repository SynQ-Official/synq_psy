import Link from "next/link";
import { ShieldX } from "lucide-react";
import { CreatePatientForm } from "@/features/patients/components/CreatePatientForm";
import { canCreatePatients } from "@/features/patients/lib/create-patient";
import { psychologistApi } from "@/lib/api/psychologist";

export default async function NewPatientPage() {
  const { role } = await psychologistApi.getMe();
  if (canCreatePatients(role)) return <CreatePatientForm />;

  return (
    <section role="alert" className="mx-auto mt-10 max-w-md rounded-2xl border border-slate-200/80 bg-white p-6 text-center shadow-sm">
      <ShieldX size={24} className="mx-auto text-red-500" aria-hidden />
      <h1 className="mt-3 text-base font-semibold text-slate-900">You can&apos;t add patients</h1>
      <p className="mt-1 text-sm text-slate-600">Your clinical role does not allow creating patients. Ask a clinician or a clinical administrator.</p>
      <Link href="/dashboard/requests" className="mt-4 inline-block text-sm font-medium text-teal-700 hover:underline">Back to requests</Link>
    </section>
  );
}
