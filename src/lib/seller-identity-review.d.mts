export declare const GHANA_CARD_MANUAL_REVIEW_REASONS: Readonly<Record<string, string>>;
export declare function resolveGhanaCardCheck(result: { nameMatch?: boolean; dateOfBirthMatch?: boolean; errorCode?: string }): { accepted: boolean; automaticMatch: boolean; manualReviewReason: string | null };
export declare function describeGhanaCardManualReview(reason: unknown): string | null;
