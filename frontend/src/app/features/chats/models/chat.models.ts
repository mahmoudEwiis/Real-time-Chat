export interface UserProfile {
  readonly id: string;
  readonly userName: string;
  readonly displayName: string;
  readonly bio: string | null;
  readonly avatarUrl: string | null;
}

export interface Message {
  readonly id: string;
  readonly conversationId: string;
  /** The position in the conversation, starting at 1 and without gaps. */
  readonly number: number;
  readonly senderId: string;
  readonly clientId: string;
  readonly body: string;
  readonly sentAt: string;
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

export interface Conversation {
  readonly id: string;
  readonly partner: UserProfile;
  /** As it was when the conversation was loaded. PresenceStore has the current one. */
  readonly partnerPresence: Presence;
  readonly receipt: Receipt;
  /** As it was when the conversation was loaded. PartnerReceiptStore has the current one. */
  readonly partnerReceipt: Receipt;
  /** Messages of others that the user has not read. */
  readonly unreadCount: number;
  readonly lastMessage: Message | null;
  readonly lastActivityAt: string;
}

export interface CursorPage<T> {
  readonly items: readonly T[];
  readonly nextCursor: string | null;
}
