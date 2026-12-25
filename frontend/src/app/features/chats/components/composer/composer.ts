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
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Icon } from '../../../../shared/components/icon/icon';
import { Tooltip } from '../../../../shared/directives/tooltip';
import { ChatLiveService } from '../../services/chat-live.service';
import { AttachmentTray } from '../attachment-tray/attachment-tray';
import { MessagePreview } from '../message-preview/message-preview';
import { MessageQuote } from '../message-quote/message-quote';
import { MAX_ATTACHMENTS } from '../../stores/attachment-draft';
import { Thread } from '../../stores/thread';

const MAX_LENGTH = 4000;

/** Where messages are written. */
@Component({
  selector: 'app-composer',
  imports: [AttachmentTray, ErrorMessage, Icon, MessagePreview, MessageQuote, Tooltip],
  templateUrl: './composer.html',
  styleUrl: './composer.css',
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
