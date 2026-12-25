import { I18nService } from '../../../core/i18n/services/i18n.service';

export interface UserProfile {
  readonly id: string;
  readonly userName: string;
  readonly displayName: string;
  readonly bio: string | null;
  readonly avatarUrl: string | null;
}

export type MessageKind =
  | 'text'
  | 'groupCreated'
  | 'groupRenamed'
  | 'membersAdded'
  | 'memberRemoved'
  | 'memberLeft'
  | 'adminAdded'
  | 'adminRemoved'
  | 'ownerChanged';

export interface AffectedUser {
  readonly id: string;
  readonly displayName: string;
}

export interface Attachment {
  readonly id: string;
  /** Images can be shown. Everything else can only be downloaded. */
  readonly kind: 'image' | 'file';
  readonly fileName: string;
  /** In bytes. */
  readonly size: number;
  /** In pixels, like the height. Only images have them. */
  readonly width: number | null;
  readonly height: number | null;
}

/** Enough of a message to recognize it. */
export interface RepliedMessage {
  readonly id: string;
  readonly number: number;
  /** Null, like the next ones, when it was deleted, or the user joined later and cannot see it. */
  readonly senderId: string | null;
  readonly senderName: string | null;
  /** The beginning of the text. */
  readonly body: string | null;
  /** The first one, if there is one. */
  readonly attachment: Attachment | null;
}

/** The same ones as in the API. */
export const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const;

export interface Reaction {
  /** Everybody has up to one reaction to a message. */
  readonly userId: string;
  readonly displayName: string;
  readonly emoji: string;
}

export interface Message {
  readonly id: string;
  readonly conversationId: string;
  /** The position in the conversation, starting at 1 and without gaps. */
  readonly number: number;
  /** Everything but a text tells how the sender changed the group. See NoticeService. */
  readonly kind: MessageKind;
  readonly senderId: string;
  readonly senderName: string;
  readonly clientId: string;
  /** The text, or the name of a group that was created or renamed. Empty when it was deleted, or only has attachments. */
  readonly body: string;
  readonly affectedUsers: readonly AffectedUser[];
  /** The message that this one answers. */
  readonly replyTo: RepliedMessage | null;
  readonly attachments: readonly Attachment[];
  /** From the oldest to the newest. */
  readonly reactions: readonly Reaction[];
  readonly sentAt: string;
  readonly editedAt: string | null;
  /** The message keeps its place, but nothing of what it said. */
  readonly deletedAt: string | null;
  /** Grows with every change, so the version with the highest one is the current one. */
  readonly changeNumber: number;
}

/** As long as the quotes that the API returns. */
const QUOTE_LENGTH = 200;

/** Quotes a message like the API does. Nothing is left of a deleted one. */
export function quote(message: Message): RepliedMessage {
  const { id, number, senderId, senderName, body, attachments, deletedAt } = message;
  if (deletedAt !== null) {
    return { id, number, senderId: null, senderName: null, body: null, attachment: null };
  }

  return {
    id,
    number,
    senderId,
    senderName,
    // Counted in characters, so that no emoji is cut in half.
    body: [...body].slice(0, QUOTE_LENGTH).join(''),
    attachment: attachments[0] ?? null,
  };
}

/** Describes a message in one line, also if it has no text. */
export function previewText(
  body: string,
  attachment: Attachment | null | undefined,
  t: I18nService['t'],
): string {
  if (body !== '' || !attachment) {
    return body;
  }
  return attachment.kind === 'image' ? t('attachments.photo') : attachment.fileName;
}

/** The reaction that the user wants to have. Null removes the current one. */
export interface ReactionChoice {
  readonly message: Message;
  readonly emoji: string | null;
}

export function reactionOf(message: Message, userId: string | undefined): string | null {
  return message.reactions.find((reaction) => reaction.userId === userId)?.emoji ?? null;
}

export interface Presence {
  readonly isOnline: boolean;
  /** Null when they are online, or never were. */
  readonly lastSeenAt: string | null;
}

export interface PresenceChange {
  readonly userId: string;
  readonly presence: Presence;
}

/** Something changed that the server has to be asked for. */
export interface ConversationEvent {
  readonly conversationId: string;
}

export interface Typing {
  readonly conversationId: string;
  readonly userId: string;
}

/** Every message up to these numbers has reached the user, or was read. */
export interface Receipt {
  readonly deliveredNumber: number;
  readonly readNumber: number;
}

export interface ReceiptChange {
  readonly conversationId: string;
  readonly userId: string;
  readonly receipt: Receipt;
}

export type MemberRole = 'member' | 'admin' | 'owner';

export interface Group {
  readonly name: string;
  readonly memberCount: number;
  /** What the user may do. */
  readonly role: MemberRole;
}

export interface GroupMember {
  readonly user: UserProfile;
  readonly role: MemberRole;
  readonly joinedAt: string;
}

/** The same limit as in the API. */
export const GROUP_MAX_MEMBERS = 100;

/** Either a group, or a direct conversation with a partner. */
export interface Conversation {
  readonly id: string;
  readonly group: Group | null;
  readonly partner: UserProfile | null;
  /**
   * As it was when the conversation was loaded. PresenceStore has the current one. Null while one
   * of them blocks the other.
   */
  readonly partnerPresence: Presence | null;
  readonly receipt: Receipt;
  /** As it was when the conversation was loaded. PartnerReceiptStore has the current one. */
  readonly partnerReceipt: Receipt | null;
  /** Whether the user has blocked the partner. */
  readonly isPartnerBlocked: boolean;
  /** False while one person of a direct conversation blocks the other. */
  readonly canWrite: boolean;
  /** Texts of others that the user has not read. */
  readonly unreadCount: number;
  readonly lastMessage: Message | null;
  readonly lastActivityAt: string;
}

/** A message that matches a search, and the group or the person that it is from. */
export interface FoundMessage {
  readonly message: Message;
  readonly groupName: string | null;
  readonly partner: UserProfile | null;
}

/** What the user sees as the name of the conversation. */
export function titleOf(conversation: Conversation): string {
  return conversation.group?.name ?? conversation.partner?.displayName ?? '';
}

export interface CursorPage<T> {
  readonly items: readonly T[];
  readonly nextCursor: string | null;
}
