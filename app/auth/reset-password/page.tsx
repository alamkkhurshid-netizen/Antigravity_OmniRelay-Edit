"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const supabase = createClient();
      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) {
        setError(updateErr.message);
      } else {
        setDone(true);
        setTimeout(() => {
          window.location.assign("/app");
        }, 1200);
      }
    } catch {
      setError("Unable to update password. Please request a new reset link.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-6 font-sans">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <Link href="/" className="mb-6 inline-block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logos/synthycon-logo.svg" alt="Synthycon" className="h-9 w-auto" />
        </Link>

        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Set new password</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Choose a strong password for your Synthycon workspace.
        </p>

        {done ? (
          <div className="mt-6 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />
            <span>Password updated! Redirecting to your workspace…</span>
          </div>
        ) : (
          <form className="mt-6 grid gap-4" onSubmit={handleSubmit}>
            <div className="grid gap-1.5 text-sm font-semibold text-slate-700">
              <label htmlFor="new-password">New password</label>
              <input
                id="new-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="min-h-[48px] rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-[#18bfc5]"
                required
              />
            </div>

            <div className="grid gap-1.5 text-sm font-semibold text-slate-700">
              <label htmlFor="confirm-password">Confirm password</label>
              <input
                id="confirm-password"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Re-enter password"
                className="min-h-[48px] rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-[#18bfc5]"
                required
              />
            </div>

            {error && (
              <p className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">{error}</p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="mt-1 inline-flex min-h-[48px] items-center justify-center rounded-xl bg-gradient-to-r from-[#087fb9] to-[#18bfc5] px-4 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {busy ? "Updating…" : "Update password"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
