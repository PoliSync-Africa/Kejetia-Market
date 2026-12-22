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
    id: "admin_private_record_access_log",
    label: "Privileged private-record access",
    collection: "admin_private_record_access_log",
    coverageStatus: "partial",
    earliestAvailability: "release_start",
    notes: "Shows private-record inspections that were explicitly recorded by the current access-auditing routes; older or uninstrumented access may be absent.",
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
    id: "browser_session_only",
    label: "Shopping AI follow-up conversation",
    coverageStatus: "unavailable",
    earliestAvailability: "unknown",
    notes: "Follow-up conversation history is browser-session-only and is not stored by the API.",
    perUser: false,
  },
  {
    id: "advertising_campaigns",
    label: "Paid promotions",
    collection: "advertising_campaigns",
    coverageStatus: "partial",
    earliestAvailability: "unknown",
    notes: "Campaign records and billing status are available; a campaign status alone is not proof of payment settlement.",
    perUser: true,
  },
  {
    id: "account_sanctions",
    label: "Account governance actions",
    collection: "account_sanctions",
    coverageStatus: "partial",
    earliestAvailability: "unknown",
    notes: "Only retained sanction records are shown; access and action auditing must be evaluated separately.",
    perUser: true,
  },
  {
    id: "user_complaints",
    label: "Complaints filed or received",
    collection: "user_complaints",
    coverageStatus: "partial",
    earliestAvailability: "unknown",
    notes: "Current retained complaint records are available; complaint evidence requires separate private-file access controls.",
    perUser: true,
  },
  {
    id: "dedicated_super_admin_identity",
    label: "Dedicated Super Admin identity and sessions",
    collection: "super_admin_accounts",
    coverageStatus: "unavailable",
    earliestAvailability: "unknown",
    notes: "The dedicated Super Admin identity uses a separate authentication/session model and is not yet joined to the ObjectId-based user activity timeline.",
    perUser: true,
  },
  {
    id: "admin_audit_access",
    label: "Audit-log searches and exports",
    collection: "admin_audit_access_log",
    coverageStatus: "partial",
    earliestAvailability: "release_start",
    notes: "Recorded audit-log views and exports are joined to the actor's account timeline; older and uninstrumented access may be absent.",
    perUser: true,
  },
  {
    id: "job_drafts",
    label: "Jobs & Careers private drafts",
    collection: "job_drafts",
    coverageStatus: "partial",
    earliestAvailability: "release_start",
    notes: "Uses the shared storefront MongoDB connection via getDatabase and maps drafts to users._id through ownerId. Current private drafts and save timestamps are available from this release; deleted/older drafts and field-level edit history are not reconstructed.",
    perUser: true,
  },
  {
    id: "job_applications",
    label: "Jobs & Careers applications",
    collection: "job_applications",
    coverageStatus: "partial",
    earliestAvailability: "release_start",
    notes: "Uses the shared storefront MongoDB connection. Applicant and employer IDs, status and timestamps are recorded from this release; prior or deleted application history is not reconstructed.",
    perUser: true,
  },
  {
    id: "private_cv_portfolio_files",
    label: "Private CVs and portfolios",
    collection: "job_cv_files",
    coverageStatus: "partial",
    earliestAvailability: "release_start",
    notes: "CV metadata and ownership use the shared storefront MongoDB database; file bytes use configured private object storage. Ordinary downloads require owner or application-based employer authorization. Super Admin file-byte inspection still requires a dedicated audited access route; no public file URLs are exposed.",
    perUser: true,
  },
  {
    id: "verified_platform_payments",
    label: "Platform-service payments and refunds",
    coverageStatus: "unavailable",
    earliestAvailability: "unknown",
    notes: "Payment source collections and user relationships must be verified in the shared storefront MongoDB database; never infer success from redirects or campaign state. Verified provider records/webhooks remain authoritative.",
    perUser: true,
  },
];

export const USER_ACTIVITY_COVERAGE = {
  status: "partial" as const,
  earliestAvailableAt: null as string | null,
  historyUnavailable: true,
  limitations: [
    "The console reports recorded history only; it does not reconstruct events that were never stored.",
    "Private draft content is not returned by the activity timeline; full private-record inspection requires separate audited access. CV/portfolio files and application history remain unavailable until their storage and ownership mappings are implemented.",
    "Browser-session-only Shopping AI follow-up conversations are not available as server-side user history.",
    "Business analytics may start only from the relevant release and may exclude users who did not consent to measurement.",
  ],
};
