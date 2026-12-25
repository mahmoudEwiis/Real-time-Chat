import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Icon } from '../../../shared/components/icon';
import { Attachment } from '../models/chat.models';
import { AttachmentService } from '../services/attachment.service';

/** An image of a message. It is loaded when it comes into view. The parent decides its size. */
@Component({
  selector: 'app-attachment-image',
  imports: [Icon],
  template: `
    @if (url(); as url) {
      <img
        class="size-full"
        [class]="fit() === 'cover' ? 'object-cover' : 'object-contain'"
        [src]="url"
        [alt]="t('attachments.photo')"
      />
    } @else {
      <span class="grid size-full place-content-center justify-items-center gap-1 text-ink-muted">
        <app-icon name="image" />
        @if (failed()) {
          <span class="px-2 text-center text-sm">{{ t('attachments.not_loaded') }}</span>
        } @else {
          <span class="sr-only">{{ t('attachments.loading') }}</span>
        }
      </span>
    }
  `,
  host: { class: 'block overflow-hidden' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttachmentImage {
  readonly attachment = input.required<Attachment>();
  readonly fit = input<'cover' | 'contain'>('cover');

  private readonly service = inject(AttachmentService);
  private readonly visible = signal(false);
  private readonly content = rxResource({
    params: () => (this.visible() ? this.attachment().id : undefined),
    stream: ({ params: id }) => this.service.load(id),
  });

  protected readonly t = inject(I18nService).t;
  protected readonly url = signal<string | null>(null);
  readonly failed = computed(() => this.content.status() === 'error');

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        this.visible.set(true);
        observer.disconnect();
      }
    });
    observer.observe(element);
    inject(DestroyRef).onDestroy(() => observer.disconnect());

    effect((onCleanup) => {
      if (this.content.hasValue()) {
        const url = URL.createObjectURL(this.content.value());
        this.url.set(url);
        onCleanup(() => {
          URL.revokeObjectURL(url);
          this.url.set(null);
        });
      }
    });
  }

  retry(): void {
    this.content.reload();
  }
}
