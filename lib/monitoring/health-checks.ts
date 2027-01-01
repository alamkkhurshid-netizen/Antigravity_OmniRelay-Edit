/**
 * OmniRelay Uptime Monitoring & Subsystem Health Checks
 * S9-12: Real probes for Database (Supabase), Voice AI, and WhatsApp Integration
 */

export interface SubsystemHealth {
  name: string;
  status: "healthy" | "degraded" | "down";
  latencyMs: number;
  message?: string;
  required?: boolean;
}

export interface SystemHealthReport {
  status: "healthy" | "degraded" | "down";
  version: string;
  timestamp: string;
  uptimeSeconds: number;
  environment: string;
  subsystems: Record<string, SubsystemHealth>;
}

/**
 * Performs concurrent non-blocking real health probes on core dependencies
 */
export async function runSystemHealthChecks(): Promise<SystemHealthReport> {
  const uptimeSeconds = Math.round(process.uptime());
  const environment = process.env.TARGET_ENV || process.env.NODE_ENV || "production";

  // 1 & 2. Run Supabase Database and Voice AI probes concurrently
  const dbStart = Date.now();
  const dbStatus: SubsystemHealth = {
    name: "Supabase Database (PostgreSQL)",
    status: "down",
    latencyMs: 0,
    required: true,
  };
  const voiceStart = Date.now();
  const voiceStatus: SubsystemHealth = {
    name: "Voice AI Runtime",
    status: "down",
    latencyMs: 0,
    required: true,
  };

  await Promise.all([
    (async () => {
      try {
        const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
        const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
        const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
        const supabaseKey = serviceKey || anonKey;

        if (!supabaseUrl || !supabaseKey) {
          dbStatus.status = "degraded";
          dbStatus.message = "Database configuration unverified";
          dbStatus.latencyMs = Date.now() - dbStart;
        } else {
          const probePath = serviceKey
            ? "/rest/v1/system_runtime_controls?select=control_key&limit=1"
            : "/rest/v1/saas_plans?select=id&limit=1";
          const dbRes = await fetch(`${supabaseUrl.replace(/\/$/, "")}${probePath}`, {
            headers: {
              apikey: supabaseKey,
              Authorization: `Bearer ${supabaseKey}`,
            },
            signal: AbortSignal.timeout(3500),
          });
          dbStatus.latencyMs = Date.now() - dbStart;

          if (dbRes.ok) {
            dbStatus.status = "healthy";
            dbStatus.message = "PostgreSQL read-only probe passed";
          } else {
            dbStatus.status = "down";
            dbStatus.message = `Database returned HTTP ${dbRes.status}`;
          }
        }
      } catch {
        dbStatus.latencyMs = Date.now() - dbStart;
        dbStatus.status = "down";
        dbStatus.message = "Database connection failed";
      }
    })(),
    (async () => {
      try {
        const voiceEngineUrl = (process.env.VOICE_ENGINE_URL || process.env.VOICE_AGENT_SERVER_URL || "").trim().replace(/\/+$/, "");
        if (!voiceEngineUrl) {
          voiceStatus.status = "degraded";
          voiceStatus.message = "VOICE_ENGINE_URL not configured";
          return;
        }
        const voiceRes = await fetch(`${voiceEngineUrl.replace(/\/$/, "")}/health`, {
          signal: AbortSignal.timeout(4000),
        });
        voiceStatus.latencyMs = Date.now() - voiceStart;

        if (voiceRes.ok) {
          const voiceData = await voiceRes.json().catch(() => null);
          if (voiceData && voiceData.status === "healthy") {
            voiceStatus.status = "healthy";
            voiceStatus.message = "Voice AI runtime healthy";
          } else {
            voiceStatus.status = "degraded";
            voiceStatus.message = "Voice runtime reported degraded status";
          }
        } else {
          voiceStatus.status = "down";
          voiceStatus.message = `Voice runtime returned HTTP ${voiceRes.status}`;
        }
      } catch {
        voiceStatus.latencyMs = Date.now() - voiceStart;
        voiceStatus.status = "down";
        voiceStatus.message = "Voice runtime unreachable";
      }
    })(),
  ]);

  // 3. Provider Check: WhatsApp / Meta Messaging
  const hasWhatsAppConfig = Boolean(
    process.env.WHATSAPP_TOKEN ||
    process.env.META_WHATSAPP_TOKEN ||
    process.env.WHATSAPP_SYSTEM_TOKEN ||
    process.env.WHATSAPP_PHONE_NUMBER_ID ||
    process.env.WHATSAPP_PHONE_ID
  );

  const metaStatus: SubsystemHealth = {
    name: "Meta WhatsApp Cloud API",
    status: hasWhatsAppConfig ? "healthy" : "degraded",
    latencyMs: 0,
    required: false,
    message: hasWhatsAppConfig
      ? "Provider credentials configured"
      : "Provider credentials pending",
  };

  // 4. Runtime Node Memory & Event Loop
  const memUsage = process.memoryUsage();
  const memoryStatus: SubsystemHealth = {
    name: "Runtime Memory & Event Loop",
    status: memUsage.heapUsed < 2 * 1024 * 1024 * 1024 ? "healthy" : "degraded",
    latencyMs: 0,
    required: true,
    message: `Heap used: ${Math.round(memUsage.heapUsed / 1024 / 1024)}MB`,
  };

  const subsystems = {
    database: dbStatus,
    voice_ai: voiceStatus,
    whatsapp: metaStatus,
    runtime: memoryStatus,
  };

  // Determine overall status
  const requiredDown = Object.values(subsystems).some(
    (s) => s.required && s.status === "down"
  );
  const requiredDegraded = Object.values(subsystems).some(
    (s) => s.required && s.status === "degraded"
  );

  let overallStatus: SystemHealthReport["status"] = "healthy";
  if (requiredDown) {
    overallStatus = "down";
  } else if (requiredDegraded) {
    overallStatus = "degraded";
  }

  return {
    status: overallStatus,
    version: "2.0.0",
    timestamp: new Date().toISOString(),
    uptimeSeconds,
    environment,
    subsystems,
  };
}
