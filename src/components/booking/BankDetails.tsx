"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { bankDetails } from "@/content/enrolment";

export function CopyButton({ text, label }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-line px-2 py-1 text-xs text-zinc-300 hover:border-white/40 hover:bg-white/10 hover:text-white"
      aria-label={`Copy ${label ?? text}`}
    >
      {done ? <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />} {done ? "Copied" : "Copy"}
    </button>
  );
}

/** The academy's bank details, each with a Copy button, plus the payment reference (and amount if given). */
export function BankDetails({ reference, amount }: { reference: string; amount?: string }) {
  const rows: [string, string, boolean][] = [
    ["Account name", bankDetails.accountName, true],
    ["BSB", bankDetails.bsb, true],
    ["Account number", bankDetails.accountNumber, true],
    ...(amount ? ([["Amount", amount, false]] as [string, string, boolean][]) : []),
    ["Reference", reference, true],
  ];
  const all = rows.map(([k, v]) => `${k}: ${v}`).join("\n");
  return (
    <div className="rounded-xl border border-line bg-ink">
      <dl className="divide-y divide-line text-sm">
        {rows.map(([k, val, copy]) => (
          <div key={k} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <dt className="text-zinc-400">{k}</dt>
            <dd className="flex items-center gap-2 text-right font-medium text-white">
              <span className="break-all">{val}</span>
              {copy && <CopyButton text={val} label={k} />}
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex justify-end border-t border-line px-4 py-2.5">
        <CopyButton text={all} label="all bank details" />
        <span className="sr-only">Copies all bank details at once.</span>
      </div>
    </div>
  );
}
