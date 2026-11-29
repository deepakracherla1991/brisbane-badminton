import "server-only";
import { createClient } from "@/lib/supabase/server";
import { enrolmentTerm } from "@/content/enrolment";
import type { Student } from "@/lib/portal/types";

/** A parent's saved children, and which of them already have an active enrolment this term. */
export async function getFamily(userId: string) {
  const supabase = await createClient();
  const [{ data: students }, { data: active }] = await Promise.all([
    supabase.from("students").select("*").eq("owner_id", userId).order("created_at").returns<Student[]>(),
    supabase
      .from("enrolment_applications")
      .select("student_id")
      .eq("user_id", userId)
      .eq("term", enrolmentTerm.name)
      .not("status", "in", "(declined,cancelled)")
      .returns<{ student_id: string | null }[]>(),
  ]);
  const enrolledThisTerm = [...new Set((active ?? []).map((a) => a.student_id).filter((id): id is string => !!id))];
  return { students: students ?? [], enrolledThisTerm };
}
