export type ActivityCoverageStatus = "complete" | "partial" | "unavailable";

export type UserActivitySource = {
  id: string;
  label: string;
  collection?: string;
  coverageStatus: ActivityCoverageStatus;
  earliestAvailability: "account_creation" | "release_start" | "unknown";
  notes: string;
  perUser: boolean;
};

export const USER_ACTIVITY_SOURCES: UserActivitySource[] = [
  {
    id: "sessions",
    label: "Sign-in sessions",
    collection: "sessions",
    coverageStatus: "partial",
    earliestAvailability: "account_creation",
    notes: "Only retained session records are available; expired/deleted session history may be absent.",
    perUser: true,
  },
  {
    id: "marketplace_listings",
    label: "Marketplace listings",
    collection: "products",
    coverageStatus: "partial",
    earliestAvailability: "account_creation",
    notes: "Current and retained listing records are available; field-level edit history is not implied.",
    perUser: true,
  },
  {
    id: "seller_messages",
    label: "Buyer-vendor messages",
    collection: "seller_messages",
    coverageStatus: "partial",
    earliestAvailability: "unknown",
    notes: "Stored marketplace messages can be inspected by authorised Super Admins. This does not represent other chat systems.",
    perUser: true,
  },
  {
    id: "notifications",
    label: "In-app notifications",
    collection: "notifications",
    coverageStatus: "partial",
    earliestAvailability: "unknown",
    notes: "Records show in-app notification creation/read state. They do not prove push or email delivery.",
    perUser: true,
  },
  {
    id: "admin_audit_log",
    label: "Privileged and recorded administrative events",
    collection: "admin_audit_log",
    coverageStatus: "partial",
    earliestAvailability: "unknown",
    notes: "Only events actually written to the administrative audit log can be shown; this is not a reconstruction of missing history.",
    perUser: true,
  },
  {
    id: "marketplace_business_events",
    label: "Business analytics events",
    collection: "marketplace_business_events",
    coverageStatus: "partial",
    earliestAvailability: "release_start",
    notes: "Analytics is release-scoped and may be consent-limited; aggregates are not a complete per-user history.",
    perUser: false,
  },
  {
    id: "shopping_ai_browser_session",
    label: "Shopping AI follow-up conversation",
    coverageStatus: "unavailable",
    earliestAvailability: "unknown",
    notes: "Follow-up conversation history is browser-session-only and is not stored by the API.",
    perUser: false,
  },
];

export const USER_ACTIVITY_COVERAGE = {
  status: "partial" as const,
  earliestAvailableAt: null as string | null,
  historyUnavailable: true,
  limitations: [
    "The console reports recorded history only; it does not reconstruct events that were never stored.",
    "Private drafts and files require module-specific storage records and privileged access auditing before they can be presented as complete history.",
    "Browser-session-only Shopping AI follow-up conversations are not available as server-side user history.",
    "Business analytics may start only from the relevant release and may exclude users who did not consent to measurement.",
  ],
};
