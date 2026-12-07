export type ServiceControls = {
  inbound_voice_enabled: boolean;
  outbound_voice_enabled: boolean;
  whatsapp_enabled: boolean;
};

export const DEFAULT_SERVICE_CONTROLS: ServiceControls = {
  inbound_voice_enabled: true,
  outbound_voice_enabled: true,
  whatsapp_enabled: true,
};

export function parseServiceControls(extra: unknown): ServiceControls {
  const raw =
    extra && typeof extra === "object" && "service_controls" in extra
      ? (extra as { service_controls?: Record<string, unknown> }).service_controls
      : undefined;

  return {
    inbound_voice_enabled:
      typeof raw?.inbound_voice_enabled === "boolean" ? raw.inbound_voice_enabled : true,
    outbound_voice_enabled:
      typeof raw?.outbound_voice_enabled === "boolean" ? raw.outbound_voice_enabled : true,
    whatsapp_enabled:
      typeof raw?.whatsapp_enabled === "boolean" ? raw.whatsapp_enabled : true,
  };
}

export async function getOrgServiceControls(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  organizationId: string
): Promise<ServiceControls> {
  try {
    const { data } = await supabase
      .from("organizations")
      .select("extra")
      .eq("id", organizationId)
      .maybeSingle();
    return parseServiceControls(data?.extra);
  } catch {
    return { ...DEFAULT_SERVICE_CONTROLS };
  }
}
