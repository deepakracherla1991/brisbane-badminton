import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { Resend } from "resend";
import { site } from "@/content/site";
import { paymentMethods } from "@/content/enrolment";
import { EMAIL_LOGO_PNG_BASE64 } from "./email-logo";

/** The logo travels inside each email (shown via cid:bb-logo), so it displays without loading anything from the web. */
const LOGO_CID = "bb-logo";

const apiKey = process.env.RESEND_API_KEY;
const from = process.env.EMAIL_FROM ?? `${site.name} <onboarding@resend.dev>`;
/** Google only sends from the signed-in account or its aliases, so default to that account. */
const smtpFrom = process.env.EMAIL_FROM ?? (process.env.SMTP_USER ? `${site.name} <${process.env.SMTP_USER}>` : from);
const replyTo = process.env.EMAIL_REPLY_TO ?? site.contact.email;
const resend = apiKey ? new Resend(apiKey) : null;

function escape(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function layout(title: string, paragraphs: string[], cta?: { label: string; url: string }) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 14px;line-height:1.55">${p}</p>`).join("");
  const button = cta
    ? `<p style="margin:22px 0"><a href="${cta.url}" style="background:#d92027;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">${escape(cta.label)}</a></p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b">
<div style="max-width:560px;margin:0 auto;padding:28px 16px">
<div style="background:#0b0b0c;color:#fff;padding:18px 24px;border-radius:14px 14px 0 0;font-weight:700;letter-spacing:.08em"><img src="cid:bb-logo" width="200" height="49" alt="BRISBANE BADMINTON" style="display:block;border:0;outline:none;height:49px;width:200px"></div>
<div style="background:#fff;padding:26px 24px;border-radius:0 0 14px 14px">
<h1 style="font-size:20px;margin:0 0 16px">${escape(title)}</h1>${body}${button}
<p style="margin:24px 0 0;font-size:13px;color:#71717a">${escape(site.contact.addressFull)} · ${escape(site.contact.phones[0].display)} · ${escape(site.contact.email)}</p>
</div></div></body></html>`;
}

/** Whether an email went out, and if not, why (shown to staff). */
export type EmailResult = { sent: true } | { sent: false; reason: string };

// Google Workspace (or any SMTP server) is used when SMTP_HOST, SMTP_USER and SMTP_PASS are set.
const smtpHost = process.env.SMTP_HOST;
const smtpUser = process.env.SMTP_USER;
const smtpPass = process.env.SMTP_PASS?.replace(/\s+/g, ""); // Google shows app passwords in groups of four
const smtpPort = Number(process.env.SMTP_PORT || 465);
let smtp: Transporter | null = null;
function smtpTransport() {
  if (!smtpHost || !smtpUser || !smtpPass) return null;
  smtp ??= nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465, // 465 = TLS from the start; 587 upgrades with STARTTLS
    requireTLS: smtpPort !== 465,
    auth: { user: smtpUser, pass: smtpPass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return smtp;
}

/** Plain-text version of an email, for mail apps that don't show HTML. */
function toText(html: string) {
  return html
    .replace(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gi, "$2: $1")
    .replace(/<\/(p|h1|div|li)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Why Google refused to send, in words staff can act on. */
function smtpReason(e: unknown) {
  const err = e as { code?: string; responseCode?: number; message?: string };
  if (err.code === "EAUTH" || err.responseCode === 535)
    return "Google rejected the sign-in. Check SMTP_USER and SMTP_PASS (an app password, with 2-Step Verification on).";
  if (err.code === "ETIMEDOUT" || err.code === "ECONNECTION" || err.code === "ESOCKET") return "couldn't connect to the mail server. Check SMTP_HOST and SMTP_PORT.";
  if (err.responseCode === 553 || err.responseCode === 550) return `the mail server refused it: ${err.message ?? "check EMAIL_FROM matches SMTP_USER or one of its aliases"}`;
  return err.message ?? "the mail server didn't respond";
}

/**
 * Sends an email through Google Workspace (SMTP_* variables), else Resend (RESEND_API_KEY).
 * With neither set it logs the email instead, so local development works.
 */
async function send(to: string, subject: string, html: string): Promise<EmailResult> {
  if (!to) return { sent: false, reason: "no email address" };
  const transport = smtpTransport();
  if (transport) {
    try {
      await transport.sendMail({
        from: smtpFrom,
        to,
        replyTo,
        subject,
        html,
        text: toText(html),
        attachments: [{ filename: "brisbane-badminton.png", content: Buffer.from(EMAIL_LOGO_PNG_BASE64, "base64"), contentType: "image/png", cid: LOGO_CID }],
      });
      return { sent: true };
    } catch (e) {
      console.error(`[email] SMTP failed to send "${subject}" to ${to}:`, e);
      return { sent: false, reason: smtpReason(e) };
    }
  }
  if (!resend) {
    console.info(`[email] Email not set up; would send "${subject}" to ${to}`);
    return { sent: false, reason: "email isn't set up (add the SMTP_ variables for Google Workspace, or RESEND_API_KEY)" };
  }
  try {
    const { error } = await resend.emails.send({
      from,
      to,
      replyTo,
      subject,
      html,
      attachments: [{ filename: "brisbane-badminton.png", content: EMAIL_LOGO_PNG_BASE64, contentType: "image/png", contentId: LOGO_CID }],
    });
    if (error) {
      console.error(`[email] Failed to send "${subject}" to ${to}: ${error.message}`);
      return { sent: false, reason: error.message };
    }
    return { sent: true };
  } catch (e) {
    console.error(`[email] Failed to send "${subject}" to ${to}:`, e);
    return { sent: false, reason: "the email service didn't respond" };
  }
}

export async function sendPromotedEmails(promotions: { email: string; student_name: string; class_name: string }[], origin: string) {
  await Promise.all(
    promotions.map((p) =>
      send(
        p.email,
        `A place opened up: ${p.student_name} – ${p.class_name}`,
        layout(
          "Good news, a place opened up!",
          [
            `<strong>${escape(p.student_name)}</strong> has been moved off the waitlist and is now enrolled in <strong>${escape(p.class_name)}</strong>.`,
            `${escape(site.academy.paymentInstructions)} If you no longer need the place, please withdraw in the portal so the next person can join.`,
          ],
          { label: "View my classes", url: `${origin}/portal` },
        ),
      ),
    ),
  );
}

const money = (cents: number) => `$${(cents / 100).toLocaleString("en-AU", { minimumFractionDigits: cents % 100 ? 2 : 0 })}`;

/** Enrolment form: tells the parent their enrolment was confirmed, waitlisted, declined or cancelled. */
export async function sendEnrolmentStatus(e: {
  to: string;
  parentName: string;
  playerName: string;
  reference: string;
  termName: string;
  status: "confirmed" | "waitlisted" | "declined" | "cancelled";
  sessions: string[];
}) {
  const hi = `Hi ${escape(e.parentName.split(" ")[0] || "there")},`;
  const content = {
    confirmed: {
      title: "Enrolment confirmed!",
      body: [
        `${hi} ${escape(e.playerName)}'s place for ${escape(e.termName)} is confirmed.`,
        `<strong>Sessions:</strong><br>${e.sessions.map(escape).join("<br>")}`,
        "Please bring non-marking shoes and a water bottle. See you on court!",
      ],
    },
    waitlisted: {
      title: "You're on the waitlist",
      body: [`${hi} the sessions you chose for ${escape(e.playerName)} are currently full, so we've added them to the waitlist. We'll be in touch as soon as a place opens up.`],
    },
    declined: {
      title: "About your enrolment",
      body: [`${hi} unfortunately we couldn't offer ${escape(e.playerName)} a place in the sessions requested this term. Our team will contact you about other options and any refund.`],
    },
    cancelled: {
      title: "Enrolment cancelled",
      body: [`${hi} ${escape(e.playerName)}'s enrolment for ${escape(e.termName)} has been cancelled. If this is unexpected, please contact us.`],
    },
  }[e.status];
  await send(
    e.to,
    `${content.title.replace("!", "")}: ${e.playerName} (${e.reference})`,
    layout(content.title, [...content.body, `Reference: ${escape(e.reference)}. Questions? Call ${escape(site.contact.phones[0].display)}.`]),
  );
}

/** Enrolment form: confirmation to the parent, and a notice to the academy inbox. */
export async function sendEnrolmentReceived(e: {
  /** Group reference shared by all children enrolled together. */
  reference: string;
  termName: string;
  parentEmail: string;
  parentName: string;
  players: { name: string; totalCents: number | null; discountCents: number }[];
  program: string;
  /** Program id ("trial", "camp", …), used to label the sessions line. */
  programId?: string;
  plan: string;
  sessions: string[];
  totalCents: number | null;
  paymentMethod: string;
  /** Card payment already confirmed by Square. */
  paid?: boolean;
  origin: string;
}) {
  const method = e.paid ? "Paid by card ✓" : (paymentMethods.find((m) => m.id === e.paymentMethod)?.label ?? e.paymentMethod);
  const total = e.totalCents == null ? "To be confirmed by our team" : money(e.totalCents);
  const names = e.players.map((p) => p.name);
  const who = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
  const playerLine = (p: (typeof e.players)[number]) =>
    `${escape(p.name || "(name missing)")} (${p.totalCents == null ? "TBC" : money(p.totalCents)}${p.discountCents ? `, family discount −${money(p.discountCents)}` : ""})`;
  const playersRow =
    e.players.length > 1
      ? `<strong>Players:</strong><br>${e.players.map(playerLine).join("<br>")}`
      : `<strong>Player:</strong> ${e.players[0] ? playerLine(e.players[0]) : "—"}`;
  const samePlan = !e.plan || e.plan.toLowerCase() === e.program.toLowerCase();
  const sessionsTitle = e.programId === "trial" ? "Trial date" : e.programId === "camp" ? "Camp weeks" : "Preferred sessions";
  const sessionsRow =
    e.sessions.length === 1
      ? `<strong>${sessionsTitle}:</strong> ${escape(e.sessions[0])}`
      : `<strong>${sessionsTitle}:</strong><br>${e.sessions.map(escape).join("<br>")}`;
  const details = [
    `<strong>Reference:</strong> ${escape(e.reference)}`,
    playersRow,
    `<strong>Program:</strong> ${escape(e.program)}${samePlan ? "" : ` · ${escape(e.plan)}`}`,
    `<strong>Term:</strong> ${escape(e.termName)}`,
    sessionsRow,
    `<strong>Total:</strong> ${escape(total)}`,
    `<strong>Payment method:</strong> ${escape(method)}`,
  ].join("<br>");

  await send(
    e.parentEmail,
    `Enrolment received: ${who} – ${e.termName} (${e.reference})`,
    layout("We've received your enrolment", [
      `Hi ${escape(e.parentName.split(" ")[0] || "there")}, thanks for enrolling ${escape(who)} for ${escape(e.termName)}.`,
      details,
      e.paid
        ? "We've received your payment. Our team will confirm the final session placement by email. Preferred sessions are subject to availability."
        : "Our team will check your payment and confirm the final session placement by email. Preferred sessions are subject to availability.",
      `Questions? Reply to this email or call ${escape(site.contact.phones[0].display)}, quoting your reference.`,
    ]),
  );

  const notify = process.env.ACADEMY_NOTIFY_EMAIL ?? site.contact.email;
  await send(
    notify,
    `${e.programId === "trial" ? "New trial lesson" : "New enrolment"}${e.paid ? " (paid by card)" : ""}: ${who} – ${e.plan || e.program} (${e.reference})`,
    layout(e.programId === "trial" ? "New trial lesson booking" : "New academy enrolment", [`Parent: ${escape(e.parentName)} &lt;${escape(e.parentEmail)}&gt;`, details], {
      label: "Review in admin",
      url: `${e.origin}/portal/admin/enrolments?${new URLSearchParams({ status: "all", term: "all", q: e.reference })}`,
    }),
  );
}

const ACADEMY_INBOX = process.env.ACADEMY_NOTIFY_EMAIL ?? site.contact.email;

/** Booking pending / received / paid / waiting list: email the parent (and the academy for new bookings). */
export async function sendBookingEmail(b: {
  kind: "received" | "paid" | "waitlisted" | "approved" | "part_paid" | "rejected" | "upgraded" | "placed";
  to: string;
  parentName: string;
  childName: string;
  reference: string;
  termName: string;
  planName: string;
  classes: string[];
  totalCents: number;
  paymentMethod: string;
  note?: string;
  origin: string;
}): Promise<EmailResult> {
  const s = (v: string) => `<strong>${escape(v)}</strong>`;
  const money = `$${(b.totalCents / 100).toLocaleString("en-AU", { minimumFractionDigits: b.totalCents % 100 ? 2 : 0 })}`;
  const details = `Reference: ${s(b.reference)}<br>Term: ${escape(b.termName)}<br>Plan: ${escape(b.planName)}<br>Classes: ${b.classes.map(escape).join("; ")}<br>Amount: ${escape(money)}`;
  const method = paymentMethods.find((m) => m.id === b.paymentMethod)?.label ?? b.paymentMethod;
  const copy = {
    received: { subject: `Enrolment received: ${b.childName} – ${b.reference}`, title: "Enrolment received", lead: `${s(b.childName)}'s place is reserved. We're checking your payment (${escape(method)}) and will confirm shortly.` },
    paid: { subject: `Booking confirmed: ${b.childName} – ${b.reference}`, title: "Payment received, you're booked in!", lead: `Thanks! We've received your card payment and ${s(b.childName)} is booked in.` },
    waitlisted: { subject: `Waiting list: ${b.childName} – ${b.reference}`, title: "You're on the waiting list", lead: `A class you chose is full, so ${s(b.childName)} is on the waiting list. No payment is taken until a place is offered and accepted.` },
    approved: { subject: `Payment approved: ${b.childName} – ${b.reference}`, title: "Payment approved, you're booked in!", lead: `We've checked your payment and ${s(b.childName)}'s booking is confirmed.` },
    part_paid: { subject: `Payment received: ${b.childName} – ${b.reference}`, title: "Payment received", lead: `Thanks! We've recorded a payment for ${s(b.childName)}'s booking.${b.note ? ` ${escape(b.note)}` : ""}` },
    placed: { subject: `A place opened up: ${b.childName} – ${b.reference}`, title: "Good news, a place opened up!", lead: `${s(b.childName)} has moved off the waiting list and into their classes.${b.note ? ` ${escape(b.note)}` : ""}` },
    upgraded: { subject: `Booking upgraded: ${b.childName} – ${b.reference}`, title: "Booking upgraded", lead: `${s(b.childName)}'s booking is now the ${s(b.planName)}.${b.note ? ` ${escape(b.note)}` : ""}` },
    rejected: { subject: `Payment needs attention: ${b.reference}`, title: "We couldn't verify your payment", lead: `We couldn't match the payment for ${s(b.childName)}'s booking.${b.note ? ` Note from the academy: ${escape(b.note)}` : ""} Please reply to this email or call us.` },
  }[b.kind];
  const result = await send(b.to, copy.subject, layout(copy.title, [`Hi ${escape(b.parentName.split(" ")[0] || "there")},`, copy.lead, details], { label: "View my bookings", url: `${b.origin}/portal` }));
  if (b.kind === "received" || b.kind === "paid" || b.kind === "waitlisted") {
    await send(ACADEMY_INBOX, `New booking ${b.reference}: ${b.childName} (${b.planName})`, layout(`New booking: ${b.childName}`, [`Parent: ${escape(b.parentName)} (${escape(b.to)})`, `Status: ${escape(copy.title)} · ${escape(method)}`, details], { label: "Open in admin", url: `${b.origin}/portal/admin/bookings` }));
  }
  return result;
}

/** A parent changed a booking (class cancelled for a credit, make-up booked or changed): confirmation to the parent. Staff see these on the admin Today dashboard. */
export async function sendBookingChangeEmail(c: {
  kind: "class_cancelled" | "makeup_booked" | "makeup_cancelled";
  to: string;
  parentName: string;
  childName: string;
  reference: string;
  /** e.g. "Mon 3 Feb · 5:00pm · Monday Multi-Level" */
  session: string;
  bookingId: string;
  origin: string;
}) {
  const s = (v: string) => `<strong>${escape(v)}</strong>`;
  const copy = {
    class_cancelled: {
      parent: { subject: `Class cancelled: ${c.childName} – ${c.session}`, title: "Class cancelled, credit added", lead: `${s(c.childName)} won't be at ${s(c.session)}. You have a class credit to book a make-up in the portal.` },
    },
    makeup_booked: {
      parent: { subject: `Make-up booked: ${c.childName} – ${c.session}`, title: "Make-up booked", lead: `${s(c.childName)} is booked into ${s(c.session)} as a make-up.` },
    },
    makeup_cancelled: {
      parent: { subject: `Make-up cancelled: ${c.childName} – ${c.session}`, title: "Make-up cancelled", lead: `${s(c.childName)}'s make-up on ${s(c.session)} is cancelled. The class credit is available to use again.` },
    },
  }[c.kind];
  await send(c.to, copy.parent.subject, layout(copy.parent.title, [`Hi ${escape(c.parentName.split(" ")[0] || "there")},`, copy.parent.lead, `Booking reference: ${s(c.reference)}`], { label: "Manage booking", url: `${c.origin}/portal/bookings/${c.bookingId}` }));
}

/** An admin deleted a booking: tells the parent, with the admin's note. */
export async function sendBookingDeletedEmail(d: {
  to: string;
  parentName: string;
  childName: string;
  reference: string;
  termName: string;
  planName: string;
  note: string;
  origin: string;
}): Promise<EmailResult> {
  const s = (v: string) => `<strong>${escape(v)}</strong>`;
  return send(
    d.to,
    `Booking cancelled: ${d.childName} – ${d.termName} (${d.reference})`,
    layout(
      "Booking cancelled",
      [
        `Hi ${escape(d.parentName.split(" ")[0] || "there")},`,
        `${s(d.childName)}'s ${s(d.planName)} booking for ${s(d.termName)} (reference ${s(d.reference)}) has been cancelled by the academy team.`,
        `<strong>Note from the team:</strong><br>${escape(d.note).replace(/\n/g, "<br>")}`,
        `If you have any questions, reply to this email or contact us.`,
      ],
      { label: "Go to your dashboard", url: `${d.origin}/portal` },
    ),
  );
}

/** Sent when the academy invites a player to the Advanced Squad (Admin → Families → Squad invite). */
export async function sendSquadInviteEmail(d: { to: string; parentName: string; playerName: string; bookUrl: string }): Promise<EmailResult> {
  const s = (v: string) => `<strong>${escape(v)}</strong>`;
  return send(
    d.to,
    `${d.playerName} is invited to the Advanced Squad`,
    layout(
      "Advanced Squad invitation",
      [
        `Hi ${escape(d.parentName.split(" ")[0] || "there")},`,
        `Great news: our coaches have invited ${s(d.playerName)} to join the ${s("Advanced Squad")}.`,
        `The Advanced Squad classes now show for ${escape(d.playerName)} when you book. Go ahead and book a place now, as squad places are limited.`,
        `If you have any questions, reply to this email or contact us.`,
      ],
      { label: "Book the Advanced Squad", url: d.bookUrl },
    ),
  );
}
