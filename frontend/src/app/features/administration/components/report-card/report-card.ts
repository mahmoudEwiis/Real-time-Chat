import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { shortTime } from '../../../../shared/utils/time';
import { REPORT_REASON_LABELS } from '../../../reports/models/report.models';
import { Report } from '../../models/administration.models';

/** One report, with what the administrator can do about it. */
@Component({
  selector: 'app-report-card',
  imports: [Avatar, ErrorMessage],
  templateUrl: './report-card.html',
  styleUrl: './report-card.css',
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportCard {
  readonly report = input.required<Report>();
  readonly busy = input(false);
  readonly error = input<unknown>(null);

  readonly resolve = output();
  readonly reopen = output();
  readonly startSuspension = output();
  readonly endSuspension = output();

  private readonly i18n = inject(I18nService);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  protected readonly t = this.i18n.t;
  protected readonly user = computed(() => this.report().reportedUser);
  protected readonly reason = computed(() => this.t(REPORT_REASON_LABELS[this.report().reason]));
  protected readonly time = computed(() =>
    shortTime(this.report().reportedAt, this.i18n.language()),
  );
  protected readonly resolution = computed(() => {
    const resolution = this.report().resolution;
    return (
      resolution &&
      this.t('administration.resolved_by', {
        name: `@${resolution.resolvedBy}`,
        time: shortTime(resolution.resolvedAt, this.i18n.language()),
      })
    );
  });
  /** Only worth telling when there are others than this one. */
  protected readonly hasOtherReports = computed(
    () => this.user().openReports > (this.report().resolution === null ? 1 : 0),
  );

  focus(): void {
    this.heading().nativeElement.focus();
  }
}
