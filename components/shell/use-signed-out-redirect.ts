"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { LOGIN_PATH } from "@/lib/navigation";
import { getSupabase } from "@/lib/supabase";

/** Po wylogowaniu – tutaj albo w innej karcie – wraca do ekranu logowania. */
export function useSignedOutRedirect() {
  const router = useRouter();

  useEffect(() => {
    const { data } = getSupabase().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") router.replace(LOGIN_PATH);
    });
    return () => data.subscription.unsubscribe();
  }, [router]);
}
