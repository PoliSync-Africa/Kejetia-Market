"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { shouldInitializePushNotifications } from "@/lib/push-notification-route-policy";

type PushStatus = "loading" | "ready" | "enabled" | "unsupported" | "unconfigured" | "installfirst" | "signedout" | "error";

const INSTALL_FIRST_DISMISSAL_KEY = "kejetia:push-install-first:dismissed:v1";

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
}

function decodeKey(value: string) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

export default function PwaPushNotifications() {
  const pathname = usePathname();
  const [status, setStatus] = useState<PushStatus>("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [publicKey, setPublicKey] = useState("");
  const [installFirstDismissed, setInstallFirstDismissed] = useState(false);
  const [installFirstDismissalLoaded, setInstallFirstDismissalLoaded] = useState(false);

  useEffect(() => {
    // Push settings are only rendered on the homepage. Avoid storage checks, capability
    // detection, service-worker waits, and a network request on every other route.
    if (!shouldInitializePushNotifications(pathname || "")) return;

    try {
      setInstallFirstDismissed(window.localStorage.getItem(INSTALL_FIRST_DISMISSAL_KEY) === "true");
    } catch {
      // Dismissal remains available for this render if storage is blocked.
    }
    setInstallFirstDismissalLoaded(true);
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setStatus("unsupported");
      return;
    }
    if (!isStandalone()) {
      setStatus("installfirst");
      return;
    }
    let cancelled = false;
    fetch("/api/push/subscribe", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) { if (!cancelled) setStatus("signedout"); return null; }
        if (!response.ok) throw new Error("Unable to load notification preferences. Please try again.");
        return response.json();
      })
      .then(async (data: { configured?: boolean; enabled?: boolean; publicKey?: string } | null) => {
        if (cancelled || !data) return;
        if (!data.configured || !data.publicKey) { setStatus("unconfigured"); return; }
        setPublicKey(data.publicKey);
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (!cancelled) setStatus(data.enabled && subscription ? "enabled" : "ready");
      })
      .catch((error: unknown) => {
        if (!cancelled) { setStatus("error"); setMessage(error instanceof Error ? error.message : "Unable to load notification preferences. Please try again."); }
      });
    return () => { cancelled = true; };
  }, [pathname]);

  async function enable() {
    setBusy(true);
    setMessage("");
    try {
      if (!isStandalone()) throw new Error("Add Kejetia Online Mall to your device&apos;s home screen, then open the installed app to enable notifications.");
      if (!publicKey) throw new Error("Push notifications are not configured yet.");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Notification permission was not granted. You can update this permission in your device settings.");
      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeKey(publicKey)
        });
      }
      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription)
      });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Unable to save your notification preferences. Please try again.");
      setStatus("enabled");
      setMessage("Push notifications are now enabled on this device.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We couldn't enable notifications. Please try again.");
      setStatus("error");
    } finally { setBusy(false); }
  }

  async function disable() {
    setBusy(true);
    setMessage("");
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        const response = await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint })
        });
        if (!response.ok) throw new Error("Unable to update your notification preferences. Please try again.");
        await subscription.unsubscribe();
      }
      setStatus("ready");
      setMessage("Push notifications have been disabled on this device.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We couldn't disable notifications. Please try again.");
      setStatus("error");
    } finally { setBusy(false); }
  }

  if (pathname !== "/" || status === "loading" || status === "unsupported") return null;
  if (status === "signedout") return <p style={{ margin: "12px 0", fontSize: 13 }}>Sign in to manage your order notification preferences.</p>;
  if (status === "installfirst") {
    if (!installFirstDismissalLoaded || installFirstDismissed) return null;
    return (
      <aside aria-label="Notification setup guidance" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, margin: "12px 0", padding: "8px 10px 8px 0", borderRadius: 8, color: "#374151", background: "#fff", fontSize: 13, lineHeight: 1.45 }}>
        <p style={{ margin: 0, minWidth: 0 }}>To enable push notifications, add Kejetia Online Mall to your device&apos;s home screen and open the installed app.</p>
        <button
          type="button"
          aria-label="Dismiss notification setup guidance"
          title="Dismiss guidance"
          onClick={() => {
            setInstallFirstDismissed(true);
            try {
              window.localStorage.setItem(INSTALL_FIRST_DISMISSAL_KEY, "true");
            } catch {
              // The notice stays dismissed for the current render if storage is blocked.
            }
          }}
          style={{ flex: "0 0 28px", display: "grid", placeItems: "center", width: 28, height: 28, padding: 0, border: "1px solid #e5e7eb", borderRadius: 7, background: "#fff", color: "#6b7280", fontSize: 20, lineHeight: 1, cursor: "pointer" }}
        >
          <span aria-hidden="true">×</span>
        </button>
      </aside>
    );
  }
  return (
    <section aria-label="Push notification preferences" style={{ margin: "16px 0", padding: 16, border: "1px solid #ffd1b5", borderRadius: 14, background: "#fffaf6", color: "#242424" }}>
      <h2 style={{ margin: "0 0 6px", fontSize: 17, fontWeight: 800 }}>Stay informed with order notifications</h2>
      <p style={{ margin: "0 0 12px", fontSize: 14, lineHeight: 1.5 }}>
        Enable push notifications to receive timely updates about your orders and deliveries on this device. You can disable notifications at any time.
      </p>
      {status === "unconfigured" && <p role="status" style={{ fontSize: 13 }}>Push notifications are not currently available. Please try again later.</p>}
      {status !== "unconfigured" && status !== "enabled" && (
        <button type="button" disabled={busy} onClick={enable} style={{ border: 0, borderRadius: 9, padding: "10px 14px", background: "#F36F21", color: "#fff", fontWeight: 700, cursor: busy ? "wait" : "pointer" }}>
          {busy ? "Please wait…" : "Enable notifications"}
        </button>
      )}
      {status === "enabled" && <button type="button" disabled={busy} onClick={disable} style={{ border: "1px solid #ddd", borderRadius: 9, padding: "10px 14px", background: "#fff", color: "#333", fontWeight: 700, cursor: busy ? "wait" : "pointer" }}>Disable notifications</button>}
      {message && <p role="status" style={{ margin: "10px 0 0", fontSize: 13 }}>{message}</p>}
    </section>
  );
}
