"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

type PushStatus = "loading" | "ready" | "enabled" | "unsupported" | "unconfigured" | "installfirst" | "signedout" | "error";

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

  useEffect(() => {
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
        if (!response.ok) throw new Error("Could not load notification settings.");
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
        if (!cancelled) { setStatus("error"); setMessage(error instanceof Error ? error.message : "Unable to load notification settings."); }
      });
    return () => { cancelled = true; };
  }, []);

  async function enable() {
    setBusy(true);
    setMessage("");
    try {
      if (!isStandalone()) throw new Error("Install Kejetia Market to your Home Screen first.");
      if (!publicKey) throw new Error("Push notifications are not configured yet.");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Notifications were not allowed. You can change this in your device settings.");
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
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Could not save notification preferences.");
      setStatus("enabled");
      setMessage("Order push alerts are enabled on this device.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to enable notifications.");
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
        if (!response.ok) throw new Error("Could not update notification preferences.");
        await subscription.unsubscribe();
      }
      setStatus("ready");
      setMessage("Push alerts are disabled on this device.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to disable notifications.");
      setStatus("error");
    } finally { setBusy(false); }
  }

  if (pathname !== "/" || status === "loading" || status === "unsupported") return null;
  if (status === "signedout") return <p style={{ margin: "12px 0", fontSize: 13 }}>Sign in to manage order alerts.</p>;
  if (status === "installfirst") return <p style={{ margin: "12px 0", fontSize: 13 }}>Install Kejetia Market to your Home Screen, then open the installed app to enable order alerts.</p>;
  return (
    <section aria-label="Push notification settings" style={{ margin: "16px 0", padding: 16, border: "1px solid #ffd1b5", borderRadius: 14, background: "#fffaf6", color: "#242424" }}>
      <h2 style={{ margin: "0 0 6px", fontSize: 17, fontWeight: 800 }}>Order notifications</h2>
      <p style={{ margin: "0 0 12px", fontSize: 14, lineHeight: 1.5 }}>
        Receive delivery and order updates on this device. You can turn alerts off at any time.
      </p>
      {status === "unconfigured" && <p role="status" style={{ fontSize: 13 }}>Push alerts are not available yet. Please check back later.</p>}
      {status !== "unconfigured" && status !== "installfirst" && status !== "enabled" && (
        <button type="button" disabled={busy} onClick={enable} style={{ border: 0, borderRadius: 9, padding: "10px 14px", background: "#ff6500", color: "#fff", fontWeight: 700, cursor: busy ? "wait" : "pointer" }}>
          {busy ? "Please wait…" : "Enable order alerts"}
        </button>
      )}
      {status === "enabled" && <button type="button" disabled={busy} onClick={disable} style={{ border: "1px solid #ddd", borderRadius: 9, padding: "10px 14px", background: "#fff", color: "#333", fontWeight: 700, cursor: busy ? "wait" : "pointer" }}>Turn off alerts</button>}
      {message && <p role="status" style={{ margin: "10px 0 0", fontSize: 13 }}>{message}</p>}
    </section>
  );
}
