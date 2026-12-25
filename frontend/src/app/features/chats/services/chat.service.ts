import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Conversation, CursorPage, Message, Receipt, UserProfile } from '../models/chat.models';

const SEND_TIMEOUT = 15_000;

@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly http = inject(HttpClient);

  listConversations(cursor?: string): Observable<CursorPage<Conversation>> {
    return this.http.get<CursorPage<Conversation>>('/api/conversations', {
      params: cursor === undefined ? {} : { cursor },
    });
  }

  getConversation(id: string): Observable<Conversation> {
    return this.http.get<Conversation>(`/api/conversations/${encodeURIComponent(id)}`);
  }

  /** Starts the conversation with a user, or returns the one that exists. */
  openDirect(userId: string): Observable<Conversation> {
    return this.http.put<Conversation>(`/api/conversations/direct/${userId}`, null);
  }

  /** Reads backwards: the newest message comes first. */
  listMessages(conversationId: string, cursor?: string): Observable<CursorPage<Message>> {
    return this.http.get<CursorPage<Message>>(`/api/conversations/${conversationId}/messages`, {
      params: cursor === undefined ? {} : { cursor },
    });
  }

  /** Reads forwards from the last message that is already here. */
  listMissedMessages(conversationId: string, after: number): Observable<CursorPage<Message>> {
    return this.http.get<CursorPage<Message>>(
      `/api/conversations/${conversationId}/messages/missed`,
      { params: { after } },
    );
  }

  /** Repeating the request with the same client id does not send the message again. */
  sendMessage(conversationId: string, clientId: string, body: string): Observable<Message> {
    return this.http.put<Message>(
      `/api/conversations/${conversationId}/messages/${clientId}`,
      { body },
      // Later messages wait for this one, so do not wait forever on a dead connection.
      { timeout: SEND_TIMEOUT },
    );
  }

  /** Reports that everything up to this message was read. */
  acknowledge(conversationId: string, readNumber: number): Observable<Receipt> {
    return this.http.put<Receipt>(`/api/conversations/${conversationId}/receipt`, {
      deliveredNumber: readNumber,
      readNumber,
    });
  }

  searchUsers(query: string): Observable<CursorPage<UserProfile>> {
    return this.http.get<CursorPage<UserProfile>>('/api/users', { params: { query } });
  }
}
