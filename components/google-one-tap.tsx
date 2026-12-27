"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: Record<string, unknown>) => void;
          prompt: () => void;
        };
      };
    };
  }
}

const GOOGLE_CLIENT_ID =
  process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
  "614205337833-poad87c219l5eeg1jbtphjcirbpgnihh.apps.googleusercontent.com";

async function generateNonce(): Promise<[string, string]> {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
  const encoder = new TextEncoder();
  const encodedNonce = encoder.encode(nonce);
  const hashBuffer = await crypto.subtle.digest("SHA-256", encodedNonce);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashedNonce = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  return [nonce, hashedNonce];
}

export function GoogleOneTap() {
  const pathname = usePathname();
  const [shouldShow, setShouldShow] = useState(false);
  const initializedRef = useRef(false);

  const isEligiblePath =
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/clinics";

  useEffect(() => {
    if (!isEligiblePath || !GOOGLE_CLIENT_ID) {
      queueMicrotask(() => setShouldShow(false));
      return;
    }

    let active = true;
    const supabase = createClient();
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      if (!session) {
        setShouldShow(true);
      }
    });
    return () => {
      active = false;
    };
  }, [isEligiblePath]);

  async function initOneTap() {
    if (initializedRef.current || !window.google?.accounts?.id || !GOOGLE_CLIENT_ID) return;
    initializedRef.current = true;

    try {
      const [rawNonce, hashedNonce] = await generateNonce();
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        nonce: hashedNonce,
        use_fedcm_for_prompt: true,
        callback: async (response: { credential?: string }) => {
          if (!response.credential) return;
          const supabase = createClient();
          const { error } = await supabase.auth.signInWithIdToken({
            provider: "google",
            token: response.credential,
            nonce: rawNonce,
          });
          if (!error) {
            const nextParam = new URLSearchParams(window.location.search).get("next");
            window.location.assign(nextParam || "/app");
          }
        },
      });
      window.google.accounts.id.prompt();
    } catch {
      // Ignore One Tap prompt suppression or network errors silently
    }
  }

  useEffect(() => {
    if (shouldShow && window.google?.accounts?.id) {
      void initOneTap();
    }
  }, [shouldShow]);

  if (!shouldShow) return null;

  return (
    <Script
      src="https://accounts.google.com/gsi/client"
      strategy="afterInteractive"
      onLoad={() => {
        void initOneTap();
      }}
    />
  );
}
