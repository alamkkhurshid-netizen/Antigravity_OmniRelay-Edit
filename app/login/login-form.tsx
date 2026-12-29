"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { CheckCircle2 } from "lucide-react";

function LoginFormInner() {
  const searchParams = useSearchParams();
  const urlModeParam = searchParams.get("mode");
  const urlMode: "signin" | "signup" | "forgot" =
    urlModeParam === "signup" ? "signup" : urlModeParam === "forgot" ? "forgot" : "signin";
  const [modeState, setModeState] = useState<{
    mode: "signin" | "signup" | "forgot";
    urlParam: string | null;
  }>({ mode: urlMode, urlParam: urlModeParam });
  const mode = modeState.urlParam === urlModeParam ? modeState.mode : urlMode;
  const setMode = (next: "signin" | "signup" | "forgot") =>
    setModeState({ mode: next, urlParam: urlModeParam });

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [otpStep, setOtpStep] = useState<{
    mode: "signup" | "forgot";
    challengeId: string;
    maskedPhone: string;
  } | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const urlErrorParam = searchParams.get("error");
  const [message, setMessage] = useState(urlErrorParam || "");
  const [successNotice, setSuccessNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const showGoogleAuth = process.env.NEXT_PUBLIC_ENABLE_GOOGLE_AUTH === "true" || process.env.NODE_ENV === "test";

  const planParam = searchParams.get("plan");
  const geoParam = searchParams.get("geo");
  const branchesParam = searchParams.get("branches");
  const trialParam = searchParams.get("trial");
  const onboardingParams = new URLSearchParams();
  if (planParam) onboardingParams.set("plan", planParam);
  if (geoParam) onboardingParams.set("geo", geoParam);
  if (branchesParam) onboardingParams.set("branches", branchesParam);
  if (trialParam) onboardingParams.set("trial", trialParam);
  const onboardingQuery = onboardingParams.toString();

  const safeNext = (raw: string | null | undefined, fallback = "/app"): string => {
    const val = String(raw || "").trim();
    if (!val.startsWith("/") || val.startsWith("//") || val.startsWith("/\\") || /[\r\n\0]/.test(val)) {
      return fallback;
    }
    return val;
  };

  const nextParam = safeNext(searchParams.get("next"), "");
  const onboardingUrl = nextParam.startsWith("/onboarding")
    ? nextParam
    : onboardingQuery
      ? `/onboarding?${onboardingQuery}`
      : "/onboarding";

  useEffect(() => {
    // If redirected with an access token in the hash, establish session and redirect
    if (typeof window !== "undefined" && window.location.hash.includes("access_token")) {
      const supabase = createClient();
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session) {
          const nextUrl = safeNext(new URLSearchParams(window.location.search).get("next"), "/app/integrations");
          window.location.assign(nextUrl);
        }
      });
    }
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    setSuccessNotice("");

    try {
      const supabase = createClient();
      if (mode === "forgot") {
        if (!otpStep || otpStep.mode !== "forgot") {
          const reqRes = await fetch("/api/auth/whatsapp-otp", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "request_forgot_otp",
              email: email.trim(),
              company_website: honeypot,
            }),
          });
          const reqJson = (await reqRes.json().catch(() => ({}))) as {
            ok?: boolean;
            challengeId?: string;
            maskedPhone?: string;
            error?: string;
          };
          if (!reqRes.ok || !reqJson.challengeId) {
            setMessage(reqJson.error || "Unable to send WhatsApp verification code.");
          } else {
            setOtpCode("");
            setOtpStep({
              mode: "forgot",
              challengeId: reqJson.challengeId,
              maskedPhone: reqJson.maskedPhone || "your WhatsApp",
            });
          }
        } else {
          const verRes = await fetch("/api/auth/whatsapp-otp", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "verify_forgot_otp",
              email: email.trim(),
              challengeId: otpStep.challengeId,
              otp: otpCode.trim(),
              company_website: honeypot,
            }),
          });
          const verJson = (await verRes.json().catch(() => ({}))) as { ok?: boolean; error?: string };
          if (!verRes.ok || !verJson.ok) {
            setMessage(verJson.error || "Invalid WhatsApp OTP.");
          } else {
            setOtpStep(null);
            setOtpCode("");
            setSuccessNotice(
              `WhatsApp verified! Password reset link sent to ${email.trim()}. Check your inbox (and spam folder) to set a new password.`
            );
          }
        }
      } else if (mode === "signup") {
        if (password.length < 6) {
          setMessage("Password must be at least 6 characters.");
          setBusy(false);
          return;
        }
        const cleanPhone = phone.replace(/\D/g, "");
        if (cleanPhone.length < 10) {
          setMessage("Enter a valid 10-digit WhatsApp mobile number.");
          setBusy(false);
          return;
        }

        if (!otpStep || otpStep.mode !== "signup") {
          const reqRes = await fetch("/api/auth/whatsapp-otp", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "request_signup_otp",
              email: email.trim(),
              phone: cleanPhone,
              company_website: honeypot,
            }),
          });
          const reqJson = (await reqRes.json().catch(() => ({}))) as {
            ok?: boolean;
            challengeId?: string;
            maskedPhone?: string;
            error?: string;
          };
          if (!reqRes.ok || !reqJson.challengeId) {
            setMessage(reqJson.error || "Could not send WhatsApp verification code.");
          } else {
            setOtpCode("");
            setOtpStep({
              mode: "signup",
              challengeId: reqJson.challengeId,
              maskedPhone: reqJson.maskedPhone || cleanPhone,
            });
          }
        } else {
          const verRes = await fetch("/api/auth/whatsapp-otp", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "verify_signup_otp",
              email: email.trim(),
              phone: cleanPhone,
              challengeId: otpStep.challengeId,
              otp: otpCode.trim(),
              company_website: honeypot,
            }),
          });
          const verJson = (await verRes.json().catch(() => ({}))) as {
            ok?: boolean;
            verificationToken?: string;
            error?: string;
          };
          if (!verRes.ok || !verJson.verificationToken) {
            setMessage(verJson.error || "Incorrect WhatsApp OTP.");
          } else {
            const compRes = await fetch("/api/auth/whatsapp-otp", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "complete_signup",
                email: email.trim(),
                password,
                phone: cleanPhone,
                website: website.trim() || null,
                next: onboardingUrl,
                challengeId: otpStep.challengeId,
                verificationToken: verJson.verificationToken,
                company_website: honeypot,
              }),
            });
            const compJson = (await compRes.json().catch(() => ({}))) as {
              ok?: boolean;
              access_token?: string | null;
              refresh_token?: string | null;
              needsEmailConfirmation?: boolean;
              error?: string;
            };
            if (!compRes.ok || !compJson.ok) {
              setMessage(compJson.error || "Unable to complete workspace signup.");
            } else if (compJson.access_token && compJson.refresh_token) {
              await supabase.auth.setSession({
                access_token: compJson.access_token,
                refresh_token: compJson.refresh_token,
              });
              window.location.assign(onboardingUrl);
            } else {
              setOtpStep(null);
              setOtpCode("");
              setSuccessNotice(
                `WhatsApp verified & workspace created! We've sent a confirmation link to ${email.trim()}. Please check your inbox to activate.`
              );
            }
          }
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (!error) {
          const fallbackTarget = planParam ? onboardingUrl : "/app";
          const nextUrl = safeNext(searchParams.get("next"), fallbackTarget);
          window.location.assign(nextUrl);
        } else {
          setMessage(error.message);
        }
      }
    } catch {
      setMessage("Authentication is temporarily unavailable. Please refresh and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function googleSignIn() {
    setBusy(true);
    setMessage("");
    setSuccessNotice("");
    try {
      const supabase = createClient();
      const nextTarget =
        mode === "signup" || planParam || nextParam.startsWith("/onboarding")
          ? onboardingUrl
          : safeNext(searchParams.get("next"), "/app");
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextTarget)}`,
        },
      });
      if (error) setMessage(error.message);
    } catch {
      setMessage("Google sign-in is temporarily unavailable. Please refresh and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-gray-200/90 bg-white p-5 sm:p-6 shadow-lg shadow-gray-200/50">
      {/* Mode Toggle Tabs */}
      <div className="flex rounded-xl bg-gray-100 p-1 mb-4 border border-gray-200/70">
        <button
          type="button"
          onClick={() => { setMode("signin"); setOtpStep(null); setOtpCode(""); setMessage(""); setSuccessNotice(""); }}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
            mode === "signin"
              ? "bg-white text-gray-950 shadow-xs"
              : "text-gray-600 hover:text-gray-950"
          }`}
        >
          Sign in
        </button>
        <button
          type="button"
          onClick={() => { setMode("signup"); setOtpStep(null); setOtpCode(""); setMessage(""); setSuccessNotice(""); }}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
            mode === "signup"
              ? "bg-white text-gray-950 shadow-xs"
              : "text-gray-600 hover:text-gray-950"
          }`}
        >
          Create account
        </button>
      </div>

      <span className="text-[11px] font-semibold tracking-[0.14em] text-[#0F766E] uppercase mb-2 block">
        {mode === "signup" ? "New Clinic Setup" : mode === "forgot" ? "Password Recovery" : "Welcome Back"}
      </span>
      <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-gray-950 mb-2">
        {mode === "signup" ? "Create your workspace" : mode === "forgot" ? "Reset your password" : "Sign in to your workspace"}
      </h2>
      <p className="text-xs sm:text-sm leading-relaxed text-gray-600 mb-4">
        {mode === "signup"
          ? "Start recovering missed calls, confirming OPD slots, and verifying your active WhatsApp workspace."
          : mode === "forgot"
          ? "Step 1: Verify your registered WhatsApp number via 6-digit OTP before receiving a reset link."
          : "Use your work account to open your clinic workspace."}
      </p>

      {successNotice ? (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-5 mb-6 text-emerald-900">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="size-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <b className="block text-sm font-semibold mb-1">Check your email</b>
              <p className="text-xs leading-relaxed text-emerald-700">{successNotice}</p>
            </div>
          </div>
        </div>
      ) : (
        <>
          {showGoogleAuth && mode !== "forgot" && (
            <>
              <button
                onClick={googleSignIn}
                disabled={busy}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300 disabled:opacity-50 transition-all shadow-sm"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/google-g.png" alt="" className="w-5 h-5 object-contain" aria-hidden="true" />
                {mode === "signup" ? "Sign up with Google" : "Continue with Google"}
              </button>

              <div className="my-4 flex items-center gap-4 text-xs font-medium text-slate-400 uppercase tracking-widest before:h-px before:flex-1 before:bg-slate-100 after:h-px after:flex-1 after:bg-slate-100">
                or
              </div>
            </>
          )}

          <form className="grid gap-3" onSubmit={handleSubmit}>
            <div className="grid gap-1 text-sm font-semibold text-slate-700">
              <label htmlFor="email">Work email</label>
              <input
                id="email"
                className="min-h-[42px] rounded-xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10 transition-all text-gray-950 placeholder:text-gray-400"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                required
              />
            </div>

            {mode !== "forgot" && (
              <div className="grid gap-1.5 text-sm font-semibold text-gray-800">
                <div className="flex items-center justify-between">
                  <label htmlFor="password">Password</label>
                  {mode === "signin" && (
                    <button
                      type="button"
                      onClick={() => { setMode("forgot"); setOtpStep(null); setOtpCode(""); setMessage(""); setSuccessNotice(""); }}
                      className="text-xs font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  id="password"
                  className="min-h-[42px] rounded-xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10 transition-all text-gray-950 placeholder:text-gray-400"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "signup" ? "Minimum 6 characters" : "••••••••"}
                  required
                />
              </div>
            )}

            {mode === "signup" && (
              <>
                <div className="grid gap-1.5 text-sm font-semibold text-gray-800">
                  <label htmlFor="mobile">Mobile</label>
                  <div className="flex min-h-[46px] overflow-hidden rounded-xl border border-gray-200 bg-white focus-within:border-[#0F766E] focus-within:ring-4 focus-within:ring-[#0F766E]/10 transition-all">
                    <span className="flex items-center border-r border-gray-200 bg-gray-50 px-3 text-sm font-semibold text-gray-700">
                      +91
                    </span>
                    <input
                      id="mobile"
                      className="w-full px-3 text-sm outline-none text-gray-950 placeholder:text-gray-400"
                      type="tel"
                      inputMode="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Enter your 10 digit mobile number"
                      required
                    />
                  </div>
                </div>

                <div className="grid gap-1.5 text-sm font-semibold text-gray-800">
                  <label htmlFor="website">Website URL <span className="font-normal text-gray-400">(optional)</span></label>
                  <input
                    id="website"
                    className="min-h-[46px] rounded-xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10 transition-all text-gray-950 placeholder:text-gray-400"
                    type="url"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://yourclinic.com"
                  />
                </div>
              </>
            )}

            <input
              type="text"
              name="company_website"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              className="hidden"
              aria-hidden="true"
            />

            {otpStep && otpStep.mode === mode && (
              <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-teal-950">
                    WhatsApp OTP sent to {otpStep.maskedPhone}
                  </span>
                  <button
                    type="button"
                    onClick={() => { setOtpStep(null); setOtpCode(""); setMessage(""); }}
                    className="text-[11px] font-semibold text-[#0F766E] hover:underline cursor-pointer"
                  >
                    Change
                  </button>
                </div>
                <input
                  id="whatsapp-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="Enter 6-digit WhatsApp OTP"
                  className="min-h-[44px] w-full rounded-xl border border-teal-300 bg-white px-4 text-center text-base font-bold tracking-[0.25em] text-slate-900 outline-none focus:border-[#0F766E]"
                  required
                />
              </div>
            )}

            <button
              className="mt-2 inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#4F46E5] hover:bg-[#4338CA] px-5 text-sm font-semibold text-white disabled:opacity-50 transition-all shadow-md shadow-indigo-500/20 cursor-pointer"
              disabled={busy || Boolean(otpStep && otpStep.mode === mode && otpCode.trim().length !== 6)}
            >
              {busy
                ? "Please wait…"
                : otpStep && otpStep.mode === mode
                  ? mode === "signup"
                    ? "Verify WhatsApp & Create Workspace"
                    : "Verify WhatsApp & Send Reset Link"
                  : mode === "signup"
                    ? "Send WhatsApp OTP & Continue"
                    : mode === "forgot"
                      ? "Step 1: Send WhatsApp OTP"
                      : "Sign in"}
            </button>
          </form>
        </>
      )}

      {message && (
        <div className="mt-6 rounded-xl bg-rose-50 border border-rose-200 p-4" role="status">
          <p className="text-sm text-rose-800 font-medium">{message}</p>
        </div>
      )}

      <div className="mt-4 text-center">
        {mode === "signin" ? (
          <p className="text-xs text-gray-600">
            Don&apos;t have a workspace yet?{" "}
            <button
              type="button"
              onClick={() => { setMode("signup"); setOtpStep(null); setOtpCode(""); setMessage(""); setSuccessNotice(""); }}
              className="font-semibold text-[#4F46E5] hover:underline cursor-pointer"
            >
              Create account
            </button>
          </p>
        ) : (
          <p className="text-xs text-gray-600">
            Already have a workspace?{" "}
            <button
              type="button"
              onClick={() => { setMode("signin"); setOtpStep(null); setOtpCode(""); setMessage(""); setSuccessNotice(""); }}
              className="font-semibold text-[#4F46E5] hover:underline cursor-pointer"
            >
              Sign in
            </button>
          </p>
        )}
      </div>

      <p className="mt-4 text-xs leading-relaxed text-slate-400 text-center">
        Need to switch accounts?{" "}
        <button
          type="button"
          onClick={async () => {
            const supabase = createClient();
            await supabase.auth.signOut();
            setSuccessNotice("Signed out of previous session. You can sign in or create a new workspace below.");
          }}
          className="font-semibold text-slate-600 hover:text-slate-900 underline underline-offset-2 cursor-pointer"
        >
          Sign out current session
        </button>
      </p>

      <p className="mt-3 text-xs leading-relaxed text-slate-400 text-center">
        By continuing, you agree to Synthycon&apos;s{" "}
        <a href="/terms" className="hover:text-slate-600 underline underline-offset-2">
          Terms
        </a>{" "}
        and{" "}
        <a href="/privacy" className="hover:text-slate-600 underline underline-offset-2">
          Privacy Policy
        </a>
        .
      </p>
    </div>
  );
}

export function LoginForm() {
  return (
    <Suspense fallback={<div className="w-full max-w-md p-8 text-center text-sm text-slate-400">Loading...</div>}>
      <LoginFormInner />
    </Suspense>
  );
}
