"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, ShieldCheck } from "lucide-react";
import { signOut } from "@/app/portal/auth-actions";

const PARENT_LINKS = [
  { href: "/portal", label: "My bookings" },
  { href: "/portal/book", label: "Book classes" },
  { href: "/portal/camps", label: "Trials & camps" },
  { href: "/portal/students", label: "Family" },
  { href: "/portal/account", label: "Account" },
];

// Admin accounts only do admin work, so they see admin pages only.
const ADMIN_LINKS = [
  { href: "/portal/admin/today", label: "Today" },
  { href: "/portal/admin/bookings", label: "Bookings" },
  { href: "/portal/admin/plans", label: "Plans" },
  { href: "/portal/admin/programs", label: "Programs" },
  { href: "/portal/admin/site-images", label: "Site images" },
  { href: "/portal/admin/families", label: "Families" },
  { href: "/portal/admin", label: "Terms & classes" },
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
        <nav aria-label="Portal" className="-mx-1 flex min-w-0 gap-1 overflow-x-auto pb-1 lg:pb-0">
          {links.map((l) => (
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
          ))}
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
