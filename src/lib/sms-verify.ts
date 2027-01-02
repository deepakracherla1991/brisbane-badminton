import "server-only";

/**
 * Mobile verification codes by SMS, through Twilio Verify.
 * Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_VERIFY_SERVICE_SID in Vercel.
 * Until they're set, numbers are saved without a code (as before).
 */
const accountSid = (process.env.TWILIO_ACCOUNT_SID ?? "").trim();
const authToken = (process.env.TWILIO_AUTH_TOKEN ?? "").trim();
const serviceSid = (process.env.TWILIO_VERIFY_SERVICE_SID ?? "").trim();
// TWILIO_VERIFY_BASE_URL is only for automated tests against a fake Twilio server.
const baseUrl = (process.env.TWILIO_VERIFY_BASE_URL ?? "https://verify.twilio.com").replace(/\/+$/, "");

export const isSmsVerifyConfigured = Boolean(accountSid && authToken && serviceSid);

/** "0412 345 678", "+61 412 345 678", "61412345678" → "+61412345678". Only Australian mobiles; null otherwise. */
export function toAustralianMobile(input: string): string | null {
  let d = input.replace(/[\s()-]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("0")) d = `61${d.slice(1)}`;
  return /^614\d{8}$/.test(d) ? `+${d}` : null;
}

/** "+61412345678" → "0412 345 678", how the number is shown and saved. */
export const displayMobile = (e164: string) => `0${e164.slice(3, 6)} ${e164.slice(6, 9)} ${e164.slice(9)}`;

async function twilio(path: string, body: Record<string, string>) {
  const res = await fetch(`${baseUrl}/v2/Services/${serviceSid}/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(body),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as { status?: string; code?: number; message?: string };
  return { ok: res.ok, status: res.status, json };
}

export type SmsResult = { ok: true } | { ok: false; error: string };

/** Texts a 6-digit code to the number. */
export async function sendSmsCode(e164: string): Promise<SmsResult> {
  try {
    const r = await twilio("Verifications", { To: e164, Channel: "sms", Locale: "en" });
    if (r.ok) return { ok: true };
    console.error(`[sms] Couldn't send a code: ${r.status} ${r.json.code ?? ""} ${r.json.message ?? ""}`);
    if (r.status === 429 || r.json.code === 60203) return { ok: false, error: "Too many codes sent to this number. Please wait 10 minutes and try again." };
    if (r.json.code === 60200 || r.json.code === 21211) return { ok: false, error: "That doesn't look like a valid mobile number." };
    return { ok: false, error: "We couldn't send the code. Please try again, or call us." };
  } catch (e) {
    console.error("[sms] Couldn't reach Twilio:", e);
    return { ok: false, error: "We couldn't send the code. Please try again, or call us." };
  }
}

/** True when the code is right for that number. */
export async function checkSmsCode(e164: string, code: string): Promise<SmsResult> {
  try {
    const r = await twilio("VerificationCheck", { To: e164, Code: code });
    if (r.ok && r.json.status === "approved") return { ok: true };
    if (r.status === 404 || r.json.code === 20404) return { ok: false, error: "That code has expired. Tap “Send a new code”." };
    if (r.status === 429 || r.json.code === 60202) return { ok: false, error: "Too many wrong codes. Tap “Send a new code” to try again." };
    if (!r.ok) console.error(`[sms] Couldn't check a code: ${r.status} ${r.json.code ?? ""} ${r.json.message ?? ""}`);
    return { ok: false, error: "That code isn't right. Please check the text message and try again." };
  } catch (e) {
    console.error("[sms] Couldn't reach Twilio:", e);
    return { ok: false, error: "We couldn't check the code. Please try again." };
  }
}

/** True when the parent still has to confirm their mobile by SMS (only once Twilio and migration 0027 are set up). */
export const needsPhoneVerification = (p: { phone: string | null; phone_verified_at?: string | null }) =>
  isSmsVerifyConfigured && p.phone_verified_at === null;
