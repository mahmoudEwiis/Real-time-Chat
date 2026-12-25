import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { Icon } from '../../../../shared/components/icon/icon';
import { Tooltip } from '../../../../shared/directives/tooltip';
import { BlockDialog } from '../../../blocks/components/block-dialog/block-dialog';
import { BlockedNotice } from '../../../blocks/components/blocked-notice/blocked-notice';
import { ReportDialog } from '../../../reports/components/report-dialog/report-dialog';
import { PresenceText } from '../../components/presence-text/presence-text';
import { ConversationStore } from '../../stores/conversation.store';

/** Who the other person of a direct conversation is. */
@Component({
  selector: 'app-contact-details',
  imports: [
    Avatar,
    BlockDialog,
    BlockedNotice,
    ErrorMessage,
    Icon,
    PresenceText,
    ReportDialog,
    RouterLink,
    Tooltip,
  ],
  templateUrl: './contact-details.html',
  styleUrl: './contact-details.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContactDetails {
  /** From the address. */
  readonly id = input.required<string>();

  private readonly conversations = inject(ConversationStore);
  private readonly injector = inject(Injector);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  protected readonly t = inject(I18nService).t;

  protected readonly loaded = rxResource({
    params: () => this.id(),
    stream: ({ params: id }) => this.conversations.loadOne(id),
  });
  /** The list is told about changes, so what it knows comes first. */
  protected readonly conversation = computed(
    () =>
      this.conversations.find(this.id()) ?? (this.loaded.hasValue() ? this.loaded.value() : null),
  );

  protected onBlockChanged(): void {
    // The live connection may be interrupted, so do not wait for its event.
    this.loaded.reload();
    // The button that was pressed disappears.
    afterNextRender(() => this.heading().nativeElement.focus(), { injector: this.injector });
  }
}
