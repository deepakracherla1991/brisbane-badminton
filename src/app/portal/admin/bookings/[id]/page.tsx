import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, FileText } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import { classTime, formatPrice, formatTime } from "@/lib/portal/format";
import { ActionForm, SubmitButton, inputClass, labelClass } from "@/components/portal/forms";
import { deleteBooking, updateBooking } from "../../booking-actions";
import { ApprovePayment } from "@/components/portal/ApprovePayment";
import { BOOKING_PAYMENT_LABELS, BOOKING_STATUS_LABELS, bookingStatusClass, paymentClass, shortDate, type Booking } from "@/lib/booking/types";
import type { AcademyClass } from "@/lib/portal/types";

export const metadata: Metadata = { title: "Booking" };

type Detail = Booking & {
  students: { full_name: string; date_of_birth: string | null; level: string | null; medical: string | null; photo_consent: boolean | null };
  profiles: { full_name: string; email: string; phone: string | null; emergency_contact: string | null };
  terms: { name: string };
  enrolments: { id: string; status: string; classes: Pick<AcademyClass, "id" | "name" | "day_of_week" | "start_time" | "end_time" | "capacity"> }[];
};

type CreditRow = { id: string; missed_on: string; makeup_on: string | null; missed: { name: string; start_time: string } | null; makeup: { name: string; start_time: string } | null };

type NoteRow = { id: string; body: string; created_at: string; booking_id: string | null; profiles: { full_name: string } | null };

type AuditRow = { id: number; action: string; reason: string | null; created_at: string; profiles: { full_name: string } | null };

function Action({ id, action, label, variant = "ghost", note, amount, confirm }: { id: string; action: string; label: string; variant?: "primary" | "ghost" | "danger"; note?: string; amount?: boolean; confirm?: string }) {
  return (
    <ActionForm action={updateBooking} confirm={confirm} className="rounded-xl border border-line p-4">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="action" value={action} />
      {amount && (
        <label className={labelClass}>
          Amount received ($)
          <input name="amount" type="number" min={0} step="0.01" className={inputClass} />
        </label>
      )}
      {note && (
        <label className={`${labelClass} mt-2`}>
          {note}
          <input name="note" maxLength={500} className={inputClass} />
        </label>
      )}
      <div className="mt-3">
        <SubmitButton variant={variant} className="!py-2 !text-xs">
          {label}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

export default async function AdminBookingPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createClient();
  const { data: b } = await supabase
    .from("bookings")
    .select("*, students(full_name, date_of_birth, level, medical, photo_consent), profiles(full_name, email, phone, emergency_contact), terms(name), enrolments(id, status, classes(id, name, day_of_week, start_time, end_time, capacity))")
    .eq("id", id)
    .maybeSingle<Detail>();
  if (!b) notFound();
  const [files, { data: history }, { data: credits }, { data: notes }] = await Promise.all([
    Promise.all(
      b.files.map(async (path) => {
        const { data } = await supabase.storage.from("enrolment-uploads").createSignedUrl(path, 60 * 30);
        return { path, name: path.split("/").pop()?.replace(/^\d+-/, "") ?? path, url: data?.signedUrl };
      }),
    ),
    supabase.from("audit_log").select("id, action, reason, created_at, profiles(full_name)").eq("entity", "booking").eq("entity_id", b.id).order("created_at", { ascending: false }).returns<AuditRow[]>(),
    supabase.from("class_credits").select("id, missed_on, makeup_on, missed:classes!class_credits_class_id_fkey(name, start_time), makeup:classes!class_credits_makeup_class_id_fkey(name, start_time)").eq("booking_id", b.id).order("missed_on").returns<CreditRow[]>(),
    supabase.from("student_notes").select("id, body, created_at, booking_id, profiles(full_name)").eq("student_id", b.student_id).order("created_at", { ascending: false }).returns<NoteRow[]>(),
  ]);
  const open = !["cancelled", "expired", "completed"].includes(b.status);

  return (
    <div className="space-y-6">
      <Link href="/portal/admin/bookings" className="inline-flex items-center gap-1 text-sm text-zinc-400 hover:text-white">
        <ChevronLeft className="h-4 w-4" /> All bookings
      </Link>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow mb-2">{b.terms.name}</p>
          <h1 className="text-4xl font-bold">
            {b.students.full_name} · {b.plan_name}
          </h1>
          <p className="mt-1 font-mono text-zinc-400">{b.reference}</p>
        </div>
        <div className="flex gap-2">
          <span className={`rounded-full px-3 py-1 text-sm font-semibold ${bookingStatusClass(b.status)}`}>{BOOKING_STATUS_LABELS[b.status]}</span>
          <span className={`rounded-full px-3 py-1 text-sm ${paymentClass(b.payment_status)}`}>{BOOKING_PAYMENT_LABELS[b.payment_status]}</span>
        </div>
      </div>

      {files.length > 0 && (
        <div className="card flex flex-wrap items-center gap-3 p-4 text-sm">
          <span className="text-zinc-400">Check the receipt before approving:</span>
          {files.map((f) => (
            <a key={f.path} href={f.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-brand-300 hover:border-white/40 hover:text-white">
              <FileText className="h-4 w-4" /> {f.name}
            </a>
          ))}
          {b.voucher && <span className="text-zinc-300">PlayOn voucher <span className="font-mono text-white">{b.voucher}</span></span>}
          <span className="text-zinc-300">Amount due {formatPrice(b.total_cents - b.paid_cents)}</span>
        </div>
      )}

      {open && (
        <section className="grid gap-3 md:grid-cols-2">
          {b.status === "waitlisted" ? (
            <Action id={b.id} action="place" label="Move into class" variant="primary" />
          ) : (
            b.payment_status !== "paid" && <ApprovePayment id={b.id} dueCents={b.total_cents - b.paid_cents} />
          )}
          <Action id={b.id} action="note" label={`Save note to ${b.students.full_name}'s profile`} note="Staff note (only staff can see it)" />
        </section>
      )}

      <details className="card p-5 text-sm">
        <summary className="cursor-pointer font-semibold text-brand-300 hover:text-white">Delete booking</summary>
        <ActionForm
          action={deleteBooking}
          confirm={`Delete booking ${b.reference} for ${b.students.full_name}? This can't be undone. ${b.profiles.full_name} will be emailed your note.`}
          className="mt-3 space-y-3"
        >
          <input type="hidden" name="id" value={b.id} />
          <p className="text-zinc-400">
            Removes this booking, its classes, make-ups and class credits. Any freed places go to the waiting list. {b.profiles.full_name} ({b.profiles.email}) is emailed
            your note.
          </p>
          {b.paid_cents > 0 && (
            <p className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-amber-200">
              {formatPrice(b.paid_cents)} has been paid on this booking. Say in the note whether it will be refunded or kept as credit.
            </p>
          )}
          <label className={labelClass}>
            Note to the parent (included in the email)
            <textarea name="note" required minLength={3} maxLength={1000} rows={3} placeholder="e.g. Cancelled as requested. Your refund of $200 will be processed within 5 business days." className={inputClass} />
          </label>
          <SubmitButton variant="danger" pendingText="Deleting…">
            Delete booking and email parent
          </SubmitButton>
        </ActionForm>
      </details>

      {(notes ?? []).length > 0 && (
        <section className="card p-5 text-sm">
          <h2 className="text-lg font-bold">Notes about {b.students.full_name}</h2>
          <ul className="mt-3 space-y-2">
            {(notes ?? []).map((n) => (
              <li key={n.id} className="rounded-lg border border-line bg-ink px-3 py-2">
                <p className="whitespace-pre-line text-zinc-200">{n.body}</p>
                <p className="mt-1 text-xs text-zinc-500">
                  {new Date(n.created_at).toLocaleString("en-AU", { timeZone: "Australia/Brisbane", dateStyle: "medium", timeStyle: "short" })} · {n.profiles?.full_name ?? "Staff"}
                  {n.booking_id === b.id ? " · this booking" : ""}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card space-y-4 p-5 text-sm">
          <h2 className="text-lg font-bold">Classes</h2>
          <ul className="space-y-1">
            {b.enrolments.map((e) => (
              <li key={e.id} className="flex justify-between gap-3">
                <Link href={`/portal/admin/classes/${e.classes.id}`} className="text-white hover:text-brand-300">
                  {e.classes.name} · {classTime(e.classes)}
                </Link>
                <span className="text-zinc-400">{e.status}</span>
              </li>
            ))}
          </ul>
          <h2 className="border-t border-line pt-4 text-lg font-bold">Price (snapshot at booking)</h2>
          <dl className="space-y-1">
            <div className="flex justify-between"><dt className="text-zinc-400">{b.plan_name} ({b.lessons} lessons)</dt><dd>{formatPrice(b.base_cents)}</dd></div>
            {b.early_bird_cents > 0 && <div className="flex justify-between text-emerald-300"><dt>Early bird</dt><dd>−{formatPrice(b.early_bird_cents)}</dd></div>}
            {b.sibling_cents > 0 && <div className="flex justify-between text-emerald-300"><dt>Sibling (child #{b.sibling_position})</dt><dd>−{formatPrice(b.sibling_cents)}</dd></div>}
            <div className="flex justify-between border-t border-line pt-1 font-bold text-white"><dt>Total</dt><dd>{formatPrice(b.total_cents)}</dd></div>
            {b.paid_cents > 0 && <div className="flex justify-between text-zinc-300"><dt>Received</dt><dd>{formatPrice(b.paid_cents)}</dd></div>}
          </dl>
          <h2 className="border-t border-line pt-4 text-lg font-bold">Payment</h2>
          <p className="text-zinc-300">
            Method: {b.payment_method}
            {b.voucher && <> · PlayOn voucher <span className="font-mono text-white">{b.voucher}</span></>}
            {b.square_payment_id && <> · Square payment <span className="font-mono">{b.square_payment_id}</span></>}
          </p>
          {files.length > 0 && (
            <ul className="space-y-1">
              {files.map((f) => (
                <li key={f.path}>
                  <a href={f.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-brand-300 hover:text-white">
                    <FileText className="h-4 w-4" /> {f.name}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card space-y-3 p-5 text-sm">
          <h2 className="text-lg font-bold">Family</h2>
          <p className="text-zinc-300">
            <span className="text-white">{b.profiles.full_name}</span> · {b.profiles.email} · {b.profiles.phone ?? "no mobile"}
            <br />
            Emergency: {b.profiles.emergency_contact ?? "—"}
          </p>
          <p className="text-zinc-300">
            {b.students.full_name} · DOB {b.students.date_of_birth ?? "—"} · Level {b.students.level ?? "—"} · Photo consent{" "}
            {b.students.photo_consent == null ? "not answered" : b.students.photo_consent ? "yes" : "no"}
          </p>
          {b.students.medical && <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-amber-100">Medical: {b.students.medical}</p>}
          {b.admin_notes && <p className="whitespace-pre-line rounded-lg border border-line bg-ink px-3 py-2 text-zinc-300">{b.admin_notes}</p>}
        </section>
      </div>


      {(credits ?? []).length > 0 && (
        <section className="card p-5 text-sm">
          <h2 className="text-lg font-bold">Class credits & make-ups</h2>
          <ul className="mt-3 space-y-1 text-zinc-300">
            {(credits ?? []).map((c) => (
              <li key={c.id}>
                Missed {shortDate(c.missed_on)} {c.missed ? `· ${c.missed.name}` : ""} →{" "}
                {c.makeup_on ? (
                  <span className="text-emerald-300">
                    make-up {shortDate(c.makeup_on)} {c.makeup ? `· ${formatTime(c.makeup.start_time)} ${c.makeup.name}` : ""}
                  </span>
                ) : (
                  <span className="text-zinc-500">credit not used yet</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card p-5 text-sm">
        <h2 className="text-lg font-bold">History</h2>
        <ul className="mt-3 space-y-1 text-zinc-400">
          <li>{new Date(b.created_at).toLocaleString("en-AU", { timeZone: "Australia/Brisbane" })} · Booked by parent</li>
          {(history ?? []).map((h) => (
            <li key={h.id}>
              {new Date(h.created_at).toLocaleString("en-AU", { timeZone: "Australia/Brisbane" })} · {h.action.replace("booking.", "").replace("payment.", "payment ").replace("credit.", "").replaceAll("_", " ")} by{" "}
              {h.profiles?.full_name ?? "system"}
              {h.reason && <span className="text-zinc-300"> · {h.reason}</span>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
