import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Conversation, CursorPage, UserProfile } from './chat.models';

@Injectable({ providedIn: 'root' })
export class ChatApi {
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

  searchUsers(query: string): Observable<CursorPage<UserProfile>> {
    return this.http.get<CursorPage<UserProfile>>('/api/users', { params: { query } });
  }
}
