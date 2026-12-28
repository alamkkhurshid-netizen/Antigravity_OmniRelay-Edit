"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { HeartPulse, ShieldCheck } from "lucide-react";

export function ShortLinkClient({ shortCode }: { shortCode: string }) {
  const router = useRouter();
  const submittedRef = useRef(false);
  const [status, setStatus] = useState<"loading" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState("");

  async function openCard() {
    setStatus("loading");
    setErrorMsg("");
    try {
      const res = await fetch("/api/patient/short-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shortCode }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        requiresOtp?: boolean;
        redirectTo?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setStatus("error");
        setErrorMsg(data.error || "This link is invalid or expired.");
        return;
      }
      if (data.requiresOtp) {
        router.replace("/patient");
        return;
      }
      router.replace(data.redirectTo || "/patient");
    } catch {
      setStatus("error");
      setErrorMsg("Could not reach Synthycon right now. Tap Open Booking Card to retry.");
    }
  }

  useEffect(() => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    void openCard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shortCode]);

  return (
    <main className="min-h-screen grid place-items-center bg-[#F6FAFA] p-6">
      <div className="w-full max-w-sm rounded-3xl border border-[#E8F3F1] bg-white p-7 text-center shadow-sm space-y-4">
        <div className="size-12 rounded-2xl bg-[#E8F3F1] text-[#199A8E] grid place-items-center mx-auto">
          <HeartPulse className="size-6" />
        </div>
        <h1 className="text-base font-bold text-[#101623]">Synthycon Care Pass</h1>
        {status === "loading" ? (
          <p className="text-xs text-[#555555]">Opening your secure booking card…</p>
        ) : (
          <p className="text-xs text-red-600">{errorMsg}</p>
        )}
        <button
          type="button"
          onClick={openCard}
          className="w-full h-11 rounded-full bg-[#199A8E] hover:bg-[#148278] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <ShieldCheck className="size-4" />
          Open Booking Card
        </button>
      </div>
    </main>
  );
}
