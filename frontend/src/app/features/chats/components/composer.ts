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
import { AttachmentTray } from './attachment-tray';
import { MessagePreview } from './message-preview';
import { MessageQuote } from './message-quote';
import { MAX_ATTACHMENTS } from '../stores/attachment-draft';
import { Thread } from '../stores/thread';

const MAX_LENGTH = 4000;

/** Where messages are written. */
@Component({
  selector: 'app-composer',
  imports: [AttachmentTray, ErrorMessage, Icon, MessagePreview, MessageQuote, Tooltip],
  template: `
    <form
      class="px-3 pt-1 pb-3 lg:px-4"
      (submit)="$event.preventDefault(); send(field); field.focus()"
    >
      <div
        class="rounded-3xl border border-line bg-surface p-1 shadow-xs has-[textarea:focus-visible]:border-brand"
      >
        @if (thread().edit(); as edit) {
          <div class="flex items-center gap-2 ps-3">
            <app-icon class="text-brand" name="edit" />
            <div class="min-w-0 flex-1 text-sm">
              <p class="font-semibold text-brand">{{ t('edits.title') }}</p>
              <app-message-preview
                class="text-ink-muted"
                [body]="edit.message.body"
                [attachment]="edit.message.attachments[0]"
              />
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
          <div class="flex items-center gap-2 ps-3 pt-1">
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
        @if (canAttach() && thread().attachments.files().length > 0) {
          <app-attachment-tray
            class="block px-2 pt-2"
            [draft]="thread().attachments"
            (removed)="focus()"
          />
        }
        <div class="flex items-end gap-1">
          @if (canAttach()) {
            <!-- The input stays in the page for keyboards and screen readers; the label is its button. -->
            <label
              class="button-icon relative rounded-full text-ink-muted hover:text-brand has-focus-visible:outline-2 has-focus-visible:outline-brand"
              appTooltipSide="top"
              [appTooltip]="t('attachments.add')"
            >
              <input
                type="file"
                multiple
                class="sr-only"
                [attr.aria-label]="t('attachments.add')"
                #files
                (change)="attach(files.files); files.value = ''"
              />
              <app-icon name="attach" />
            </label>
          }
          <label class="sr-only" for="message">{{ t('composer.label') }}</label>
          <textarea
            id="message"
            rows="1"
            dir="auto"
            class="field-sizing-content max-h-40 min-h-12 w-full min-w-0 flex-1 resize-none bg-transparent px-2 py-3 text-base outline-none placeholder:text-ink-muted"
            aria-describedby="message-problem"
            [attr.aria-invalid]="tooLong()"
            [placeholder]="t('composer.label')"
            [value]="text()"
            [readOnly]="thread().edit()?.saving"
            #field
            (input)="onInput(field.value)"
            (paste)="onPaste($event)"
            (keydown.enter)="onEnter($event, field)"
            (keydown.escape)="cancel()"
          ></textarea>
          <button
            type="submit"
            class="button-primary grid size-12 shrink-0 place-items-center rounded-full px-0"
            appTooltipSide="top"
            [disabled]="thread().edit()?.saving"
            [appTooltip]="t(thread().edit() ? 'edits.save' : 'composer.send')"
            [attr.aria-label]="t(thread().edit() ? 'edits.save' : 'composer.send')"
          >
            <app-icon [name]="thread().edit() ? 'check' : 'send'" />
          </button>
        </div>
      </div>
      <p id="message-problem" role="status" class="px-4 text-sm text-danger">
        @if (tooLong()) {
          {{ t('composer.too_long', { length: body().length, max: maxLength }) }}
        }
      </p>
      <p role="status" class="px-4 text-sm text-ink-muted">
        @if (canAttach()) {
          @if (thread().attachments.full()) {
            {{ t('attachments.too_many', { max: maxAttachments }) }}
          } @else if (thread().attachments.uploading()) {
            {{ t('attachments.uploading') }}
          }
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
  protected readonly maxAttachments = MAX_ATTACHMENTS;
  protected readonly text = computed(() => this.thread().edit()?.text ?? this.thread().draft());
  protected readonly body = computed(() => this.text().trim());
  protected readonly tooLong = computed(() => this.body().length > MAX_LENGTH);

  /** The files of a message cannot be changed after it was sent. */
  readonly canAttach = computed(() => this.thread().edit() === null);

  attach(files: FileList | null | undefined): void {
    if (files && files.length > 0 && this.canAttach()) {
      this.thread().attachments.add([...files]);
      this.focus();
    }
  }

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

  /** For screenshots and copied files. Office programs add a picture of copied text, which stays a text. */
  protected onPaste(event: ClipboardEvent): void {
    const data = event.clipboardData;
    if (data && data.files.length > 0 && !data.types.includes('text/plain')) {
      event.preventDefault();
      this.attach(data.files);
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
    if (this.thread().edit() !== null) {
      if (this.body() !== '' && !this.tooLong()) {
        void this.thread().saveEdit();
      }
      return;
    }

    const { files, ready } = this.thread().attachments;
    if ((this.body() === '' && files().length === 0) || this.tooLong() || !ready()) {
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
