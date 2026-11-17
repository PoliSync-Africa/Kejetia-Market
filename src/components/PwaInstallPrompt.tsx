"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

const DISMISSAL_KEY = "kejetia:pwa-install-prompt:dismissed:v1";

function readDismissal(): boolean {
  try {
    return window.localStorage.getItem(DISMISSAL_KEY) === "true";
  } catch {
    // Storage may be disabled by browser privacy settings. Keep the prompt usable.
    return false;
  }
}

function persistDismissal(): void {
  try {
    window.localStorage.setItem(DISMISSAL_KEY, "true");
  } catch {
    // Dismissal still applies for the current render if storage is unavailable.
  }
}

const bannerStyle: React.CSSProperties = {
  position: "fixed",
  zIndex: 1000,
  left: "max(12px, env(safe-area-inset-left))",
  right: "max(12px, env(safe-area-inset-right))",
  bottom: "max(12px, env(safe-area-inset-bottom))",
  maxWidth: 520,
  margin: "0 auto",
  padding: "14px 16px",
  borderRadius: 16,
  background: "#fff",
  color: "#1b1b1b",
  border: "1px solid #f0d2bf",
  boxShadow: "0 8px 30px rgba(0,0,0,.18)",
  fontFamily: "inherit",
};

export default function PwaInstallPrompt() {
  const pathname = usePathname();
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [isStandalone, setIsStandalone] = useState(true);
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [installError, setInstallError] = useState(false);

  useEffect(() => {
    setDismissed(readDismissal());

    const userAgent = window.navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(userAgent)
      || (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
    const standalone = window.matchMedia("(display-mode: standalone)").matches
      || Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    setIsIos(ios);
    setIsStandalone(standalone);

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
      setInstallError(false);
    };
    const onInstalled = () => {
      persistDismissal();
      setIsStandalone(true);
      setInstallEvent(null);
      setDismissed(true);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (pathname !== "/" || isStandalone || dismissed || (!installEvent && !isIos && !installError)) return null;

  async function install() {
    if (!installEvent) return;
    setInstallError(false);
    try {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      setInstallEvent(null);
      if (choice.outcome === "accepted") {
        persistDismissal();
        setDismissed(true);
      }
    } catch {
      // A rejected prompt may no longer be reusable; keep a visible fallback message.
      setInstallEvent(null);
      setInstallError(true);
    }
  }

  function dismiss() {
    persistDismissal();
    setDismissed(true);
  }

  return (
    <aside aria-label="Install Kejetia Market" style={bannerStyle}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
        <div aria-hidden="true" style={{ width: 44, height: 44, flex: "0 0 44px", borderRadius: 12, background: "#ff6500", color: "#fff", display: "grid", placeItems: "center", fontWeight: 800, fontSize: 18 }}>K</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ margin: "0 0 4px", fontWeight: 750, fontSize: 15 }}>Shop faster with Kejetia Market</p>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: "#555" }}>Add our shopping app to your Home Screen for quick access.</p>
          {isIos && showIosHelp && (
            <p style={{ margin: "8px 0 0", fontSize: 13, lineHeight: 1.5 }}>
              In Safari, tap <strong>Share</strong>, choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>. If this option is missing, open this page directly in Safari.
            </p>
          )}
          {installError && <p role="status" style={{ margin: "8px 0 0", fontSize: 13, color: "#a12b16" }}>Installation could not start. Please use your browser&apos;s install option and try again.</p>}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
            {installEvent && <button type="button" onClick={install} style={{ border: 0, borderRadius: 9, padding: "9px 13px", background: "#ff6500", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Install app</button>}
            {isIos && <button type="button" onClick={() => setShowIosHelp((shown) => !shown)} style={{ border: "1px solid #dedede", borderRadius: 9, padding: "9px 13px", background: "#fff", color: "#222", fontWeight: 650, cursor: "pointer" }}>{showIosHelp ? "Hide instructions" : "How to install"}</button>}
            <button type="button" onClick={dismiss} aria-label="Dismiss install suggestion" style={{ border: 0, borderRadius: 9, padding: "9px 10px", background: "transparent", color: "#555", cursor: "pointer" }}>Not now</button>
          </div>
        </div>
      </div>
    </aside>
  );
}
