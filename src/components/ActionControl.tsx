"use client";

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

export type ActionControlState = "idle" | "running" | "success" | "error";

export type ActionControlProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> & {
  /** The existing operation handler. Authorization and validation remain in the handler/API. */
  onAction: () => Promise<void> | void;
  /** Visible label while the operation is genuinely running. */
  runningLabel?: string;
  /** Confirmation shown only after onAction resolves successfully. */
  successMessage?: string;
  /** Safe fallback when the handler fails without a useful Error message. */
  errorMessage?: string;
  /** Optional leading icon or other decorative content. */
  children: ReactNode;
};

/**
 * Shared async action button. It owns presentation feedback only; the supplied
 * handler remains responsible for business rules and authoritative outcomes.
 */
export default function ActionControl({
  onAction,
  runningLabel = "Working…",
  successMessage = "Completed successfully.",
  errorMessage = "The action could not be completed. Please try again.",
  children,
  className = "",
  disabled = false,
  type = "button",
  ...buttonProps
}: ActionControlProps) {
  const [state, setState] = useState<ActionControlState>("idle");
  const [announcement, setAnnouncement] = useState("");
  const inFlightRef = useRef(false);
  const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (successTimerRef.current) clearTimeout(successTimerRef.current);
  }, []);

  async function handleClick() {
    // A ref closes the same-tick double-click window before React re-renders.
    if (inFlightRef.current || disabled) return;
    inFlightRef.current = true;
    if (successTimerRef.current) {
      clearTimeout(successTimerRef.current);
      successTimerRef.current = null;
    }
    setState("running");
    setAnnouncement(runningLabel);

    try {
      await onAction();
      setState("success");
      setAnnouncement(successMessage);
      successTimerRef.current = setTimeout(() => {
        setState("idle");
        setAnnouncement("");
        successTimerRef.current = null;
      }, 1800);
    } catch {
      // Keep internal exception details out of user-facing UI; handlers may log safely upstream.
      setState("error");
      setAnnouncement(errorMessage);
    } finally {
      inFlightRef.current = false;
    }
  }

  const stateClass = state === "idle" ? "" : ` km-action-control--${state}`;

  return (
    <span className="km-action-control-wrap">
      <button
        {...buttonProps}
        type={type}
        className={`km-action-control${stateClass}${className ? ` ${className}` : ""}`}
        disabled={disabled || state === "running"}
        aria-busy={state === "running"}
        onClick={handleClick}
      >
        {state === "running" ? <span className="km-action-control__spinner" aria-hidden="true" /> : null}
        <span>{state === "running" ? runningLabel : children}</span>
        {state === "success" ? <span aria-hidden="true" className="km-action-control__success-mark">✓</span> : null}
      </button>
      <span className="km-action-control__announcement" role="status" aria-live="polite" aria-atomic="true">
        {state !== "error" ? announcement : ""}
      </span>
      {state === "error" ? (
        <span className="km-action-control__error" role="alert">{announcement}</span>
      ) : null}
    </span>
  );
}
