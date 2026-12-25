import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { TranslationKey } from '../../../../core/i18n/models/translation.models';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Dialog } from '../../../../shared/components/dialog/dialog';
import {
  REPORT_DETAILS_MAX_LENGTH,
  REPORT_REASONS,
  ReportReason,
  ReportTarget,
} from '../../models/report.models';
import { ReportService } from '../../services/report.service';

const REASON_LABELS: Readonly<Record<ReportReason, TranslationKey>> = {
  spam: 'reports.spam',
  harassment: 'reports.harassment',
  inappropriate: 'reports.inappropriate',
  impersonation: 'reports.impersonation',
  other: 'reports.other',
};

/** Asks why the user reports a message or a person, and says when the report has arrived. */
@Component({
  selector: 'app-report-dialog',
  imports: [Dialog, ErrorMessage],
  templateUrl: './report-dialog.html',
  styleUrl: './report-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportDialog {
  private readonly reports = inject(ReportService);
  private readonly injector = inject(Injector);
  private readonly close = viewChild.required<ElementRef<HTMLElement>>('close');
  private readonly reasonList = viewChild<ElementRef<HTMLElement>>('reasonList');
  private readonly target = signal<ReportTarget | null>(null);
  protected readonly t = inject(I18nService).t;
  protected readonly dialog = viewChild.required(Dialog);
  protected readonly reasons = REPORT_REASONS.map((value) => ({
    value,
    label: REASON_LABELS[value],
  }));
  protected readonly maxLength = REPORT_DETAILS_MAX_LENGTH;

  protected readonly reason = signal<ReportReason | null>(null);
  protected readonly details = signal('');
  /** The user tried to send it without a reason. */
  protected readonly missing = signal(false);
  protected readonly busy = signal(false);
  protected readonly sent = signal(false);
  protected readonly error = signal<unknown>(null);

  protected readonly heading = computed(() => {
    const target = this.target();
    return target?.kind === 'user'
      ? this.t('reports.user', { name: target.name })
      : this.t('reports.message');
  });
  protected readonly explanation = computed(() => {
    const target = this.target();
    return target === null
      ? ''
      : this.t(target.kind === 'user' ? 'reports.user_text' : 'reports.message_text', {
          name: target.name,
        });
  });

  ask(target: ReportTarget): void {
    this.target.set(target);
    this.reason.set(null);
    this.details.set('');
    this.missing.set(false);
    this.sent.set(false);
    this.error.set(null);
    this.dialog().open();
  }

  protected choose(reason: ReportReason): void {
    this.reason.set(reason);
    this.missing.set(false);
  }

  protected async send(): Promise<void> {
    const target = this.target();
    const reason = this.reason();
    if (target === null || this.busy()) {
      return;
    }
    if (reason === null) {
      this.missing.set(true);
      this.reasonList()?.nativeElement.querySelector('input')?.focus();
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.reports.report(target, reason, this.details().trim()));
      // The user may have closed it, and asked about something else, before the answer arrived.
      if (this.target() === target) {
        this.sent.set(true);
        // The button that was pressed disappears.
        afterNextRender(() => this.close().nativeElement.focus(), { injector: this.injector });
      }
    } catch (error) {
      if (this.target() === target) {
        this.error.set(error);
      }
    } finally {
      this.busy.set(false);
    }
  }
}
