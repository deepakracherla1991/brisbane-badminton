"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Logo } from "@/components/Logo";

/** Show the overlay only if the next page hasn't appeared within this time, so fast loads don't flash. */
const SHOW_AFTER_MS = 300;
const SLOW_AFTER_MS = 6000;
const GIVE_UP_AFTER_MS = 25000;

function Loader() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [state, setState] = useState<"idle" | "loading" | "slow">("idle");
  const timers = useRef<number[]>([]);
  // The page that is on screen now, and the one a click or Back/Forward is heading to.
  const rendered = useRef("");
  const target = useRef("");

  const stop = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    setState("idle");
  };

  // The new page has rendered. (Compare the query as text: the searchParams object can change on every render.)
  const query = searchParams.toString();
  useEffect(() => {
    rendered.current = decodeURI(pathname) + (query ? `?${query}` : "");
    stop();
  }, [pathname, query]);

  useEffect(() => {
    // Back/Forward often shows the page straight from memory, before these timers run: only show the card
    // (and keep it up) while the page being opened still isn't the one on screen.
    const waiting = () => target.current !== rendered.current;
    const start = (to: URL) => {
      stop();
      const q = new URLSearchParams(to.search).toString();
      target.current = decodeURI(to.pathname) + (q ? `?${q}` : "");
      timers.current = [
        window.setTimeout(() => waiting() && setState("loading"), SHOW_AFTER_MS),
        window.setTimeout(() => (waiting() ? setState("slow") : stop()), SLOW_AFTER_MS),
        window.setTimeout(stop, GIVE_UP_AFTER_MS),
      ];
    };
    const onPopState = () => start(new URL(location.href));

    const onClick = (e: MouseEvent) => {
      // Runs in the capture phase, before Next.js links take over the click.
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || !a.href || a.hasAttribute("download") || (a.target && a.target !== "_self")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || !/^https?:$/.test(url.protocol)) return;
      // Same page (or only a #section on it): nothing to load.
      if (url.pathname === location.pathname && url.search === location.search) return;
      start(url);
    };

    // Makes :active (the pressed look) work on iPhone and iPad.
    const noop = () => {};
    document.addEventListener("click", onClick, true);
    document.addEventListener("touchstart", noop, { passive: true });
    window.addEventListener("popstate", onPopState);
    // Coming back to a page from the browser's back-forward cache.
    const onShow = (e: PageTransitionEvent) => e.persisted && stop();
    window.addEventListener("pageshow", onShow);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("touchstart", noop);
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("pageshow", onShow);
      stop();
    };
  }, []);

  if (state === "idle") return null;
  return (
    <div role="status" aria-live="polite" className="nav-loader fixed inset-0 z-[90] grid place-items-center bg-[#323233]/45 backdrop-blur-[2px]">
      <div className="theme-dark flex flex-col items-center gap-4 rounded-3xl bg-ink px-10 py-8 shadow-2xl">
        <Logo className="h-8 w-auto" />
        <span className="h-10 w-10 animate-spin rounded-full border-4 border-white/15 border-t-brand" aria-hidden="true" />
        <p className="font-display text-sm font-semibold uppercase tracking-[0.2em] text-white">Loading…</p>
        {state === "slow" && <p className="max-w-[14rem] text-center text-xs text-zinc-400">Slow connection, still loading. Thanks for waiting.</p>}
      </div>
    </div>
  );
}

/** Full-screen "Loading…" card while the next page loads (only shown when it takes a moment). */
export function NavigationLoader() {
  return (
    <Suspense fallback={null}>
      <Loader />
    </Suspense>
  );
}
