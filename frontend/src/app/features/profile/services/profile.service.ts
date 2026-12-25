import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { User } from '../../../core/auth/auth.models';
import { AuthStore } from '../../../core/auth/auth.store';

export interface UpdateProfileRequest {
  readonly displayName: string;
  readonly bio: string;
}

/** Changes the signed-in user's own account, here and on the server. */
@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthStore);

  update(request: UpdateProfileRequest): Promise<User> {
    return this.save(this.http.put<User>('/api/users/me', request));
  }

  setAvatar(image: File): Promise<User> {
    const body = new FormData();
    body.append('file', image);
    return this.save(this.http.put<User>('/api/users/me/avatar', body));
  }

  removeAvatar(): Promise<User> {
    return this.save(this.http.delete<User>('/api/users/me/avatar'));
  }

  private async save(request: Observable<User>): Promise<User> {
    const user = await firstValueFrom(request);
    this.auth.updateUser(user);
    return user;
  }
}
