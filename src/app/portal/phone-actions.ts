"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/portal/auth";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { checkSmsCode, displayMobile, isSmsVerifyConfigured, sendSmsCode, toAustralianMobile } from "@/lib/sms-verify";

export type PhoneResult = { ok: true; phone: string } | { ok: false; error: string };

// Basic protection against text-message abuse: 5 codes per account per hour (per server instance).
const sends = new Map<string, number[]>();
function tooMany(key: string) {
  const now = Date.now();
  const recent = (sends.get(key) ?? []).filter((t) => now - t < 60 * 60 * 1000);
  if (recent.length >= 5) return true;
  recent.push(now);
  sends.set(key, recent);
  if (sends.size > 5000) sends.clear();
  return false;
}

/** Texts a code to the parent's mobile. */
export async function sendPhoneCode(input: string): Promise<PhoneResult> {
  const profile = await requireUser("/portal");
  if (!isSmsVerifyConfigured || !isAdminClientConfigured) return { ok: false, error: "Mobile verification isn't available right now. Please contact us." };
  const phone = toAustralianMobile(String(input ?? "").slice(0, 30));
  if (!phone) return { ok: false, error: "Enter an Australian mobile number, e.g. 0412 345 678." };
  if (tooMany(profile.id)) return { ok: false, error: "Too many codes requested. Please wait an hour, or call us." };
  const sent = await sendSmsCode(phone);
  return sent.ok ? { ok: true, phone: displayMobile(phone) } : sent;
}

/** Checks the code, then saves the number as verified. */
export async function verifyPhoneCode(input: string, code: string): Promise<PhoneResult> {
  const profile = await requireUser("/portal");
  if (!isSmsVerifyConfigured || !isAdminClientConfigured) return { ok: false, error: "Mobile verification isn't available right now. Please contact us." };
  const phone = toAustralianMobile(String(input ?? "").slice(0, 30));
  const digits = String(code ?? "").replace(/\D/g, "");
  if (!phone) return { ok: false, error: "Enter an Australian mobile number, e.g. 0412 345 678." };
  if (!/^\d{4,10}$/.test(digits)) return { ok: false, error: "Enter the code from the text message." };
  const checked = await checkSmsCode(phone, digits);
  if (!checked.ok) return checked;

  const { error } = await createAdminClient()
    .from("profiles")
    .update({ phone: displayMobile(phone), phone_verified_at: new Date().toISOString() })
    .eq("id", profile.id);
  if (error) {
    console.error("[sms] Couldn't save the verified number:", error.message);
    return { ok: false, error: "Your code was right, but we couldn't save your number. Please try again." };
  }
  revalidatePath("/portal", "layout");
  return { ok: true, phone: displayMobile(phone) };
}
