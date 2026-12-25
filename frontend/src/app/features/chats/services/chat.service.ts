import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { HttpService } from '../../../core/api/services/http.service';
import {
  Conversation,
  CursorPage,
  FoundMessage,
  Message,
  Receipt,
  UserProfile,
} from '../models/chat.models';

const SEND_TIMEOUT = 15_000;

@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly http = inject(HttpService);

  listConversations(cursor?: string): Observable<CursorPage<Conversation>> {
    return this.http.get<CursorPage<Conversation>>(['conversations'], { query: { cursor } });
  }

  getConversation(id: string): Observable<Conversation> {
    return this.http.get<Conversation>(['conversations', id]);
  }

  /** Starts the conversation with a user, or returns the one that exists. */
  openDirect(userId: string): Observable<Conversation> {
    return this.http.put<Conversation>(['conversations', 'direct', userId]);
  }

  /** Reads backwards: the newest message comes first. */
  listMessages(conversationId: string, cursor?: string): Observable<CursorPage<Message>> {
    return this.http.get<CursorPage<Message>>(['conversations', conversationId, 'messages'], {
      query: { cursor },
    });
  }

  /** Reads forwards from the last message that is already here. */
  listMissedMessages(conversationId: string, after: number): Observable<CursorPage<Message>> {
    return this.http.get<CursorPage<Message>>(
      ['conversations', conversationId, 'messages', 'missed'],
      { query: { after } },
    );
  }

  /** Repeating the request with the same client id does not send the message again. */
  sendMessage(
    conversationId: string,
    clientId: string,
    body: string,
    replyToId: string | null,
    attachmentIds: readonly string[],
  ): Observable<Message> {
    return this.http.put<Message>(
      ['conversations', conversationId, 'messages', clientId],
      { body, replyToId, attachmentIds },
      // Later messages wait for this one, so do not wait forever on a dead connection.
      { timeout: SEND_TIMEOUT },
    );
  }

  editMessage(conversationId: string, id: string, body: string): Observable<Message> {
    return this.http.put<Message>(['conversations', conversationId, 'messages', id, 'body'], {
      body,
    });
  }

  /** Deletes it for everybody, and returns what is left. */
  deleteMessage(conversationId: string, id: string): Observable<Message> {
    return this.http.delete<Message>(['conversations', conversationId, 'messages', id]);
  }

  /** Sets the user's only reaction to a message, or removes it when there is no emoji. */
  react(conversationId: string, id: string, emoji: string | null): Observable<Message> {
    const path = ['conversations', conversationId, 'messages', id, 'reaction'] as const;
    return emoji === null
      ? this.http.delete<Message>(path)
      : this.http.put<Message>(path, { emoji });
  }

  /**
   * Reads changes to messages that are already here.
   * @param after the number of the last known change
   * @param from the number of the oldest message that is here
   */
  listChanges(
    conversationId: string,
    after: number,
    from: number,
  ): Observable<CursorPage<Message>> {
    return this.http.get<CursorPage<Message>>(
      ['conversations', conversationId, 'messages', 'changes'],
      { query: { after, from } },
    );
  }

  /** Reports how far the user has received and read the conversation. */
  acknowledge(conversationId: string, receipt: Receipt): Observable<Receipt> {
    return this.http.put<Receipt>(['conversations', conversationId, 'receipt'], receipt);
  }

  /** Finds texts in one conversation or in all of them. The newest one comes first. */
  searchMessages(
    query: string,
    conversationId?: string,
    cursor?: string,
  ): Observable<CursorPage<FoundMessage>> {
    return this.http.get<CursorPage<FoundMessage>>(['messages'], {
      query: { query, conversationId, cursor },
    });
  }

  searchUsers(query: string): Observable<CursorPage<UserProfile>> {
    return this.http.get<CursorPage<UserProfile>>(['users'], { query: { query } });
  }
}
