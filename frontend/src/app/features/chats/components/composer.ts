import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { ErrorMessage } from '../../../core/api/components/error-message';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Icon } from '../../../shared/components/icon';
import { Tooltip } from '../../../shared/directives/tooltip';
import { ChatLiveService } from '../services/chat-live.service';
import { MessageQuote } from './message-quote';
import { Thread } from '../stores/thread';

const MAX_LENGTH = 4000;

/** Where messages are written. */
@Component({
  selector: 'app-composer',
  imports: [ErrorMessage, Icon, MessageQuote, Tooltip],
  template: `
    <form
      class="border-t border-line bg-surface p-3"
      (submit)="$event.preventDefault(); send(field); field.focus()"
    >
      @if (thread().edit(); as edit) {
        <div class="mb-2 flex items-center gap-2">
          <app-icon class="text-brand" name="edit" />
          <div class="min-w-0 flex-1 text-sm">
            <p class="font-semibold text-brand">{{ t('edits.title') }}</p>
            <p dir="auto" class="truncate text-ink-muted">{{ edit.message.body }}</p>
          </div>
          <button
            type="button"
            class="button-icon"
            appTooltipSide="top"
            [appTooltip]="t('edits.cancel')"
            [attr.aria-label]="t('edits.cancel')"
            (click)="cancel()"
          >
            <app-icon name="close" />
          </button>
        </div>
      } @else if (thread().replyingTo(); as message) {
        <div class="mb-2 flex items-center gap-2">
          <span class="sr-only">{{ t('replies.label') }}</span>
          <app-message-quote class="min-w-0 flex-1" [message]="message" />
          <button
            type="button"
            class="button-icon"
            appTooltipSide="top"
            [appTooltip]="t('replies.cancel')"
            [attr.aria-label]="t('replies.cancel')"
            (click)="cancel()"
          >
            <app-icon name="close" />
          </button>
        </div>
      }
      <div class="flex items-end gap-2">
        <label class="sr-only" for="message">{{ t('composer.label') }}</label>
        <textarea
          id="message"
          rows="1"
          dir="auto"
          class="field-sizing-content max-h-40 min-h-12 w-full min-w-0 flex-1 resize-none rounded-lg border border-line-strong bg-surface px-3 py-2.5 text-base"
          aria-describedby="message-problem"
          [attr.aria-invalid]="tooLong()"
          [placeholder]="t('composer.label')"
          [value]="text()"
          [readOnly]="thread().edit()?.saving"
          #field
          (input)="onInput(field.value)"
          (keydown.enter)="onEnter($event, field)"
          (keydown.escape)="cancel()"
        ></textarea>
        <button
          type="submit"
          class="button-primary grid w-12 shrink-0 place-items-center px-0"
          appTooltipSide="top"
          [disabled]="thread().edit()?.saving"
          [appTooltip]="t(thread().edit() ? 'edits.save' : 'composer.send')"
          [attr.aria-label]="t(thread().edit() ? 'edits.save' : 'composer.send')"
        >
          <app-icon [name]="thread().edit() ? 'check' : 'send'" />
        </button>
      </div>
      <p id="message-problem" role="status" class="text-sm text-danger">
        @if (tooLong()) {
          {{ t('composer.too_long', { length: body().length, max: maxLength }) }}
        }
      </p>
      <app-error-message [error]="thread().edit()?.error" />
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Composer {
  readonly thread = input.required<Thread>();
  readonly sent = output();

  private readonly field = viewChild.required<ElementRef<HTMLTextAreaElement>>('field');
  private readonly live = inject(ChatLiveService);
  private readonly window = inject(DOCUMENT).defaultView;
  protected readonly t = inject(I18nService).t;
  protected readonly maxLength = MAX_LENGTH;
  protected readonly text = computed(() => this.thread().edit()?.text ?? this.thread().draft());
  protected readonly body = computed(() => this.text().trim());
  protected readonly tooLong = computed(() => this.body().length > MAX_LENGTH);

  focus(): void {
    this.field().nativeElement.focus();
  }

  protected cancel(): void {
    const thread = this.thread();
    if (thread.edit() === null) {
      thread.replyingTo.set(null);
    } else {
      thread.cancelEdit();
    }
    this.focus();
  }

  protected onInput(text: string): void {
    if (this.thread().edit() !== null) {
      this.thread().changeEdit(text);
      return;
    }

    this.thread().draft.set(text);
    if (this.body() !== '') {
      this.live.typing(this.thread().conversationId);
    }
  }

  /** Shift and Enter starts a new line. Touch keyboards have no such keys, so there Enter does. */
  protected onEnter(event: Event, field: HTMLTextAreaElement): void {
    const key = event as KeyboardEvent;
    // Enter also confirms a suggestion of an input method, which Safari only reports as 229.
    const composing = key.isComposing || key.keyCode === 229;
    if (composing || this.window?.matchMedia('(hover: none)').matches) {
      return;
    }

    key.preventDefault();
    this.send(field);
  }

  protected send(field: HTMLTextAreaElement): void {
    if (this.body() === '' || this.tooLong()) {
      return;
    }

    if (this.thread().edit() !== null) {
      void this.thread().saveEdit();
      return;
    }

    this.thread().send(this.body());
    this.live.stoppedTyping();
    this.thread().draft.set('');
    // The binding misses this when the text was typed after the last rendering.
    field.value = '';
    this.sent.emit();
  }
}
