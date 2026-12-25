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
  imports: [Icon, MessageQuote, Tooltip],
  template: `
    <form
      class="border-t border-line bg-surface p-3"
      (submit)="$event.preventDefault(); send(field); field.focus()"
    >
      @if (thread().replyingTo(); as message) {
        <div class="mb-2 flex items-center gap-2">
          <span class="sr-only">{{ t('replies.label') }}</span>
          <app-message-quote class="min-w-0 flex-1" [message]="message" />
          <button
            type="button"
            class="button-icon"
            appTooltipSide="top"
            [appTooltip]="t('replies.cancel')"
            [attr.aria-label]="t('replies.cancel')"
            (click)="cancelReply()"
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
          [value]="thread().draft()"
          #field
          (input)="onInput(field.value)"
          (keydown.enter)="onEnter($event, field)"
          (keydown.escape)="cancelReply()"
        ></textarea>
        <button
          type="submit"
          class="button-primary grid w-12 shrink-0 place-items-center px-0"
          appTooltipSide="top"
          [appTooltip]="t('composer.send')"
          [attr.aria-label]="t('composer.send')"
        >
          <app-icon name="send" />
        </button>
      </div>
      <p id="message-problem" role="status" class="text-sm text-danger">
        @if (tooLong()) {
          {{ t('composer.too_long', { length: body().length, max: maxLength }) }}
        }
      </p>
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
  protected readonly body = computed(() => this.thread().draft().trim());
  protected readonly tooLong = computed(() => this.body().length > MAX_LENGTH);

  focus(): void {
    this.field().nativeElement.focus();
  }

  protected cancelReply(): void {
    this.thread().replyingTo.set(null);
    this.focus();
  }

  protected onInput(text: string): void {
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

    this.thread().send(this.body());
    this.live.stoppedTyping();
    this.thread().draft.set('');
    // The binding misses this when the text was typed after the last rendering.
    field.value = '';
    this.sent.emit();
  }
}
