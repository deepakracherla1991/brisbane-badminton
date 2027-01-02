"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, LogOut, ShieldCheck } from "lucide-react";
import { signOut } from "@/app/portal/auth-actions";

type NavLink = { href: string; label: string };
type NavItem = NavLink | { label: string; children: NavLink[] };

const PARENT_LINKS: NavItem[] = [
  { href: "/portal", label: "My bookings" },
  { href: "/portal/book", label: "Book classes" },
  { href: "/portal/camps", label: "Trials & camps" },
  { href: "/portal/students", label: "Family" },
];

// Admin accounts only do admin work, so they see admin pages only.
const ADMIN_LINKS: NavItem[] = [
  { href: "/portal/admin/today", label: "Today" },
  {
    label: "Classes",
    children: [
      { href: "/portal/admin", label: "Terms & classes" },
      { href: "/portal/admin/plans", label: "Plans" },
      { href: "/portal/admin/bookings", label: "Bookings" },
      { href: "/portal/admin/enrolments", label: "Trials & camps" },
      { href: "/portal/admin/payments", label: "Payments check" },
    ],
  },
  { href: "/portal/admin/programs", label: "Programs" },
  { href: "/portal/admin/coaches", label: "Coaches" },
  { href: "/portal/admin/court-hire", label: "Court hire" },
  { href: "/portal/admin/shop", label: "Pro shop" },
  { href: "/portal/admin/events", label: "Events" },
  { href: "/portal/admin/site-images", label: "Site images" },
  { href: "/portal/admin/families", label: "Families" },
  { href: "/portal/account", label: "Account" },
];

export function PortalNav({ name, isAdmin }: { name: string; isAdmin: boolean }) {
  const pathname = usePathname();
  const links = isAdmin ? ADMIN_LINKS : PARENT_LINKS;
  const active = (href: string) =>
    href === "/portal"
      ? pathname === "/portal"
      : href === "/portal/admin"
        ? pathname === href || pathname.startsWith("/portal/admin/classes")
        : pathname.startsWith(href);

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 items-center gap-2">
        {isAdmin && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand/15 px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-brand-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Admin
          </span>
        )}
        <nav aria-label="Portal" className="-mx-1 flex min-w-0 flex-wrap gap-1">
          {links.map((l) =>
            "children" in l ? (
              <NavMenu key={l.label} label={l.label} items={l.children} active={active} />
            ) : (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active(l.href) ? "page" : undefined}
              className={`shrink-0 rounded-full px-4 py-2 font-display text-sm uppercase tracking-wider transition-colors ${
                active(l.href) ? "bg-brand text-white" : "text-zinc-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              {l.label}
            </Link>
            ),
          )}
        </nav>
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

/** A menu button that opens a list of links (e.g. Classes → Terms & classes, Plans, Bookings). */
function NavMenu({ label, items, active }: { label: string; items: NavLink[]; active: (href: string) => boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = items.find((i) => active(i.href));

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="true"
        className={`inline-flex items-center gap-1 rounded-full px-4 py-2 font-display text-sm uppercase tracking-wider transition-colors ${
          current ? "bg-brand text-white" : "text-zinc-300 hover:bg-white/10 hover:text-white"
        }`}
      >
        {current ? `${label}: ${current.label}` : label}
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <ul className="absolute left-0 top-full z-50 mt-1 min-w-48 overflow-hidden rounded-xl border border-line bg-ink-2 py-1 shadow-xl shadow-black/50">
          {items.map((i) => (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={active(i.href) ? "page" : undefined}
                className={`block px-4 py-2.5 font-display text-sm uppercase tracking-wider ${active(i.href) ? "bg-brand/15 text-white" : "text-zinc-300 hover:bg-white/10 hover:text-white"}`}
              >
                {i.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
