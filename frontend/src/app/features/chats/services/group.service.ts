import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Conversation } from '../models/chat.models';

/** Manages groups. Reading them and writing to them works like in every other conversation. */
@Injectable({ providedIn: 'root' })
export class GroupService {
  private readonly http = inject(HttpClient);

  create(name: string, memberIds: readonly string[]): Observable<Conversation> {
    return this.http.post<Conversation>('/api/groups', { name, memberIds });
  }
}
