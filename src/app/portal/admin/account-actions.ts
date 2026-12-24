"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import type { FormState } from "@/lib/portal/types";

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

/** Plain-words error, including when migration 0024 hasn't been run yet. */
function explain(message: string) {
  return /admin_(update|merge|delete)_account/.test(message) && /function|schema cache/.test(message)
    ? "Run supabase/migrations/0024_admin_manage_accounts.sql in Supabase first, then try again."
    : message;
}

function refresh() {
  revalidatePath("/portal", "layout");
}

export async function updateAccount(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_update_account", { p_id: str(fd, "id"), p_full_name: str(fd, "full_name"), p_phone: str(fd, "phone") });
  if (error) return { error: explain(error.message) };
  refresh();
  return { success: "Account saved." };
}

export async function mergeAccounts(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const from = str(fd, "from");
  const into = str(fd, "into");
  if (!into) return { error: "Choose the account to keep." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_merge_accounts", { p_from: from, p_into: into });
  if (error) return { error: explain(error.message) };
  refresh();
  const moved = data as { players: number; bookings: number } | null;
  return {
    success: `Merged. ${moved?.players ?? 0} player${moved?.players === 1 ? "" : "s"} and ${moved?.bookings ?? 0} booking${moved?.bookings === 1 ? "" : "s"} moved; the old account and its login were deleted.`,
  };
}

export async function deleteAccount(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_delete_account", { p_id: str(fd, "id") });
  if (error) return { error: explain(error.message) };
  refresh();
  return { success: "Account deleted." };
}
