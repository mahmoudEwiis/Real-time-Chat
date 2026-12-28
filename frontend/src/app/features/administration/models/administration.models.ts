import { UserProfile } from '../../chats/models/chat.models';
import { ReportReason } from '../../reports/models/report.models';

export type ReportStatus = 'open' | 'resolved';

export interface ReportedUser {
  readonly profile: UserProfile;
  readonly suspendedAt: string | null;
  /** Everything open about this person and their messages. */
  readonly openReports: number;
}

export interface Report {
  readonly id: string;
  readonly reason: ReportReason;
  readonly details: string | null;
  readonly reportedAt: string;
  readonly reporter: UserProfile;
  readonly reportedUser: ReportedUser;
  /** What the message said when it was reported, or null when the report is about the person. */
  readonly message: { readonly id: string; readonly body: string } | null;
  /** Null while nobody has handled it. */
  readonly resolution: { readonly resolvedAt: string; readonly resolvedBy: string } | null;
}
