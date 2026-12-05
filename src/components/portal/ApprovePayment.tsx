"use client";

import { useState } from "react";
import { ActionForm, inputClass, labelClass } from "@/components/portal/forms";
import { updateBooking } from "@/app/portal/admin/booking-actions";

/** Record the amount received; Approve only works once an amount is entered. Full amount confirms the booking. */
export function ApprovePayment({ id, dueCents }: { id: string; dueCents: number }) {
  const [amount, setAmount] = useState("");
  const value = Number(amount);
  const ok = amount !== "" && Number.isFinite(value) && value > 0;
  const full = ok && Math.round(value * 100) >= dueCents;
  const due = `$${(dueCents / 100).toLocaleString("en-AU", { minimumFractionDigits: dueCents % 100 ? 2 : 0 })}`;
  return (
    <ActionForm action={updateBooking} resetOnSuccess className="rounded-xl border border-line p-4">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="action" value="approve" />
      <label className={labelClass}>
        Amount received ($) <span className="text-zinc-500">· {due} due</span>
        <input name="amount" type="number" min={0.01} step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={(dueCents / 100).toFixed(2)} className={inputClass} />
      </label>
      <button
        type="submit"
        disabled={!ok}
        className="mt-3 inline-flex items-center justify-center rounded-full bg-brand px-5 py-2 font-display text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-brand-600 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-zinc-500"
      >
        {!ok ? "Enter amount to approve" : full ? "Approve payment & confirm" : "Record part payment"}
      </button>
      <p className="mt-2 text-xs text-zinc-500">The full amount confirms the booking and emails the parent. Less than that is saved as part paid.</p>
    </ActionForm>
  );
}
