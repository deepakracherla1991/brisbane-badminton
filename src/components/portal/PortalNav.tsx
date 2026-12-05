"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, LogOut, ShieldCheck } from "lucide-react";
import { signOut } from "@/app/portal/auth-actions";

const PARENT_LINKS = [
  { href: "/portal", label: "My bookings" },
  { href: "/portal/book", label: "Book classes" },
  { href: "/portal/camps", label: "Trials & camps" },
  { href: "/portal/students", label: "Family" },
  { href: "/portal/account", label: "Account" },
];

const ADMIN_LINKS = [
  { href: "/portal/admin/today", label: "Today", hint: "Today's classes, changes, next 7 days" },
  { href: "/portal/admin/bookings", label: "Bookings", hint: "Payments, waiting list, changes" },
  { href: "/portal/admin/plans", label: "Plans", hint: "Prices, lessons, make-ups" },
  { href: "/portal/admin/families", label: "Families", hint: "Sibling order, squad invites" },
  { href: "/portal/admin", label: "Terms & classes", hint: "Term status, classes, capacity" },
];

export function PortalNav({ name, isAdmin }: { name: string; isAdmin: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const active = (href: string) =>
    href === "/portal"
      ? pathname === "/portal"
      : href === "/portal/admin"
        ? pathname === href || pathname.startsWith("/portal/admin/classes")
        : pathname.startsWith(href);
  const currentAdmin = ADMIN_LINKS.find((l) => active(l.href));

  // Close the admin menu on outside click or Escape (links close it when clicked).
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => menuRef.current && !menuRef.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pill = (on: boolean) =>
    `shrink-0 rounded-full px-4 py-2 font-display text-sm uppercase tracking-wider transition-colors ${on ? "bg-brand text-white" : "text-zinc-300 hover:bg-white/10 hover:text-white"}`;

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 items-center gap-2">
        <nav aria-label="Portal" className="-mx-1 flex min-w-0 gap-1 overflow-x-auto pb-1 lg:pb-0">
          {PARENT_LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={active(l.href) ? "page" : undefined} className={pill(active(l.href))}>
              {l.label}
            </Link>
          ))}
        </nav>

        {isAdmin && (
          <div ref={menuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-haspopup="menu"
              className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 font-display text-sm uppercase tracking-wider transition-colors ${
                currentAdmin ? "border-brand bg-brand text-white" : "border-line text-zinc-200 hover:border-white/40 hover:text-white"
              }`}
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {currentAdmin ? `Admin · ${currentAdmin.label}` : "Admin"}
              <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
            {open && (
              <div role="menu" className="absolute right-0 z-50 mt-2 w-72 overflow-hidden rounded-2xl border border-line bg-ink shadow-2xl shadow-black/60 sm:left-0 sm:right-auto">
                <p className="border-b border-line px-4 py-2.5 text-xs uppercase tracking-wider text-zinc-500">Admin only</p>
                {ADMIN_LINKS.map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    aria-current={active(l.href) ? "page" : undefined}
                    className={`block px-4 py-3 transition-colors ${active(l.href) ? "bg-brand/15" : "hover:bg-white/5"}`}
                  >
                    <span className={`block font-display text-sm uppercase tracking-wider ${active(l.href) ? "text-brand-300" : "text-white"}`}>{l.label}</span>
                    <span className="block text-xs text-zinc-400">{l.hint}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex min-w-0 items-center gap-3 text-sm text-zinc-400">
        <span className="truncate">Signed in as {name}</span>
        <form action={signOut} className="shrink-0">
          <button type="submit" className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line px-3 py-1.5 text-zinc-300 hover:border-white/40 hover:text-white">
            <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
          </button>
        </form>
      </div>
    </div>
  );
}
