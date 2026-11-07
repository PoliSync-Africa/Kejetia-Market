"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, LogIn } from "lucide-react";
import { usePathname } from "next/navigation";

type SessionState = "checking" | "signed-in" | "signed-out";

export default function VisitorSignInPrompt() {
  const pathname = usePathname();
  const [sessionState, setSessionState] = useState<SessionState>("checking");

  const refreshSession = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/me", {
        cache: "no-store",
        credentials: "same-origin",
      });
      const data = await response.json().catch(() => ({}));
      setSessionState(response.ok && data?.authenticated === true ? "signed-in" : "signed-out");
    } catch {
      // Do not show a sign-in prompt while authentication status is unknown.
      setSessionState("checking");
    }
  }, []);

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        const response = await fetch("/api/auth/me", {
          cache: "no-store",
          credentials: "same-origin",
        });
        const data = await response.json().catch(() => ({}));
        if (active) setSessionState(response.ok && data?.authenticated === true ? "signed-in" : "signed-out");
      } catch {
        if (active) setSessionState("checking");
      }
    };

    void check();
    const onFocus = () => void refreshSession();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void refreshSession();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [pathname, refreshSession]);

  const excludedRoute =
    pathname === "/account" ||
    pathname.startsWith("/super-admin") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/checkout") ||
    pathname.startsWith("/verify-email") ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/reset-password");

  if (sessionState !== "signed-out" || excludedRoute) return null;

  return (
    <aside className="visitor-signin-prompt" aria-label="Sign in to Kejetia Market">
      <div className="visitor-signin-brand">
        <Image
          src="/kejetia-market-original-logo.PNG"
          alt=""
          width={44}
          height={24}
          unoptimized
        />
      </div>
      <div className="visitor-signin-copy" aria-live="off">
        <div className="visitor-signin-marquee">
          <div className="visitor-signin-marquee-track">
            <span>Sign in or create an account</span>
            <span aria-hidden="true"> • </span>
            <span>Save favourites</span>
            <span aria-hidden="true"> • </span>
            <span>Track your orders</span>
            <span aria-hidden="true"> • </span>
            <span>Sign in or create an account</span>
          </div>
        </div>
      </div>
      <Link className="visitor-signin-cta" href="/account" aria-label="Sign in or sign up to Kejetia Market">
        <span>Sign in / Sign up</span>
        <ArrowRight size={16} aria-hidden="true" />
        <LogIn className="visitor-signin-mobile-icon" size={15} aria-hidden="true" />
      </Link>
    </aside>
  );
}
