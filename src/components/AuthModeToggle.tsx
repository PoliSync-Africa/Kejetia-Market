"use client";

import Link from "next/link";
import type { MouseEvent } from "react";

type AuthModeToggleProps = {
  active: "signin" | "signup";
  signInHref: string;
  signUpHref: string;
  /** While a submission is in flight the toggle ignores presses so a form is never abandoned mid-request. */
  busy?: boolean;
};

/**
 * Sign In / Sign Up switch for the account-access screens. Each side is a real
 * link to the existing flow, so it works with mouse, keyboard and touch and
 * never bypasses the page's own validation, redirects or session checks.
 */
export default function AuthModeToggle({ active, signInHref, signUpHref, busy = false }: AuthModeToggleProps) {
  function guard(event: MouseEvent<HTMLAnchorElement>, isActive: boolean) {
    if (busy || isActive) event.preventDefault();
  }

  return (
    <nav className="auth-mode-toggle" aria-label="Choose sign in or sign up" data-busy={busy ? "true" : undefined}>
      <Link
        href={signInHref}
        className={active === "signin" ? "auth-mode-toggle-option is-active" : "auth-mode-toggle-option"}
        aria-current={active === "signin" ? "page" : undefined}
        aria-disabled={busy ? true : undefined}
        onClick={event => guard(event, active === "signin")}
      >
        Sign In
      </Link>
      <Link
        href={signUpHref}
        className={active === "signup" ? "auth-mode-toggle-option is-active" : "auth-mode-toggle-option"}
        aria-current={active === "signup" ? "page" : undefined}
        aria-disabled={busy ? true : undefined}
        onClick={event => guard(event, active === "signup")}
      >
        Sign Up
      </Link>
    </nav>
  );
}
