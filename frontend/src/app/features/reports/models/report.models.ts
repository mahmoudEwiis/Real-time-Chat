/** The same ones as in the API. */
export const REPORT_REASONS = [
  'spam',
  'harassment',
  'inappropriate',
  'impersonation',
  'other',
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

/** The same limit as in the API. */
export const REPORT_DETAILS_MAX_LENGTH = 1000;

/** What a report is about: a person, or a message that they sent. */
export interface ReportTarget {
  readonly kind: 'message' | 'user';
  /** The id of the message or the person. */
  readonly id: string;
  /** The name of the person. */
  readonly name: string;
}
