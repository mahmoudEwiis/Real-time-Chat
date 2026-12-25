import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { HttpService } from '../../../core/api/services/http.service';
import { ReportReason, ReportTarget } from '../models/report.models';

/** Brings messages and people to the attention of the administrators. */
@Injectable({ providedIn: 'root' })
export class ReportService {
  private readonly http = inject(HttpService);

  /** Reporting the same thing again replaces the earlier report. */
  report(target: ReportTarget, reason: ReportReason, details: string): Observable<void> {
    const path = ['reports', target.kind === 'message' ? 'messages' : 'users', target.id] as const;
    return this.http.put<void>(path, { reason, details });
  }
}
