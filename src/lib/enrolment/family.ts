import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Student } from "@/lib/portal/types";

/**
 * A parent's saved children, and which of them already have an active enrolment in each term
 * (keyed by term name), used to continue the family discount.
 */
export async function getFamily(userId: string) {
  const supabase = await createClient();
  const [{ data: students }, { data: active }] = await Promise.all([
    supabase.from("students").select("*").eq("owner_id", userId).order("created_at").returns<Student[]>(),
    supabase
      .from("enrolment_applications")
      .select("student_id, term, program")
      .eq("user_id", userId)
      .not("status", "in", "(declined,cancelled)")
      .returns<{ student_id: string | null; term: string; program: string }[]>(),
  ]);
  const enrolledByTerm: Record<string, string[]> = {};
  for (const a of active ?? []) {
    // Holiday camps don't count towards the term family discount.
    if (!a.student_id || a.program === "camp") continue;
    const list = (enrolledByTerm[a.term] ??= []);
    if (!list.includes(a.student_id)) list.push(a.student_id);
  }
  return { students: students ?? [], enrolledByTerm };
}
