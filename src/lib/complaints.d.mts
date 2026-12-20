export declare const COMPLAINT_CATEGORIES: Readonly<Record<string, string>>;
export declare const COMPLAINT_STATUSES: readonly string[];
export declare const OPEN_COMPLAINT_STATUSES: readonly string[];
export declare const MAX_OPEN_COMPLAINTS: number;
export declare function validateComplaint(input: unknown): { ok: true; value: { category: string; description: string; paymentReference: string; subject: string; campaignId: string } } | { ok: false; error: string };
export declare function complaintStatusChange(current: unknown, next: unknown, note: unknown): { ok: true; status: string; note: string } | { ok: false; error: string };
