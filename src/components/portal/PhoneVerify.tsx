"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { sendPhoneCode, verifyPhoneCode } from "@/app/portal/phone-actions";
import { inputClass, labelClass } from "@/components/portal/forms";

const button =
  "inline-flex items-center justify-center rounded-full bg-brand px-6 py-3 font-display text-sm font-semibold uppercase tracking-wider text-white transition-colors hover:bg-brand-600 disabled:opacity-60";

/** Mobile number → SMS code → verified. */
export function PhoneVerify({ initialPhone = "" }: { initialPhone?: string }) {
  const router = useRouter();
  const [phone, setPhone] = useState(initialPhone);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  const send = () =>
    start(async () => {
      setError(null);
      const r = await sendPhoneCode(phone);
      if (r.ok) {
        setSentTo(r.phone);
        setCode("");
      } else setError(r.error);
    });
  const verify = () =>
    start(async () => {
      setError(null);
      const r = await verifyPhoneCode(phone, code);
      if (r.ok) {
        setDone(true);
        router.refresh();
      } else setError(r.error);
    });

  if (done)
    return (
      <p role="status" className="mt-5 flex items-center gap-2 text-emerald-300">
        <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> Thanks! Your mobile number is verified.
      </p>
    );

  return (
    <div className="mt-5 space-y-4">
      {!sentTo ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <label className={labelClass}>
            Mobile number <span className="text-brand-300">*</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" required maxLength={30} autoComplete="tel" inputMode="tel" placeholder="04xx xxx xxx" className={inputClass} />
          </label>
          <p className="mt-2 text-sm text-zinc-400">We&apos;ll text you a 6-digit code to check it&apos;s your number.</p>
          <button type="submit" disabled={pending} className={`${button} mt-4`}>
            {pending ? "Sending…" : "Send code"}
          </button>
        </form>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            verify();
          }}
        >
          <p className="text-zinc-300">
            We&apos;ve texted a code to <strong className="text-white">{sentTo}</strong>.
          </p>
          <label className={`${labelClass} mt-3`}>
            Code
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 10))}
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123456"
              className={`${inputClass} max-w-[12rem] text-lg tracking-[0.3em]`}
            />
          </label>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="submit" disabled={pending || code.length < 4} className={button}>
              {pending ? "Checking…" : "Verify"}
            </button>
            <button type="button" disabled={pending} onClick={send} className="text-sm text-brand-300 hover:text-white disabled:opacity-60">
              Send a new code
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setSentTo(null);
                setError(null);
              }}
              className="text-sm text-zinc-400 hover:text-white"
            >
              Change number
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
