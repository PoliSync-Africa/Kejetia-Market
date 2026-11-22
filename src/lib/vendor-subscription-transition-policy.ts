export type LegacyVendorTransitionDecision =
  | { kind: "skip"; reason: "transition_window_ended" | "existing_subscription_expired" }
  | { kind: "grant"; status: string; endAt: Date; transitionPeriod: boolean };

export function decideLegacyVendorTransition(input: {
  now: Date;
  transitionEndsAt: Date;
  existingEnd: Date | null;
  existingStatus: string | undefined;
}): LegacyVendorTransitionDecision {
  const { now, transitionEndsAt, existingEnd, existingStatus } = input;

  if (transitionEndsAt <= now) {
    return { kind: "skip", reason: "transition_window_ended" };
  }

  if (existingStatus === "expired" || (existingEnd !== null && existingEnd <= now)) {
    return { kind: "skip", reason: "existing_subscription_expired" };
  }

  const preserveExistingPeriod = existingEnd !== null && existingEnd > transitionEndsAt;
  return {
    kind: "grant",
    status: preserveExistingPeriod ? (existingStatus ?? "active") : "active",
    endAt: preserveExistingPeriod ? existingEnd : transitionEndsAt,
    transitionPeriod: !preserveExistingPeriod
  };
}
