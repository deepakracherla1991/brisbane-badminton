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

const PAGES = {
  trial: { title: "Book a trial class", intro: "Try one of this term's classes before you enrol. Choose a class, then the date you'd like to come." },
  camp: { title: "School holiday camps", intro: "Choose the school holiday camp weeks you'd like. For term group training, use Book classes." },
  both: { title: "Trial classes & holiday camps", intro: "Book a one-off trial class or school holiday camp weeks. For term group training, use Book classes." },
} as const;

export default async function CampsPage({ searchParams }: { searchParams: Promise<{ program?: string }> }) {
  const { program } = await searchParams;
  const only = program === "trial" || program === "camp" ? program : null;
  const profile = await requireParent(only ? `/portal/camps?program=${only}` : "/portal/camps");
  const page = PAGES[only ?? "both"];
  const [family, prices, trial] = await Promise.all([getFamily(profile.id), getOneOffPrices(), createClient().then(getTrialOptions)]);
  const member = { name: profile.full_name, email: profile.email, phone: profile.phone ?? "", emergency: profile.emergency_contact ?? "", suburb: profile.suburb ?? "" };

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow mb-2">Book</p>
        <h1 className="text-4xl font-bold">{page.title}</h1>
        <p className="mt-2 text-zinc-400">{page.intro}</p>
      </div>
      <EnrolmentForm
        member={member}
        students={family.students}
        enrolledByTerm={family.enrolledByTerm}
        cardEnabled={isSquareConfigured && isAdminClientConfigured}
        key={only ?? "both"}
        allowedPrograms={only ? [only] : ["trial", "camp"]}
        prices={prices}
        trialClasses={trial.classes}
        trialTerm={trial.term}
      />
    </div>
  );
}
