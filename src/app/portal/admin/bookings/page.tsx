import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import { formatPrice, formatTime } from "@/lib/portal/format";
import { BOOKING_PAYMENT_LABELS, BOOKING_STATUS_LABELS, bookingStatusClass, paymentClass, shortDate, CHANGE_LABELS, type Booking, type BookingTerm, type ChangeEntry } from "@/lib/booking/types";

export const metadata: Metadata = { title: "Bookings" };

type Row = Booking & { students: { full_name: string }; profiles: { full_name: string; email: string } };

const FILTERS = [
  { id: "review", label: "Needs review" },
  { id: "active", label: "Active" },
  { id: "waitlisted", label: "Waiting list" },
  { id: "unpaid", label: "Unpaid" },
  { id: "all", label: "All" },
  { id: "changes", label: "Recent parent changes" },
];

export default async function AdminBookingsPage({ searchParams }: { searchParams: Promise<{ term?: string; show?: string; q?: string; deleted?: string; email?: string; to?: string; reason?: string }> }) {
  await requireAdmin();
  const { term: termParam, show = "review", q = "", deleted, email, to, reason } = await searchParams;
  const supabase = await createClient();
  const { data: terms } = await supabase.from("terms").select("id, name, status").neq("status", "archived").order("starts_on").returns<Pick<BookingTerm, "id" | "name" | "status">[]>();
  const term = terms?.find((t) => t.id === termParam) ?? terms?.find((t) => t.status === "open") ?? terms?.[0];

  let query = supabase.from("bookings").select("*, students(full_name), profiles(full_name, email)").order("created_at", { ascending: false }).limit(500);
  if (term) query = query.eq("term_id", term.id);
  if (show === "review") query = query.in("payment_status", ["receipt_uploaded", "part_paid", "processing"]).not("status", "in", "(cancelled,expired)");
  if (show === "active") query = query.in("status", ["pending_payment", "reserved", "confirmed", "offered"]);
  if (show === "waitlisted") query = query.eq("status", "waitlisted").order("created_at", { ascending: true });
  if (show === "unpaid") query = query.in("status", ["pending_payment", "reserved", "confirmed"]).neq("payment_status", "paid");
  const [{ data }, { data: changes }] = await Promise.all([
    show === "changes" ? Promise.resolve({ data: [] as Row[] }) : query.returns<Row[]>(),
    show === "changes"
      ? supabase.from("audit_log").select("id, action, created_at, entity_id, after").in("action", Object.keys(CHANGE_LABELS)).order("created_at", { ascending: false }).limit(200).returns<ChangeEntry[]>()
      : Promise.resolve({ data: [] as ChangeEntry[] }),
  ]);
  const changeIds = [...new Set((changes ?? []).map((c) => c.entity_id))];
  const { data: changeBookings } = changeIds.length
    ? await supabase.from("bookings").select("id, reference, term_id, students(full_name), profiles(full_name)").in("id", changeIds).returns<{ id: string; reference: string; term_id: string; students: { full_name: string }; profiles: { full_name: string } }[]>()
    : { data: [] };
  const bookingById = new Map((changeBookings ?? []).map((b) => [b.id, b]));
  const termChanges = (changes ?? []).filter((c) => !term || bookingById.get(c.entity_id)?.term_id === term.id);
  const needle = q.trim().toLowerCase();
  const rows = (data ?? []).filter(
    (b) => !needle || [b.reference, b.students.full_name, b.profiles.full_name, b.profiles.email].some((v) => v.toLowerCase().includes(needle)),
  );
  const href = (o: Record<string, string>) => `/portal/admin/bookings?${new URLSearchParams({ ...(term ? { term: term.id } : {}), show, ...(q ? { q } : {}), ...o })}`;

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow mb-2">Admin</p>
        <h1 className="text-4xl font-bold">Bookings</h1>
      </div>
      {deleted && (
        <p
          role="status"
          className={`rounded-lg border px-3 py-2 text-sm ${email === "sent" ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" : "border-amber-400/40 bg-amber-400/10 text-amber-200"}`}
        >
          Booking {deleted} deleted.{" "}
          {email === "sent" ? `The parent was emailed your note${to ? ` at ${to}` : ""}.` : `The email to the parent was NOT sent${reason ? `: ${reason}` : ""}. Let them know another way.`}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {terms?.map((t) => (
          <Link key={t.id} href={href({ term: t.id })} className={`rounded-full border px-4 py-1.5 text-sm ${t.id === term?.id ? "border-brand bg-brand/15 text-white" : "border-line text-zinc-300 hover:text-white"}`}>
            {t.name}
          </Link>
        ))}
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <Link key={f.id} href={href({ show: f.id })} className={`rounded-full px-3 py-1.5 text-sm ${show === f.id ? "bg-white/10 text-white" : "text-zinc-400 hover:text-white"}`}>
              {f.label}
            </Link>
          ))}
        </div>
        <form className="flex gap-2">
          {term && <input type="hidden" name="term" value={term.id} />}
          <input type="hidden" name="show" value={show} />
          <input name="q" defaultValue={q} placeholder="Search name, email or ref" className="w-64 rounded-full border border-line bg-ink px-4 py-2 text-sm text-white placeholder:text-zinc-500" />
        </form>
      </div>

      {show === "changes" ? (
        <ul className="card divide-y divide-line text-sm">
          {termChanges.map((c) => {
            const b = bookingById.get(c.entity_id);
            const kind = CHANGE_LABELS[c.action];
            const a = c.after ?? {};
            return (
              <li key={c.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="min-w-0">
                  <span className={`font-semibold ${kind?.tone ?? "text-white"}`}>{kind?.label ?? c.action}</span>
                  <span className="text-zinc-300">
                    {" · "}
                    {a.student ?? b?.students.full_name}
                    {a.date && ` · ${shortDate(a.date)}`}
                    {a.start_time && ` · ${formatTime(a.start_time)}`}
                    {a.class && ` · ${a.class}`}
                    {a.plan && ` → ${a.plan}`}
                    {a.due_cents != null && a.due_cents > 0 && ` (+${formatPrice(a.due_cents)})`}
                  </span>
                  <span className="block text-xs text-zinc-500">
                    {b?.profiles.full_name} · {new Date(c.created_at).toLocaleString("en-AU", { timeZone: "Australia/Brisbane", dateStyle: "medium", timeStyle: "short" })}
                  </span>
                </span>
                {b && (
                  <Link href={`/portal/admin/bookings/${b.id}`} className="shrink-0 font-mono text-xs text-brand-300 hover:text-white">
                    {b.reference}
                  </Link>
                )}
              </li>
            );
          })}
          {!termChanges.length && <li className="px-4 py-10 text-center text-zinc-400">No parent changes yet.</li>}
        </ul>
      ) : (
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[920px] text-left text-sm">
          <thead className="border-b border-line text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="px-4 py-3 font-medium">Reference</th>
              <th className="px-4 py-3 font-medium">Child</th>
              <th className="px-4 py-3 font-medium">Parent</th>
              <th className="px-4 py-3 font-medium">Plan</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Payment</th>
              <th className="px-4 py-3 text-right font-medium">Amount</th>
              <th className="px-4 py-3 font-medium"><span className="sr-only">Open</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length ? (
              rows.map((b) => (
                <tr key={b.id} className="hover:bg-white/[0.03]">
                  <td className="px-4 py-3">
                    <Link href={`/portal/admin/bookings/${b.id}`} className="font-mono text-white hover:text-brand-300">
                      {b.reference}
                    </Link>
                    <span className="block text-xs text-zinc-500">{new Date(b.created_at).toLocaleDateString("en-AU", { timeZone: "Australia/Brisbane" })}</span>
                  </td>
                  <td className="px-4 py-3 text-white">{b.students.full_name}</td>
                  <td className="px-4 py-3 text-zinc-300">
                    {b.profiles.full_name}
                    <span className="block text-xs text-zinc-500">{b.profiles.email}</span>
                  </td>
                  <td className="px-4 py-3 text-zinc-300">{b.plan_name}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${bookingStatusClass(b.status)}`}>{BOOKING_STATUS_LABELS[b.status]}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs ${paymentClass(b.payment_status)}`}>{BOOKING_PAYMENT_LABELS[b.payment_status]}</span>
                    <span className="block text-xs text-zinc-500">{b.payment_method}</span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-white">{formatPrice(b.total_cents)}</td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/portal/admin/bookings/${b.id}`}
                      className={`inline-flex whitespace-nowrap rounded-full px-3.5 py-1.5 font-display text-xs font-semibold uppercase tracking-wider ${
                        ["receipt_uploaded", "part_paid", "processing"].includes(b.payment_status) && !["cancelled", "expired"].includes(b.status)
                          ? "bg-brand text-white hover:bg-brand-600"
                          : "border border-white/25 text-white hover:bg-white/5"
                      }`}
                    >
                      {["receipt_uploaded", "part_paid", "processing"].includes(b.payment_status) && !["cancelled", "expired"].includes(b.status) ? "Review & approve" : b.status === "waitlisted" ? "Place" : "Open"}
                    </Link>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-zinc-400">
                  No bookings here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      )}
    </div>
  );
}
