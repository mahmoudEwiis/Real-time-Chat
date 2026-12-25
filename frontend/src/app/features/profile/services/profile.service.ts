import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { HttpService } from '../../../core/api/services/http.service';
import { User } from '../../../core/auth/models/auth.models';
import { AuthStore } from '../../../core/auth/stores/auth.store';

/** Photos can be large, and mobile connections slow. */
const UPLOAD_TIMEOUT = 120_000;

export interface UpdateProfileRequest {
  readonly displayName: string;
  readonly bio: string;
}

/** Changes the signed-in user's own account, here and on the server. */
@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly http = inject(HttpService);
  private readonly auth = inject(AuthStore);

  update(request: UpdateProfileRequest): Promise<User> {
    return this.save(this.http.put<User>(['users', 'me'], request));
  }

  setAvatar(image: File): Promise<User> {
    const body = new FormData();
    body.append('file', image);
    return this.save(
      this.http.put<User>(['users', 'me', 'avatar'], body, { timeout: UPLOAD_TIMEOUT }),
    );
  }

  removeAvatar(): Promise<User> {
    return this.save(this.http.delete<User>(['users', 'me', 'avatar']));
  }

  private async save(request: Observable<User>): Promise<User> {
    const user = await firstValueFrom(request);
    this.auth.updateUser(user);
    return user;
  }
}
