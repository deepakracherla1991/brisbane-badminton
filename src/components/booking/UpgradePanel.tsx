"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpCircle, Check, CheckCircle2, FileText, Loader2, Lock, Upload, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { upgradeBooking, type UpgradeResult } from "@/app/portal/bookings/actions";
import { dayName, formatPrice, formatTime } from "@/lib/portal/format";
import { bankDetails, importantNotes, paymentMethods, uploadLimits } from "@/content/enrolment";

export type UpgradeOption = {
  planId: string;
  name: string;
  description: string | null;
  rule: string;
  /** Classes a week to choose in total (null = flexible up to max). */
  required: number | null;
  max: number;
  totalCents: number;
  dueCents: number;
};

export type UpgradeClass = { id: string; name: string; level: string | null; day: number; start: string; end: string; placesLeft: number };

type Method = "card" | "bank" | "playon" | "playon-bank";
type UploadItem = { key: string; name: string; path?: string; status: "uploading" | "done" | "error"; error?: string };
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function UpgradePanel({
  bookingId,
  currentPlan,
  currentClassCount,
  options,
  classes,
  cardAllowed,
  cardNote,
  reference,
}: {
  bookingId: string;
  currentPlan: string;
  currentClassCount: number;
  options: UpgradeOption[];
  classes: UpgradeClass[];
  cardAllowed: boolean;
  cardNote: string | null;
  reference: string;
}) {
  const router = useRouter();
  const [planId, setPlanId] = useState("");
  const [added, setAdded] = useState<string[]>([]);
  const [method, setMethod] = useState<Method | "">("");
  const [voucher, setVoucher] = useState("");
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [folder] = useState(() => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : ""));
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Extract<UpgradeResult, { ok: true }> | null>(null);

  const option = options.find((o) => o.planId === planId);
  const need = option ? (option.required != null ? Math.max(option.required - currentClassCount, 0) : null) : 0;
  const maxAdd = option ? (option.required != null ? need! : Math.max(option.max - currentClassCount, 0)) : 0;
  const classesOk = option ? (need != null ? added.length === need : added.length <= maxAdd) : false;
  const okUploads = uploads.filter((u) => u.status === "done" && u.path).map((u) => u.path!);
  const needsVoucher = method === "playon" || method === "playon-bank";
  const methods = paymentMethods.filter((m) => m.id !== "card" || cardAllowed);
  const due = option?.dueCents ?? 0;

  if (!options.length) {
    return <p className="text-sm text-zinc-400">You&apos;re already on the biggest plan for this term.</p>;
  }

  if (done) {
    return (
      <p className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-100">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {done.message}
      </p>
    );
  }

  function pick(id: string) {
    setPlanId(id === planId ? "" : id);
    setAdded([]);
    setError(null);
  }

  function toggle(id: string) {
    setError(null);
    if (added.includes(id)) return setAdded(added.filter((x) => x !== id));
    if (maxAdd === 1) return setAdded([id]);
    if (added.length >= maxAdd) return setError(`The ${option?.name} lets you add ${maxAdd} class${maxAdd === 1 ? "" : "es"}. Untick one to swap.`);
    setAdded([...added, id]);
  }

  async function onFiles(list: FileList | null) {
    if (!list || !folder) return;
    const room = uploadLimits.maxFiles - uploads.filter((u) => u.status !== "error").length;
    const supabase = createClient();
    for (const file of [...list].slice(0, Math.max(0, room))) {
      const key = crypto.randomUUID();
      const okType = uploadLimits.accept.includes(file.type) || /\.(heic|heif)$/i.test(file.name);
      if (!okType || file.size > uploadLimits.maxBytes) {
        setUploads((u) => [...u, { key, name: file.name, status: "error", error: !okType ? "Use a photo or PDF." : "Max 10 MB." }]);
        continue;
      }
      setUploads((u) => [...u, { key, name: file.name, status: "uploading" }]);
      const path = `bookings/${folder}/${Date.now()}-${file.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-").slice(-60)}`;
      const { error: upErr } = await supabase.storage.from("enrolment-uploads").upload(path, file, { contentType: file.type || undefined, upsert: false });
      setUploads((u) => u.map((x) => (x.key === key ? { ...x, status: upErr ? "error" : "done", path, error: upErr ? "Upload failed. Try again." : undefined } : x)));
    }
  }

  async function submit() {
    setError(null);
    if (!option) return setError("Choose a plan.");
    if (!classesOk) return setError(need ? `Choose ${need} more class${need === 1 ? "" : "es"}.` : "Check your classes.");
    const m: Method | "" = due === 0 ? "bank" : method;
    if (!m) return setError("Choose how you'll pay the difference.");
    if (due > 0 && m !== "card" && !okUploads.length) return setError("Upload your payment receipt for the difference.");
    if (due > 0 && needsVoucher && !voucher.trim()) return setError("Enter your PlayOn voucher number.");
    if (uploads.some((u) => u.status === "uploading")) return setError("Please wait for your files to finish uploading.");
    if (!agree) return setError("Please read and accept the important notes.");
    setBusy(true);
    const res = await upgradeBooking({ bookingId, planId, addClassIds: added, paymentMethod: m, voucher, files: due > 0 ? okUploads : [], agree }).catch(
      () => ({ ok: false, error: "Something went wrong. Please try again." }) as UpgradeResult,
    );
    if (res.ok && res.checkoutUrl) {
      window.location.href = res.checkoutUrl;
      return;
    }
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setDone(res);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <ul className="grid gap-3 sm:grid-cols-2">
        {options.map((o) => {
          const active = o.planId === planId;
          return (
            <li key={o.planId}>
              <button
                type="button"
                onClick={() => pick(o.planId)}
                aria-pressed={active}
                className={`h-full w-full rounded-xl border p-4 text-left transition-colors ${active ? "border-brand bg-brand/10" : "border-line bg-ink hover:border-white/40"}`}
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="font-bold text-white">{o.name}</span>
                  <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-sm font-semibold text-emerald-300">+{formatPrice(o.dueCents)}</span>
                </span>
                <span className="mt-1 block text-sm text-zinc-400">{o.rule}</span>
                {o.description && <span className="mt-1 block text-xs text-zinc-500">{o.description}</span>}
                <span className="mt-2 block text-xs text-zinc-400">
                  New total {formatPrice(o.totalCents)} instead of your {currentPlan}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {option && (
        <div className="space-y-5 rounded-xl border border-line p-4 sm:p-5">
          <div>
            <p className="font-medium text-white">
              {maxAdd === 0 ? "Your classes stay the same." : need != null ? `Add ${need} class${need === 1 ? "" : "es"} a week` : `Add up to ${maxAdd} more class${maxAdd === 1 ? "" : "es"} a week (optional)`}
            </p>
            {maxAdd > 0 && (
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {[...classes]
                  .sort((a, b) => DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day) || a.start.localeCompare(b.start))
                  .map((c) => {
                    const on = added.includes(c.id);
                    const full = c.placesLeft <= 0;
                    return (
                      <li key={c.id}>
                        <button
                          type="button"
                          disabled={full}
                          onClick={() => toggle(c.id)}
                          aria-pressed={on}
                          className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${on ? "border-brand bg-brand/10" : "border-line hover:border-white/40"}`}
                        >
                          <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${on ? "border-brand bg-brand" : "border-zinc-500"}`}>
                            {on && <Check className="h-3 w-3 text-white" />}
                          </span>
                          <span>
                            <span className="block font-medium text-white">
                              {dayName(c.day)} {formatTime(c.start)} – {formatTime(c.end)}
                            </span>
                            <span className="text-zinc-400">
                              {c.name} · {full ? "Full" : `${c.placesLeft} place${c.placesLeft === 1 ? "" : "s"} left`}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                {!classes.length && <li className="text-sm text-zinc-400">No other suitable classes have places this term.</li>}
              </ul>
            )}
          </div>

          {due > 0 ? (
            <div className="space-y-4">
              <label className="block">
                <span className="text-sm font-medium text-zinc-200">Pay the difference of {formatPrice(due)} by</span>
                <select value={method} onChange={(e) => setMethod(e.target.value as Method)} className="mt-1.5 w-full rounded-lg border border-line bg-ink px-3.5 py-2.5 text-white focus:border-brand-300 focus:outline-none">
                  <option value="" disabled>
                    Choose…
                  </option>
                  {methods.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
                {cardNote && <span className="mt-1 block text-xs text-zinc-500">{cardNote}</span>}
              </label>

              {(method === "bank" || method === "playon-bank") && (
                <dl className="divide-y divide-line rounded-xl border border-line bg-ink text-sm">
                  {[
                    ["Account name", bankDetails.accountName],
                    ["BSB", bankDetails.bsb],
                    ["Account number", bankDetails.accountNumber],
                    ["Amount", formatPrice(due)],
                    ["Reference", reference],
                  ].map(([k, val]) => (
                    <div key={k} className="flex justify-between gap-3 px-4 py-2.5">
                      <dt className="text-zinc-400">{k}</dt>
                      <dd className="text-right font-medium text-white">{val}</dd>
                    </div>
                  ))}
                </dl>
              )}

              {needsVoucher && (
                <label className="block">
                  <span className="text-sm font-medium text-zinc-200">PlayOn voucher number</span>
                  <input value={voucher} onChange={(e) => setVoucher(e.target.value)} maxLength={60} className="mt-1.5 w-full rounded-lg border border-line bg-ink px-3.5 py-2.5 text-white focus:border-brand-300 focus:outline-none" />
                </label>
              )}

              {method && method !== "card" && (
                <div>
                  <p className="text-sm font-medium text-zinc-200">Upload payment receipt / PlayOn voucher</p>
                  <label className="mt-2 flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-line p-5 text-center hover:border-white/40">
                    <Upload className="h-6 w-6 text-brand-300" aria-hidden="true" />
                    <span className="text-sm text-zinc-300">Tap to choose files</span>
                    <input type="file" multiple accept={[...uploadLimits.accept, ".heic", ".heif"].join(",")} className="sr-only" onChange={(e) => (onFiles(e.target.files), (e.target.value = ""))} />
                  </label>
                  {uploads.length > 0 && (
                    <ul className="mt-3 space-y-2">
                      {uploads.map((u) => (
                        <li key={u.key} className="flex items-center gap-3 rounded-lg border border-line bg-ink px-3 py-2 text-sm">
                          {u.status === "uploading" ? <Loader2 className="h-4 w-4 animate-spin text-zinc-400" /> : u.status === "done" ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <FileText className="h-4 w-4 text-red-300" />}
                          <span className="min-w-0 flex-1 truncate text-zinc-200">{u.name}</span>
                          {u.error && <span className="text-xs text-red-300">{u.error}</span>}
                          <button type="button" onClick={() => setUploads((l) => l.filter((x) => x.key !== u.key))} aria-label={`Remove ${u.name}`} className="rounded p-1 text-zinc-400 hover:text-white">
                            <X className="h-4 w-4" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {method === "card" && (
                <p className="flex items-start gap-3 rounded-xl border border-line bg-ink p-4 text-sm text-zinc-300">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" /> You&apos;ll pay {formatPrice(due)} on Square&apos;s secure page.
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-zinc-300">There&apos;s nothing extra to pay.</p>
          )}

          <div className="rounded-xl border border-line bg-ink p-4">
            <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-400">
              {importantNotes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
            <label className="mt-3 flex items-start gap-3 text-sm text-zinc-200">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#d92027]" />
              I have read and agree to the important notes above.
            </label>
          </div>

          {error && (
            <p role="alert" className="rounded-lg border border-brand/40 bg-brand/10 px-3 py-2 text-sm text-red-200">
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3 font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-brand-600 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUpCircle className="h-4 w-4" />}
            Upgrade to {option.name}
            {due > 0 ? ` · ${formatPrice(due)}` : ""}
          </button>
        </div>
      )}

      {error && !option && (
        <p role="alert" className="rounded-lg border border-brand/40 bg-brand/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}
    </div>
  );
}
