import type { Metadata } from "next";
import { requireParent } from "@/lib/portal/auth";
import { getFamily } from "@/lib/enrolment/family";
import { EnrolmentForm } from "@/components/enrol/EnrolmentForm";
import { isSquareConfigured } from "@/lib/square";
import { isAdminClientConfigured } from "@/lib/supabase/admin";
import { getOneOffPrices } from "@/lib/enrolment/prices";
import { getTrialOptions } from "@/lib/enrolment/trial";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Trials & camps" };

export default async function CampsPage() {
  const profile = await requireParent("/portal/camps");
  const [family, prices, trial] = await Promise.all([getFamily(profile.id), getOneOffPrices(), createClient().then(getTrialOptions)]);
  const member = { name: profile.full_name, email: profile.email, phone: profile.phone ?? "", emergency: profile.emergency_contact ?? "", suburb: profile.suburb ?? "" };

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow mb-2">Book</p>
        <h1 className="text-4xl font-bold">Trial lessons & holiday camps</h1>
        <p className="mt-2 text-zinc-400">Book a one-off trial lesson or school holiday camp weeks. For term group training, use Book classes.</p>
      </div>
      <EnrolmentForm
        member={member}
        students={family.students}
        enrolledByTerm={family.enrolledByTerm}
        cardEnabled={isSquareConfigured && isAdminClientConfigured}
        allowedPrograms={["trial", "camp"]}
        prices={prices}
        trialClasses={trial.classes}
        trialTerm={trial.term}
      />
    </div>
  );
}
