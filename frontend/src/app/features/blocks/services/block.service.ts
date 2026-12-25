import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { HttpService } from '../../../core/api/services/http.service';
import { UserProfile } from '../../chats/models/chat.models';

/** The people whom the user does not want to hear from. */
@Injectable({ providedIn: 'root' })
export class BlockService {
  private readonly http = inject(HttpService);

  /** The latest one comes first. */
  list(): Observable<readonly UserProfile[]> {
    return this.http.get<readonly UserProfile[]>(['blocks']);
  }

  block(userId: string): Observable<void> {
    return this.http.put<void>(['blocks', userId]);
  }

  unblock(userId: string): Observable<void> {
    return this.http.delete<void>(['blocks', userId]);
  }
}
