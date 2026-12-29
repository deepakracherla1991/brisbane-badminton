"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "./Logo";
import { useSignedIn } from "./useSignedIn";
import { site } from "@/content/site";

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Admin pages only show the logo: staff use the admin menu below it.
  const adminArea = pathname.startsWith("/portal/admin");
  // Signed-in members get "My account" in place of "Academy login".
  const signedIn = useSignedIn(pathname);
  const account = signedIn ? { href: "/portal/account", label: "My account" } : { href: site.links.portal, label: "Academy login" };

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <>
    <header className="theme-dark sticky top-0 z-50 border-b border-line/80 bg-ink/95 backdrop-blur-md">
      <div className="container-x flex h-16 items-center justify-between gap-4 2xl:max-w-[88rem]">
        <Link href={adminArea ? "/portal/admin/today" : "/"} aria-label={adminArea ? "Admin home" : `${site.name} home`}>
          <Logo priority className="h-8 w-auto sm:h-9" />
        </Link>

        {!adminArea && (
          <>
        <nav aria-label="Main" className="hidden xl:block">
          <ul className="flex items-center gap-1">
            {site.nav.slice(1).map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  className={`whitespace-nowrap rounded-md px-2 py-2 font-display text-sm uppercase tracking-wider transition-colors 2xl:px-3 ${
                    isActive(item.href) ? "text-white" : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {"short" in item ? (
                    <>
                      <span className="2xl:hidden">{item.short}</span>
                      <span className="hidden 2xl:inline">{item.label}</span>
                    </>
                  ) : (
                    item.label
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href={account.href}
            aria-current={signedIn && isActive(account.href) ? "page" : undefined}
            className={`hidden whitespace-nowrap rounded-full border px-4 py-2 font-display text-sm uppercase tracking-wider transition-colors xl:inline-block ${signedIn === undefined ? "invisible" : ""} ${signedIn && isActive(account.href) ? "border-white text-white" : "border-white/20 text-zinc-200 hover:border-white hover:text-white"}`}
          >
            {account.label}
          </Link>
          <Link
            href={site.links.bookCourt}
            className="hidden whitespace-nowrap rounded-full bg-brand px-4 py-2 font-display text-sm font-semibold uppercase tracking-wider text-white transition-colors hover:bg-brand-600 sm:inline-block"
          >
            Book a court
          </Link>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
            className="rounded-md p-2 text-white hover:bg-white/10 xl:hidden"
          >
            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
          </>
        )}
      </div>
    </header>

      <div
        id="mobile-nav"
        hidden={!open || adminArea}
        className="fixed inset-x-0 top-16 bottom-0 z-40 overflow-y-auto border-t border-line bg-ink xl:hidden"
      >
        <nav aria-label="Mobile" className="container-x py-6">
          <ul className="flex flex-col">
            {site.nav.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  className={`flex items-center justify-between border-b border-line py-4 font-display text-2xl uppercase tracking-wide ${
                    isActive(item.href) ? "text-brand-300" : "text-white"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href="/app"
            className="hide-in-app mt-6 flex items-center justify-between rounded-2xl border border-line bg-ink-2 px-5 py-4 text-zinc-200"
          >
            <span>
              <span className="block font-display text-lg uppercase tracking-wide text-white">Get the app</span>
              <span className="text-sm text-zinc-400">Add Brisbane Badminton to your home screen</span>
            </span>
            <span aria-hidden="true" className="text-brand-300">→</span>
          </Link>
          <Link
            href={account.href}
            className="mt-8 block rounded-full border border-white/25 py-3 text-center font-display text-lg uppercase tracking-wider text-white"
          >
            {account.label}
          </Link>
          <Link
            href={site.links.bookCourt}
            className="mt-3 block rounded-full bg-brand py-3 text-center font-display text-lg font-semibold uppercase tracking-wider text-white"
          >
            Book a court
          </Link>
        </nav>
      </div>
    </>
  );
}
