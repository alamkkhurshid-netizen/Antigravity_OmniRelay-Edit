export type PatientNotificationStatus = "granted" | "denied" | "default" | "unsupported";

export function getPatientNotificationPermission(): PatientNotificationStatus {
  if (typeof window === "undefined" || typeof Notification === "undefined") {
    return "unsupported";
  }
  return Notification.permission;
}

export async function requestPatientNotificationPermission(): Promise<PatientNotificationStatus> {
  if (typeof window === "undefined" || typeof Notification === "undefined") {
    return "unsupported";
  }
  if (Notification.permission === "granted") return "granted";
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return "unsupported";
  }
}

export async function firePatientLocalNotification({
  title,
  body,
  tag,
  url,
}: {
  title: string;
  body: string;
  tag?: string;
  url?: string;
}): Promise<boolean> {
  if (typeof window === "undefined" || typeof Notification === "undefined") {
    return false;
  }
  if (Notification.permission !== "granted") {
    return false;
  }
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(title, {
          body,
          tag: tag || "synthycon-companion",
          icon: "/pwa-assets/manifest-icon-192.maskable.png",
          badge: "/pwa-assets/manifest-icon-192.maskable.png",
          data: url ? { url } : undefined,
        });
        return true;
      }
    }
  } catch {
    // Fallback cleanly to window Notification API below
  }

  try {
    const n = new Notification(title, {
      body,
      tag: tag || "synthycon-companion",
      icon: "/pwa-assets/manifest-icon-192.maskable.png",
    });
    if (url) {
      n.onclick = () => {
        window.focus();
        n.close();
      };
    }
    return true;
  } catch {
    return false;
  }
}
