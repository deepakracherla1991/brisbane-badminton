import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { requireAdmin } from "@/lib/portal/auth";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { describeSquareError, isSquareConfigured, square, squareLocationId, squareMode, supportEmail } from "@/lib/square";
import { site } from "@/content/site";

export const metadata: Metadata = { title: "Payments check" };

type Check = { status: "ok" | "warn" | "fail"; title: string; detail: string; fix?: string };

const WEBHOOK_PATH = "/api/square/webhook";
const VERCEL_VARS = "Vercel → your project → Settings → Environment Variables";

/** Whether the raw value has spaces or line breaks around it (the site ignores them, but it's worth knowing). */
const padded = (name: string) => {
  const v = process.env[name];
  return v !== undefined && v !== v.trim();
};

async function runChecks(runTest: boolean): Promise<Check[]> {
  const checks: Check[] = [];
  const env = (process.env.SQUARE_ENVIRONMENT ?? "").trim();

  // 1. Mode
  checks.push(
    squareMode === "production"
      ? { status: "ok", title: "Square mode: Production", detail: "Real cards are charged." }
      : {
          status: "fail",
          title: `Square mode: Sandbox${env && env.toLowerCase() !== "sandbox" ? ` (the value "${env}" isn't recognised)` : ""}`,
          detail: "Only Square test cards work, and parents' real cards are declined.",
          fix: `${VERCEL_VARS}: set SQUARE_ENVIRONMENT to production, then redeploy.`,
        },
  );

  // 2. Token and location are set
  if (!isSquareConfigured) {
    checks.push({
      status: "fail",
      title: "Square access token or location ID is missing",
      detail: `SQUARE_ACCESS_TOKEN is ${process.env.SQUARE_ACCESS_TOKEN?.trim() ? "set" : "missing"}; SQUARE_LOCATION_ID is ${squareLocationId ? "set" : "missing"}.`,
      fix: `Square Developer → your app → Production → Credentials (access token) and Locations (location ID). Add both in ${VERCEL_VARS}, then redeploy.`,
    });
    return checks;
  }
  for (const name of ["SQUARE_ACCESS_TOKEN", "SQUARE_LOCATION_ID", "SQUARE_ENVIRONMENT"]) {
    if (padded(name))
      checks.push({ status: "warn", title: `${name} has a space or line break around it`, detail: "The site now ignores it, but it's tidier to remove it.", fix: `${VERCEL_VARS}: edit ${name} and remove the extra space.` });
  }

  // 3. Token works in this mode, and the location belongs to it
  try {
    const res = await square().locations.list();
    const locations = res.locations ?? [];
    checks.push({ status: "ok", title: `Access token accepted by Square (${squareMode})`, detail: `${locations.length} location${locations.length === 1 ? "" : "s"} on this account.` });
    const loc = locations.find((l) => l.id === squareLocationId);
    const list = locations.map((l) => `${l.name ?? "Unnamed"} (${l.id}, ${l.country ?? "?"}, ${l.status ?? "?"})`).join("; ") || "none";
    if (!loc) {
      checks.push({
        status: "fail",
        title: "The location ID isn't one of this account's locations",
        detail: `SQUARE_LOCATION_ID is "${squareLocationId}". This account's locations: ${list}.`,
        fix: `${VERCEL_VARS}: set SQUARE_LOCATION_ID to your Crestmead location's ID from the list above, then redeploy.`,
      });
    } else {
      const problems = [
        loc.status !== "ACTIVE" && `status is ${loc.status}`,
        loc.currency !== "AUD" && `currency is ${loc.currency}, not AUD`,
        !loc.capabilities?.includes("CREDIT_CARD_PROCESSING") && "card processing isn't enabled",
      ].filter(Boolean);
      checks.push(
        problems.length
          ? {
              status: "fail",
              title: `Location "${loc.name}" can't take card payments yet`,
              detail: `Square says: ${problems.join(", ")}.`,
              fix: "Finish your business and bank verification in the Square Dashboard (squareup.com), or ask Square support to enable online card payments.",
            }
          : { status: "ok", title: `Location: ${loc.name}`, detail: `${loc.country}, ${loc.currency}, active, card payments enabled.` },
      );
    }
  } catch (e) {
    const msg = describeSquareError(e);
    const unauthorized = /401|UNAUTHORIZED|ACCESS_TOKEN/i.test(msg);
    checks.push({
      status: "fail",
      title: unauthorized ? `Square rejected the access token (${squareMode} mode)` : "Couldn't reach Square",
      detail: msg,
      fix: unauthorized
        ? `The token doesn't match ${squareMode} mode: a sandbox token with production mode (or the other way round), a token that was replaced, or one copied incompletely. In Square Developer, switch to ${squareMode === "production" ? "Production" : "Sandbox"} → Credentials → Show → copy the access token (don't click Replace). Paste it into SQUARE_ACCESS_TOKEN in ${VERCEL_VARS}, then redeploy.`
        : "Try again in a minute. If it keeps failing, check status.squareup.com.",
    });
    return checks;
  }

  // 4. Support email on the checkout page
  if ((process.env.EMAIL_REPLY_TO ?? "").trim() && !supportEmail())
    checks.push({ status: "warn", title: "EMAIL_REPLY_TO isn't a plain email address", detail: "It's left off Square's checkout page.", fix: `${VERCEL_VARS}: set EMAIL_REPLY_TO to ${site.contact.email}.` });

  // 5. Database key (needed to save the Square order and mark bookings paid)
  if (!isAdminClientConfigured) {
    checks.push({
      status: "fail",
      title: "SUPABASE_SECRET_KEY is missing",
      detail: "The site can't save the Square order on the booking, so every card payment is cancelled.",
      fix: `Supabase → Project Settings → API Keys → Secret keys → copy (starts with sb_secret_). Add it as SUPABASE_SECRET_KEY in ${VERCEL_VARS} (never with NEXT_PUBLIC_), then redeploy.`,
    });
  } else {
    const { error } = await createAdminClient().from("bookings").select("id", { head: true, count: "exact" }).limit(1);
    checks.push(
      error
        ? { status: "fail", title: "SUPABASE_SECRET_KEY is set but Supabase rejected it", detail: error.message, fix: `Copy the secret key again from Supabase → Project Settings → API Keys, update it in ${VERCEL_VARS}, then redeploy.` }
        : { status: "ok", title: "Database key works", detail: "Card bookings can be saved and marked paid." },
    );
  }

  // 6. Webhook (marks bookings paid even if the parent closes the tab)
  const expectedUrl = `${site.url}${WEBHOOK_PATH}`;
  const urlVar = (process.env.SQUARE_WEBHOOK_URL ?? "").trim();
  const keyVar = (process.env.SQUARE_WEBHOOK_SIGNATURE_KEY ?? "").trim();
  if (!urlVar || !keyVar) {
    checks.push({
      status: "warn",
      title: "Webhook isn't set up on the website",
      detail: `SQUARE_WEBHOOK_URL is ${urlVar ? "set" : "missing"}; SQUARE_WEBHOOK_SIGNATURE_KEY is ${keyVar ? "set" : "missing"}. Payments still work when the parent returns to the site.`,
      fix: `In ${VERCEL_VARS}: SQUARE_WEBHOOK_URL = ${expectedUrl}, and SQUARE_WEBHOOK_SIGNATURE_KEY = the key from Square Developer → Webhooks → your subscription. Then redeploy.`,
    });
  } else if (urlVar !== expectedUrl) {
    checks.push({ status: "fail", title: "SQUARE_WEBHOOK_URL doesn't match the live address", detail: `It's "${urlVar}".`, fix: `${VERCEL_VARS}: set it to exactly ${expectedUrl} (with www, no / at the end), then redeploy.` });
  }
  try {
    const subs: { url: string; enabled: boolean; events: string[]; keyMatches: boolean | null }[] = [];
    for await (const s of await square().webhooks.subscriptions.list({ includeDisabled: true })) {
      let keyMatches: boolean | null = null;
      if (s.id && keyVar) {
        const full = await square().webhooks.subscriptions.get({ subscriptionId: s.id }).catch(() => null);
        const key = full?.subscription?.signatureKey;
        if (key) keyMatches = key === keyVar;
      }
      subs.push({ url: s.notificationUrl ?? "", enabled: Boolean(s.enabled), events: s.eventTypes ?? [], keyMatches });
    }
    const sub = subs.find((s) => s.url.replace(/\/$/, "") === urlVar.replace(/\/$/, "")) ?? subs.find((s) => s.url.includes(WEBHOOK_PATH));
    if (!sub) {
      checks.push({
        status: "warn",
        title: `No ${squareMode} webhook subscription for the website`,
        detail: subs.length ? `Square has: ${subs.map((s) => s.url).join(", ")}` : "Square has none in this mode.",
        fix: `Square Developer → ${squareMode === "production" ? "Production" : "Sandbox"} → Webhooks → Add subscription: URL ${expectedUrl}, events payment.created and payment.updated.`,
      });
    } else {
      const missing = ["payment.created", "payment.updated"].filter((e) => !sub.events.includes(e));
      const issues = [
        sub.url !== urlVar && `Square's URL is "${sub.url}", but SQUARE_WEBHOOK_URL is "${urlVar}"; they must match exactly`,
        !sub.enabled && "the subscription is disabled",
        missing.length > 0 && `it isn't subscribed to ${missing.join(" and ")}`,
        sub.keyMatches === false && "SQUARE_WEBHOOK_SIGNATURE_KEY doesn't match this subscription's signature key",
      ].filter(Boolean);
      checks.push(
        issues.length
          ? { status: "fail", title: "Webhook needs fixing", detail: `${issues.join("; ")}.`, fix: "Fix it in Square Developer → Webhooks → your subscription, or in Vercel, then redeploy. Square answers 403 to its own webhook until the URL and key match." }
          : {
              status: "ok",
              title: "Webhook subscription matches",
              detail: `${sub.url}: enabled, payment.created + payment.updated${sub.keyMatches ? ", signature key matches" : " (Square didn't return the key, so it couldn't be compared)"}.`,
            },
      );
    }
  } catch (e) {
    checks.push({ status: "warn", title: "Couldn't read the webhook subscriptions from Square", detail: describeSquareError(e) });
  }

  // 7. Optional: create (and immediately delete) a $1 checkout link, exactly like a real booking does
  if (runTest) {
    try {
      const res = await square().checkout.paymentLinks.create({
        idempotencyKey: `check-${Date.now()}`,
        quickPay: { name: "Payments check (not for sale)", priceMoney: { amount: BigInt(100), currency: "AUD" }, locationId: squareLocationId },
        checkoutOptions: { redirectUrl: `${site.url}/portal`, askForShippingAddress: false, allowTipping: false, merchantSupportEmail: supportEmail() },
      });
      const id = res.paymentLink?.id;
      if (id) await square().checkout.paymentLinks.delete({ id }).catch(() => {});
      checks.push(
        res.paymentLink?.url
          ? { status: "ok", title: "Test checkout created and deleted", detail: "Square accepted a $1 checkout exactly like a parent's. Nothing was charged." }
          : { status: "fail", title: "Square didn't return a checkout link", detail: "No error, but no link either." },
      );
    } catch (e) {
      checks.push({ status: "fail", title: "Square refused to create a checkout", detail: describeSquareError(e), fix: "This is the same error parents get. Send this message to your developer, or to Square support if it mentions your account." });
    }
  }
  return checks;
}

const ICON = {
  ok: <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" aria-label="OK" />,
  warn: <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400" aria-label="Warning" />,
  fail: <XCircle className="h-5 w-5 shrink-0 text-red-400" aria-label="Problem" />,
};

export default async function PaymentsCheckPage({ searchParams }: { searchParams: Promise<{ test?: string }> }) {
  await requireAdmin();
  const runTest = (await searchParams).test === "1";
  const checks = await runChecks(runTest);
  const failing = checks.filter((c) => c.status === "fail").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold uppercase">Payments check</h1>
        <p className="mt-2 max-w-2xl text-sm text-zinc-400">
          Checks the Square and database settings card payments need, by asking Square and Supabase directly. Keys are never shown here.
        </p>
      </div>

      <p className={`rounded-xl border px-4 py-3 text-sm font-medium ${failing ? "border-red-500/40 bg-red-500/10 text-red-200" : "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"}`}>
        {failing ? `${failing} problem${failing === 1 ? "" : "s"} to fix. After changing anything in Vercel, redeploy, then reload this page.` : "Everything card payments need looks right."}
      </p>

      <ul className="space-y-3">
        {checks.map((c, i) => (
          <li key={i} className="card flex gap-3 p-4">
            {ICON[c.status]}
            <div className="min-w-0 space-y-1 text-sm">
              <p className="font-semibold text-white">{c.title}</p>
              <p className="break-words text-zinc-400">{c.detail}</p>
              {c.fix && <p className="text-zinc-200"><span className="font-semibold">Fix:</span> {c.fix}</p>}
            </div>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-3">
        <Link href="/portal/admin/payments?test=1" className="rounded-full bg-brand px-5 py-2.5 font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-brand-600">
          Also test creating a checkout
        </Link>
        <Link href="/portal/admin/payments" className="rounded-full border border-line px-5 py-2.5 font-display text-sm font-semibold uppercase tracking-wider text-white hover:border-white/40">
          Run again
        </Link>
      </div>
      <p className="text-xs text-zinc-500">The checkout test creates a $1 Square checkout link and deletes it straight away. Nothing is charged and no booking is made.</p>
    </div>
  );
}
