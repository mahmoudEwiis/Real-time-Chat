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
  viewChildren,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Observable, firstValueFrom } from 'rxjs';
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { UserProfile } from '../../../chats/models/chat.models';
import { ReportCard } from '../../components/report-card/report-card';
import { SuspendDialog } from '../../components/suspend-dialog/suspend-dialog';
import { Report, ReportStatus, ReportedUser } from '../../models/administration.models';
import { AdministrationService } from '../../services/administration.service';

/** Where administrators read what people have reported, and act on it. */
@Component({
  selector: 'app-reports',
  imports: [EmptyState, ErrorMessage, ReportCard, SuspendDialog],
  templateUrl: './reports.html',
  styleUrl: './reports.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Reports {
  private readonly administration = inject(AdministrationService);
  private readonly injector = inject(Injector);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly cards = viewChildren(ReportCard);
  protected readonly t = inject(I18nService).t;
  protected readonly options = [
    { value: 'open', label: 'administration.open' },
    { value: 'resolved', label: 'administration.resolved' },
  ] as const;

  protected readonly status = signal<ReportStatus>('open');
  protected readonly reports = rxResource({
    params: () => this.status(),
    stream: ({ params }) => this.administration.listReports(params),
  });
  protected readonly page = computed(() => (this.reports.hasValue() ? this.reports.value() : null));
  protected readonly loadingMore = signal(false);
  protected readonly moreError = signal<unknown>(null);

  protected readonly busy = signal(false);
  /** The report whose last action failed. */
  protected readonly failure = signal<{ reportId: string; error: unknown } | null>(null);
  /** What the last action did, because the report may have left the list. */
  protected readonly result = signal('');

  protected show(status: ReportStatus): void {
    this.status.set(status);
    this.result.set('');
    this.failure.set(null);
    this.moreError.set(null);
  }

  protected async resolve(report: Report): Promise<void> {
    await this.move(report, this.administration.resolveReport(report.id), -1);
  }

  protected async reopen(report: Report): Promise<void> {
    await this.move(report, this.administration.reopenReport(report.id), 1);
  }

  protected showSuspended(user: UserProfile): void {
    this.updateUser(user.id, () => ({ suspendedAt: new Date().toISOString() }));
    this.result.set(this.t('administration.done_suspended', { name: user.displayName }));
  }

  protected async endSuspension(report: Report): Promise<void> {
    const { id, displayName } = report.reportedUser.profile;
    if (await this.run(report, this.administration.endSuspension(id))) {
      this.updateUser(id, () => ({ suspendedAt: null }));
      this.result.set(this.t('administration.done_suspension_ended', { name: displayName }));
    }
  }

  protected async loadMore(): Promise<void> {
    const status = this.status();
    const cursor = this.page()?.nextCursor;
    if (!cursor || this.loadingMore()) {
      return;
    }

    this.loadingMore.set(true);
    this.moreError.set(null);
    try {
      const next = await firstValueFrom(this.administration.listReports(status, cursor));
      // The administrator may be looking at the other list by now.
      if (this.page()?.nextCursor === cursor) {
        this.reports.update((page) => page && { ...next, items: [...page.items, ...next.items] });
      }
    } catch (error) {
      if (this.page()?.nextCursor === cursor) {
        this.moreError.set(error);
      }
    } finally {
      this.loadingMore.set(false);
    }
  }

  /** The report belongs in the other list now. */
  private async move(report: Report, change: Observable<void>, openReports: 1 | -1): Promise<void> {
    const status = this.status();
    if (!(await this.run(report, change)) || this.status() !== status) {
      return;
    }

    const index = this.page()?.items.findIndex((item) => item.id === report.id) ?? -1;
    this.reports.update(
      (page) => page && { ...page, items: page.items.filter((item) => item.id !== report.id) },
    );
    this.updateUser(report.reportedUser.profile.id, (user) => ({
      openReports: user.openReports + openReports,
    }));
    this.result.set(
      this.t(openReports < 0 ? 'administration.done_resolved' : 'administration.done_reopened'),
    );
    // The button that was pressed is gone. Continue with the report that took its place.
    afterNextRender(
      () => {
        const next = this.cards()[index] ?? this.cards().at(-1);
        if (next) {
          next.focus();
        } else {
          this.heading().nativeElement.focus();
        }
      },
      { injector: this.injector },
    );
    if (this.page()?.items.length === 0) {
      await this.loadMore();
    }
  }

  /** Returns whether it worked. Otherwise, the report shows why it did not. */
  private async run(report: Report, change: Observable<void>): Promise<boolean> {
    this.busy.set(true);
    this.failure.set(null);
    this.result.set('');
    try {
      await firstValueFrom(change);
      return true;
    } catch (error) {
      this.failure.set({ reportId: report.id, error });
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  /** Several reports can be about the same person. */
  private updateUser(id: string, change: (user: ReportedUser) => Partial<ReportedUser>): void {
    this.reports.update(
      (page) =>
        page && {
          ...page,
          items: page.items.map((item) =>
            item.reportedUser.profile.id === id
              ? { ...item, reportedUser: { ...item.reportedUser, ...change(item.reportedUser) } }
              : item,
          ),
        },
    );
  }
}
