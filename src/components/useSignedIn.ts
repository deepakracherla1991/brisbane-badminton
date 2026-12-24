"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

/**
 * Whether someone is signed in to the member portal, read from the browser's session.
 * Undefined until first checked, so the header doesn't flash the wrong button.
 */
export function useSignedIn(pathname: string) {
  const [signedIn, setSignedIn] = useState<boolean | undefined>(isSupabaseConfigured ? undefined : false);
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const supabase = createClient();
    let live = true;
    supabase.auth.getSession().then(({ data }) => live && setSignedIn(!!data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setSignedIn(!!session));
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  // Checked again on every page change: signing in or out happens on the server.
  }, [pathname]);
  return signedIn;
}
