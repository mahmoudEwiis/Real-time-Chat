import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Conversation, GroupMember, MemberRole } from '../models/chat.models';

/** Manages groups. Reading them and writing to them works like in every other conversation. */
@Injectable({ providedIn: 'root' })
export class GroupService {
  private readonly http = inject(HttpClient);

  create(name: string, memberIds: readonly string[]): Observable<Conversation> {
    return this.http.post<Conversation>('/api/groups', { name, memberIds });
  }

  rename(groupId: string, name: string): Observable<Conversation> {
    return this.http.put<Conversation>(url(groupId), { name });
  }

  /** The owner comes first, then the admins, then everybody else. */
  listMembers(groupId: string): Observable<readonly GroupMember[]> {
    return this.http.get<readonly GroupMember[]>(`${url(groupId)}/members`);
  }

  /** People who are members already are ignored. */
  addMembers(
    groupId: string,
    memberIds: readonly string[],
    shareHistory: boolean,
  ): Observable<void> {
    return this.http.post<void>(`${url(groupId)}/members`, { memberIds, shareHistory });
  }

  removeMember(groupId: string, userId: string): Observable<void> {
    return this.http.delete<void>(`${url(groupId)}/members/${userId}`);
  }

  changeRole(
    groupId: string,
    userId: string,
    role: Exclude<MemberRole, 'owner'>,
  ): Observable<void> {
    return this.http.put<void>(`${url(groupId)}/members/${userId}/role`, { role });
  }

  /** The user becomes an admin. */
  transferOwnership(groupId: string, userId: string): Observable<void> {
    return this.http.put<void>(`${url(groupId)}/owner`, { userId });
  }

  leave(groupId: string): Observable<void> {
    return this.http.post<void>(`${url(groupId)}/leave`, null);
  }
}

function url(groupId: string): string {
  return `/api/groups/${encodeURIComponent(groupId)}`;
}
