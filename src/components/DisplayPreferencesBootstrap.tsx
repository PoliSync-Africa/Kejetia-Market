"use client";

import { useEffect } from "react";

type DisplayPrefs = {
  displayMode?: "light" | "dark" | "system";
  textScale?: number;
  reducedMotion?: boolean;
  highContrast?: boolean;
  largeTargets?: boolean;
  pauseAutoplay?: boolean;
  screenReader?: boolean;
};

function applyStoredPreferences() {
  try {
    const raw = localStorage.getItem("km-display-accessibility");
    if (!raw) return;
    const prefs = JSON.parse(raw) as DisplayPrefs;
    const root = document.documentElement;
    if (["light", "dark", "system"].includes(prefs.displayMode ?? "")) {
      root.dataset.kmDisplay = prefs.displayMode;
    }
    const scale = typeof prefs.textScale === "number" ? Math.min(150, Math.max(80, prefs.textScale)) : 100;
    root.style.setProperty("--km-text-scale", String(scale / 100));
    root.classList.toggle("km-reduce-motion", Boolean(prefs.reducedMotion));
    root.classList.toggle("km-high-contrast", Boolean(prefs.highContrast));
    root.classList.toggle("km-large-targets", Boolean(prefs.largeTargets));
    root.classList.toggle("km-pause-autoplay", Boolean(prefs.pauseAutoplay));
    root.classList.toggle("km-screen-reader", Boolean(prefs.screenReader));
    document.querySelectorAll<HTMLVideoElement>("video[autoplay]").forEach((video) => {
      if (prefs.pauseAutoplay) video.pause();
      else void video.play().catch(() => undefined);
    });
  } catch {
    // Invalid or unavailable local preferences must not prevent the marketplace loading.
  }
}

export default function DisplayPreferencesBootstrap() {
  useEffect(() => {
    applyStoredPreferences();
    const onStorage = (event: StorageEvent) => {
      if (event.key === "km-display-accessibility") applyStoredPreferences();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return null;
}
