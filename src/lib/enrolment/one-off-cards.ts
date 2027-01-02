import { createClient } from "@supabase/supabase-js";
import type { Program } from "@/content/site";
import { brisbaneToday, formatDate, terms } from "@/content/enrolment";
import { isSupabaseConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/config";
import { getOneOffPrices } from "./prices";
import { getTrialOptions } from "./trial";

const money = (cents: number) => `$${(cents / 100).toLocaleString("en-AU", { minimumFractionDigits: cents % 100 ? 2 : 0 })}`;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** Camp weeks that haven't finished yet, read from labels like "Week 1: Monday 29 March – Friday 2 April 2027". */
function upcomingCamps(today: string) {
  return terms
    .flatMap((t) => t.camps)
    .filter((c) => {
      const m = c.label.match(/(\d{1,2}) ([A-Za-z]+) (\d{4})\s*$/);
      const month = m ? MONTHS.indexOf(m[2]) + 1 : 0;
      if (!m || !month) return true;
      return `${m[3]}-${String(month).padStart(2, "0")}-${m[1].padStart(2, "0")}` >= today;
    });
}

/**
 * "Trial class" and "School holiday camps" cards for the academy programs list.
 * The trial card follows the open term (Admin → Terms & classes); the camp card follows the camp weeks.
 * Read with a cookie-less client so the academy page stays static.
 */
export async function getOneOffProgramCards(): Promise<Program[]> {
  const today = brisbaneToday();
  const prices = await getOneOffPrices();
  let trialTerm: { name: string; start: string; end: string } | null = null;
  let trialClassCount = 0;
  if (isSupabaseConfigured) {
    try {
      const db = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const options = await getTrialOptions(db);
      trialTerm = options.term;
      trialClassCount = options.classes.filter((c) => !c.full).length;
    } catch {
      /* show the card without dates */
    }
  }
  const trialOpen = !!trialTerm && trialTerm.end >= today && trialClassCount > 0;
  const from = trialTerm ? (trialTerm.start > today ? trialTerm.start : today) : null;

  const camps = upcomingCamps(today);
  return [
    {
      slug: "trial-class",
      name: "Trial class",
      audience: `One class${prices.trialCents != null ? ` · ${money(prices.trialCents)}` : ""} · All ages`,
      summary: trialOpen
        ? `Try one of our ${trialTerm!.name} classes before you enrol. Pick a class and a date between ${formatDate(from!, true)} and ${formatDate(trialTerm!.end, true)}.`
        : "Try a class before you enrol. Trial dates open with the next term's timetable.",
      points: [],
      image: "/images/academy/weekly-group-training.jpg",
      href: "/portal/camps?program=trial",
    },
    {
      slug: "holiday-camps",
      name: "School holiday camps",
      audience: `School holidays${prices.campWeekCents != null ? ` · ${money(prices.campWeekCents)} per week` : ""}`,
      summary: camps.length
        ? `Full-week badminton camps in the school holidays. Next: ${camps.slice(0, 2).map((c) => c.label.replace(/^Week \d+:\s*/, "")).join("; ")}.`
        : "Full-week badminton camps in the school holidays. Dates for the next holidays are coming soon.",
      points: [],
      image: "/images/academy/kids-group-training.jpg",
      href: "/portal/camps?program=camp",
    },
  ];
}
