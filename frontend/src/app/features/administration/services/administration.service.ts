import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { HttpService } from '../../../core/api/services/http.service';
import { CursorPage } from '../../chats/models/chat.models';
import { Report, ReportStatus } from '../models/administration.models';

/** What only administrators can do. All changes are safe to repeat. */
@Injectable({ providedIn: 'root' })
export class AdministrationService {
  private readonly http = inject(HttpService);

  /** The latest report comes first. */
  listReports(status: ReportStatus, cursor?: string): Observable<CursorPage<Report>> {
    return this.http.get<CursorPage<Report>>(['administration', 'reports'], {
      query: { status, cursor },
    });
  }

  resolveReport(id: string): Observable<void> {
    return this.http.put<void>(['administration', 'reports', id, 'resolution']);
  }

  reopenReport(id: string): Observable<void> {
    return this.http.delete<void>(['administration', 'reports', id, 'resolution']);
  }

  suspendUser(id: string): Observable<void> {
    return this.http.put<void>(['administration', 'users', id, 'suspension']);
  }

  endSuspension(id: string): Observable<void> {
    return this.http.delete<void>(['administration', 'users', id, 'suspension']);
  }
}
