"use client";

import Link from "next/link";
import { ArrowRight, LogIn } from "lucide-react";
import { usePathname } from "next/navigation";

type SessionState = "checking" | "signed-in" | "signed-out";

export default function VisitorSignInPrompt(props: { sessionState: SessionState }) {
  const pathname = usePathname();
  const { sessionState } = props;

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
      <Link className="visitor-signin-cta" href="/account" aria-label="Sign in to Kejetia Market">
        <span>Sign in</span>
        <ArrowRight size={18} aria-hidden="true" />
        <LogIn className="visitor-signin-mobile-icon" size={17} aria-hidden="true" />
      </Link>
    </aside>
  );
}
