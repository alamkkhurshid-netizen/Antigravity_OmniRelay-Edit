"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AskCopilotButton } from "@/components/copilot/ask-copilot-button";



type SignupData = {
  phoneNumberId?: string;
  wabaId?: string;
  businessId?: string;
  flowType?: "only_waba" | "new_phone_number" | "existing_phone_number";
};

interface FacebookLoginResponse {
  authResponse?: {
    code?: string;
    accessToken?: string;
    userID?: string;
    expiresIn?: number;
    signedRequest?: string;
  };
  status?: string;
}

interface FacebookSDK {
  init(options: { appId: string; cookie?: boolean; xfbml?: boolean; version: string }): void;
  login(
    callback: (response: FacebookLoginResponse) => void,
    options?: {
      config_id?: string;
      response_type?: string;
      override_default_response_type?: boolean;
      extras?: Record<string, unknown>;
      scope?: string;
    }
  ): void;
}

declare global {
  interface Window {
    FB?: FacebookSDK;
    fbAsyncInit?: () => void;
  }
}

export function WhatsAppConnect({
  appId,
  configurationId,
  connected,
  connectionStatus,
  displayAddress,
  phoneNumberId,
  lastError,
  onboardingMode,
  onConnected,
}: {
  appId: string;
  configurationId?: string;
  connected: boolean;
  connectionStatus?: string;
  displayAddress?: string | null;
  phoneNumberId?: string | null;
  lastError?: string | null;
  onboardingMode?: string | null;
  onConnected?: (info?: { phoneNumber?: string; phoneNumberId?: string; status?: string }) => void;
}) {
  const router = useRouter();
  const signupData = useRef<SignupData>({});
  const metaDialogOpened = useRef(false);
  const dialogWatch = useRef<number | null>(null);
  const [sdkReady, setSdkReady] = useState(false);
  const [state, setState] = useState<"idle" | "starting" | "authorizing" | "provisioning" | "done" | "error">("idle");
  const [message, setMessage] = useState("");
  const [pin, setPin] = useState("");
  const [registering, setRegistering] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(lastError || null);

  function clearDialogWatch() {
    if (dialogWatch.current !== null) {
      window.clearTimeout(dialogWatch.current);
      dialogWatch.current = null;
    }
  }

  useEffect(() => {
    // A Meta SDK login opens a separate secure window.  If the browser never
    // loses focus, report that exact condition instead of leaving the clinic
    // owner in a misleading permanent "Connecting" state.
    const markMetaDialogOpened = () => {
      metaDialogOpened.current = true;
      clearDialogWatch();
    };
    window.addEventListener("blur", markMetaDialogOpened);
    return () => {
      window.removeEventListener("blur", markMetaDialogOpened);
      clearDialogWatch();
    };
  }, []);

  useEffect(() => {
    const allowedOrigins = new Set([
      "https://www.facebook.com",
      "https://web.facebook.com",
      "https://business.facebook.com",
      "https://m.facebook.com",
    ]);
    const finishEvents = new Set([
      "FINISH",
      "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING",
      "FINISH_ONLY_WABA",
    ]);
    const receiveMessage = (event: MessageEvent) => {
      if (!allowedOrigins.has(event.origin)) return;
      let data = event.data;
      if (typeof data === "string") {
        try { data = JSON.parse(data); } catch { return; }
      }
      if (data?.type !== "WA_EMBEDDED_SIGNUP") return;
      if (finishEvents.has(String(data.event || ""))) {
        clearDialogWatch();
        const inferredFlow =
          data.data?.flow_type ||
          (data.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING"
            ? "existing_phone_number"
            : data.event === "FINISH_ONLY_WABA"
            ? "only_waba"
            : undefined);
        signupData.current = {
          phoneNumberId: data.data?.phone_number_id,
          wabaId: data.data?.waba_id,
          businessId: data.data?.business_id,
          flowType: inferredFlow,
        };
      } else if (data.event === "CANCEL") {
        clearDialogWatch();
        setState("idle");
        setMessage("Connection was cancelled. No changes were made.");
      } else if (data.event === "ERROR") {
        clearDialogWatch();
        setState("error");
        setMessage(data.data?.error_message ?? "Meta could not complete the connection.");
      }
    };
    window.addEventListener("message", receiveMessage);
    return () => window.removeEventListener("message", receiveMessage);
  }, []);

  useEffect(() => {
    if (connectionStatus !== "connected" && connectionStatus !== "acceptance_testing") return;
    const interval = window.setInterval(() => {
      router.refresh();
    }, 6000);
    return () => window.clearInterval(interval);
  }, [connectionStatus, router]);

  useEffect(() => {
    if (!appId || !configurationId) return;

    let timeoutTimer: number | null = null;

    const initSdk = () => {
      try {
        window.FB?.init({ appId, cookie: true, xfbml: false, version: "v25.0" });
        setSdkReady(true);
        setState((current) => (current === "error" ? "idle" : current));
        setMessage((current) => (current.includes("Meta SDK") ? "" : current));
      } catch (err) {
        console.error("Meta SDK initialization failed", err);
        setSdkReady(false);
        setState("error");
        setMessage("Meta SDK initialization failed. Please check browser privacy or extension settings.");
      }
    };

    if (window.FB) {
      initSdk();
      return;
    }

    window.fbAsyncInit = () => {
      if (timeoutTimer !== null) {
        window.clearTimeout(timeoutTimer);
        timeoutTimer = null;
      }
      initSdk();
    };

    const existing = document.getElementById("facebook-jssdk") as HTMLScriptElement | null;
    if (existing) {
      if (window.FB) {
        initSdk();
      }
    } else {
      const script = document.createElement("script");
      script.id = "facebook-jssdk";
      script.async = true;
      script.defer = true;
      script.crossOrigin = "anonymous";
      script.src = "https://connect.facebook.net/en_US/sdk.js";

      script.onerror = () => {
        if (timeoutTimer !== null) {
          window.clearTimeout(timeoutTimer);
          timeoutTimer = null;
        }
        setSdkReady(false);
        setState("error");
        setMessage("Failed to load Meta SDK (check network or Content Security Policy).");
      };

      document.body.appendChild(script);
    }

    timeoutTimer = window.setTimeout(() => {
      if (!window.FB) {
        setSdkReady(false);
        setState("error");
        setMessage("Timed out while loading Meta SDK. Please check your network connection or refresh.");
      }
    }, 10000);

    return () => {
      if (timeoutTimer !== null) {
        window.clearTimeout(timeoutTimer);
      }
    };
  }, [appId, configurationId]);

  function retryLoadSdk() {
    setState("idle");
    setMessage("Retrying Meta SDK connection…");
    const existing = document.getElementById("facebook-jssdk");
    if (existing) {
      existing.remove();
    }
    const script = document.createElement("script");
    script.id = "facebook-jssdk";
    script.async = true;
    script.defer = true;
    script.crossOrigin = "anonymous";
    script.src = "https://connect.facebook.net/en_US/sdk.js";
    script.onerror = () => {
      setSdkReady(false);
      setState("error");
      setMessage("Failed to load Meta SDK (check network or Content Security Policy).");
    };
    window.fbAsyncInit = () => {
      try {
        window.FB?.init({ appId, cookie: true, xfbml: false, version: "v25.0" });
        setSdkReady(true);
        setState("idle");
        setMessage("");
      } catch {
        setSdkReady(false);
        setState("error");
        setMessage("Meta SDK initialization failed.");
      }
    };
    document.body.appendChild(script);
  }

  async function completeMetaLogin(response: { authResponse?: { code?: string } }) {
    const code = response.authResponse?.code;
    if (!code) {
      setState("idle");
      setMessage("Meta authorization was not completed.");
      return;
    }

    // Meta sometimes delivers FB.login auth code slightly before the popup's WA_EMBEDDED_SIGNUP
    // postMessage finishes arriving; wait briefly before falling back to backend Graph discovery.
    for (let i = 0; i < 8 && (!signupData.current.wabaId || !signupData.current.phoneNumberId); i++) {
      await new Promise((r) => window.setTimeout(r, 100));
    }

    const ids = signupData.current;
    setState("provisioning");
    setMessage("Securing the connection session…");
    const sessionResponse = await fetch("/api/whatsapp/onboarding-session", { method: "POST" });
    const session = await sessionResponse.json() as { token?: string; error?: string };
    if (!sessionResponse.ok || !session.token) {
      setState("error");
      setMessage(session.error ?? "Could not start the secure connection session.");
      return;
    }
    setMessage("Resolving WhatsApp account details & securing tenant mapping…");
    const finalizeResponse = await fetch("/api/whatsapp/embedded-signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: session.token, code, ...ids }),
    });
    const result = (await finalizeResponse.json().catch(() => ({}))) as {
      error?: string;
      phoneNumber?: string;
      phoneNumberId?: string;
      status?: string;
    };
    if (!finalizeResponse.ok) {
      setState("error");
      setMessage(result.error ?? "WhatsApp connection failed.");
      return;
    }
    setState("done");
    if (result.status === "pending_registration") {
      setMessage(
        `Meta verified ownership of ${result.phoneNumber || "this number"}. Please complete Step 2 below: Enter your 6-digit PIN to register with WhatsApp Cloud API.`
      );
    } else {
      setMessage(`Connected${result.phoneNumber ? `: ${result.phoneNumber}` : ""}.`);
    }
    onConnected?.({
      phoneNumber: result.phoneNumber,
      phoneNumberId: result.phoneNumberId || ids.phoneNumberId,
      status: result.status,
    });
    router.refresh();
  }

  function connect() {
    if (!configurationId || !window.FB) return;
    metaDialogOpened.current = false;
    clearDialogWatch();
    setState("authorizing");
    setMessage("Complete the Meta steps in the secure popup.");
    // FB.login must run synchronously inside the click handler. Meta also
    // requires this callback itself to be a plain function, not async.
    try {
      window.FB.login((response) => {
        clearDialogWatch();
        void completeMetaLogin(response).catch(() => {
          setState("error");
          setMessage("Meta authorization completed, but Synthycon could not finish the secure connection. No WhatsApp account was changed.");
        });
      }, {
        config_id: configurationId,
        response_type: "code",
        override_default_response_type: true,
        extras: { setup: {}, featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3" },
      });
      dialogWatch.current = window.setTimeout(() => {
        if (metaDialogOpened.current) return;
        setState("error");
        setMessage("Meta did not open its secure connection window. No WhatsApp account was changed. This points to the Meta Embedded Signup configuration, not your clinic setup.");
      }, 5000);
    } catch (error) {
      // Meta throws synchronously for launch/configuration failures. Its
      // message contains no credential, but is the one actionable signal the
      // clinic owner needs when the dialog never gets a chance to open.
      const detail = error instanceof Error && error.message
        ? error.message.replace(/[\r\n]+/g, " ").slice(0, 220)
        : "Unknown Meta SDK error";
      console.error("Meta Embedded Signup launch failed", error);
      setState("error");
      setMessage(`Meta could not start the secure connection window: ${detail}. No WhatsApp account was changed.`);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(pin)) {
      setRegisterError("Two-step verification PIN must be exactly 6 numeric digits.");
      return;
    }
    setRegistering(true);
    setRegisterError(null);
    try {
      const res = await fetch("/api/whatsapp/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin, phoneNumberId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !data.success) {
        setRegisterError(data.error || data.message || "Registration failed. Please verify your PIN and try again.");
      } else {
        onConnected?.({ status: "connected" });
        router.refresh();
      }
    } catch {
      setRegisterError("Network error completing registration. Please retry.");
    } finally {
      setRegistering(false);
      setPin("");
    }
  }

  if (connectionStatus === "pending_registration") {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 shadow-2xs">
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-800">ACTION REQUIRED · OWNER ONLY</span>
          <b className="text-sm font-bold text-slate-900">Complete WhatsApp Registration: {displayAddress || phoneNumberId || "New Phone Number"}</b>
          <small className="text-xs font-medium text-slate-700">
            Meta Embedded Signup verified ownership of this number. To activate the Cloud API, enter your chosen 6-digit two-step verification PIN.
          </small>
          {registerError && (
            <p className="mt-2 rounded-md bg-rose-100 border border-rose-200 p-2 text-xs font-semibold text-rose-800">
              {registerError}
            </p>
          )}
        </div>
        <form onSubmit={handleRegister} className="mt-3 flex flex-wrap items-center gap-2.5">
          <input
            type="password"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            placeholder="6-digit PIN"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
            disabled={registering}
            className="w-36 rounded-lg border border-slate-300 bg-white px-3 py-2 text-center text-lg font-bold tracking-widest text-slate-900 shadow-2xs outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
            required
            autoComplete="new-password"
          />
          <button
            type="submit"
            disabled={registering || pin.length !== 6}
            className="inline-flex h-9 items-center justify-center rounded-lg bg-slate-900 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800 disabled:opacity-40"
          >
            {registering ? "Registering with Meta…" : "Complete Registration"}
          </button>
        </form>
      </div>
    );
  }

  if (connectionStatus === "connected" || connectionStatus === "acceptance_testing") {
    const rawDigits = (displayAddress || "").replace(/\D/g, "");
    const waLink = rawDigits.length >= 10 ? `https://wa.me/${rawDigits}?text=Hi` : null;

    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">CONNECTED · AWAITING INBOUND TEST MESSAGE</span>
          <b className="mt-0.5 block text-sm font-bold text-slate-900">{displayAddress || phoneNumberId || "WhatsApp Business"}</b>
          <small className="mt-0.5 block text-xs font-medium text-slate-700">
            Meta registration completed with status CONNECTED. Send a signed test message from WhatsApp to complete acceptance testing and mark this channel LIVE.
          </small>
          {waLink && (
            <div className="mt-2.5 flex flex-wrap items-center gap-3">
              <a
                href={waLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#25D366] px-3.5 text-xs font-bold text-slate-950 shadow-xs transition hover:opacity-90"
              >
                Send &quot;Hi&quot; on WhatsApp ↗
              </a>
              <span className="text-xs font-medium text-slate-600">
                Auto-refreshes to LIVE upon receipt
              </span>
            </div>
          )}
          <p className="mt-2 text-xs font-medium text-emerald-800">
            Inbound webhook verifies tenant routing and automatically promotes status to live.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <AskCopilotButton
            payload={{
              title: "WhatsApp channel is connected but not live",
              message: "Meta registration completed with status CONNECTED and is waiting for an inbound test message.",
              sourcePage: "/app/integrations",
              alertCode: "whatsapp_not_live",
              errorCode: "whatsapp_not_live",
              eventSource: "whatsapp_connection",
              destinationHref: "/app/integrations",
            }}
          />
          <span className="inline-flex shrink-0 items-center rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white shadow-2xs">CONNECTED</span>
        </div>
      </div>
    );
  }

  if (connected) {
    const coexistence = onboardingMode === "existing_phone_number";
    return (
      <div className="rounded-xl border border-teal-200/80 bg-teal-50/40 p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-teal-800">CONNECTED NUMBER</span>
          <b className="mt-0.5 block text-sm font-bold text-slate-900">{displayAddress || "WhatsApp Business"}</b>
          <small className="mt-0.5 block text-xs font-medium text-slate-700">{coexistence ? "Coexistence active: WhatsApp Business app and Synthycon inbox can work with this number." : "Cloud API active: webhooks and tenant routing are ready."}</small>
          <p className="mt-1 text-xs font-medium text-slate-600">This connection is tenant-scoped. Only the workspace owner can change it. Disconnecting an existing Business app number requires a guided support action so the clinic does not lose service.</p>
        </div>
        <span className="inline-flex shrink-0 items-center rounded-md bg-teal-600 px-2.5 py-1 text-xs font-bold text-white shadow-2xs">{coexistence ? "COEXISTENCE" : "LIVE"}</span>
      </div>
    );
  }
  if (!appId || !configurationId) {
    const missingLabel = !appId && !configurationId
      ? "Meta App ID & Configuration ID required"
      : !appId
      ? "Meta App ID required"
      : "Meta Configuration ID required";
    const missingDetail = !appId && !configurationId
      ? "Neither META_APP_ID nor META_EMBEDDED_SIGNUP_CONFIG_ID is configured in the environment. Self-service WhatsApp connection is unavailable until both are set."
      : !appId
      ? "META_APP_ID environment variable is missing on the server. Please configure it to enable Meta Embedded Signup."
      : "META_EMBEDDED_SIGNUP_CONFIG_ID environment variable is missing on the server. Please configure it to enable Meta Embedded Signup.";
    return (
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700">EMBEDDED SIGNUP + COEXISTENCE</span>
          <b className="mt-0.5 block text-sm font-bold text-slate-900">{missingLabel}</b>
          <small className="mt-0.5 block text-xs font-medium text-slate-600">{missingDetail}</small>
        </div>
        <button className="inline-flex h-9 items-center justify-center rounded-lg bg-slate-200 px-4 text-xs font-semibold text-slate-500 cursor-not-allowed shrink-0" disabled>Connect WhatsApp</button>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div className="max-w-2xl">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-700">SELF-SERVICE CONNECTION</span>
        <b className="mt-0.5 block text-sm font-bold text-slate-900">Connect WhatsApp Business</b>
        <small className="mt-0.5 block text-xs font-medium text-slate-600 leading-normal">
          Recommended: keep the existing WhatsApp Business app through Meta Coexistence. Meta will show the eligible connection choices and the business owner grants permission directly.
        </small>
        {message && (
          <p className={`mt-2 rounded-md p-2 text-xs font-semibold ${
            state === "error" ? "bg-rose-50 border border-rose-200 text-rose-800" : "bg-teal-50 border border-teal-200 text-teal-800"
          }`}>
            {message}
          </p>
        )}
      </div>
      <button
        onClick={!sdkReady && state === "error" ? retryLoadSdk : connect}
        disabled={(!sdkReady && state !== "error") || !["idle", "error"].includes(state)}
        className="inline-flex h-9 items-center justify-center rounded-lg bg-slate-900 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800 disabled:opacity-40 shrink-0"
      >
        {!sdkReady && state === "error"
          ? "Retry Meta SDK"
          : state === "idle" || state === "error"
          ? "Connect with Meta"
          : "Connecting…"}
      </button>
    </div>
  );
}
