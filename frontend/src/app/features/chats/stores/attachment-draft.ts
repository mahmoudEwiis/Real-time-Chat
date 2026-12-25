import { computed, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { ApiError } from '../../../core/api/models/api-error';
import { Attachment } from '../models/chat.models';
import { AttachmentService } from '../services/attachment.service';

/** The same limits as in the API. */
export const MAX_ATTACHMENTS = 10;
const MAX_BYTES = 20 * 1024 * 1024;

/** The API makes these smaller. Everything else is sent as it is. */
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const SIMULTANEOUS_UPLOADS = 3;

/** A file that the user has chosen for the message they are writing. */
export interface DraftFile {
  readonly id: string;
  readonly file: File;
  /** Shows an image without downloading it again. */
  readonly previewUrl: string | null;
  /** From 0 to 1. */
  readonly progress: number;
  /** Set when the upload is complete. */
  readonly attachment: Attachment | null;
  readonly error: unknown;
  readonly canRetry: boolean;
}

/** The files of a message that has not been sent. They are uploaded while the user is writing. */
export class AttachmentDraft {
  private readonly items = signal<readonly DraftFile[]>([]);
  private readonly tooMany = signal(false);
  private readonly uploads = new Map<string, Subscription>();

  readonly files = this.items.asReadonly();
  /** Whether some of the last files were left out, because there were too many. */
  readonly full = this.tooMany.asReadonly();
  readonly uploading = computed(() =>
    this.items().some((item) => item.attachment === null && item.error === null),
  );
  /** Whether nothing stands in the way of sending the message. */
  readonly ready = computed(() => this.items().every((item) => item.attachment !== null));

  constructor(private readonly service: AttachmentService) {}

  add(files: readonly File[]): void {
    const accepted = files.slice(0, MAX_ATTACHMENTS - this.items().length);
    this.tooMany.set(accepted.length < files.length);
    this.items.update((items) => [
      ...items,
      ...accepted.map((file) => {
        // The server would only refuse it after the whole upload.
        const isValid = file.size > 0 && file.size <= MAX_BYTES;
        return {
          id: crypto.randomUUID(),
          file,
          previewUrl: isValid && IMAGE_TYPES.includes(file.type) ? URL.createObjectURL(file) : null,
          progress: 0,
          attachment: null,
          error: isValid ? null : new ApiError(400, 'attachments.invalid_file'),
          canRetry: isValid,
        };
      }),
    ]);
    this.uploadNext();
  }

  retry(id: string): void {
    this.update(id, { error: null, progress: 0 });
    this.uploadNext();
  }

  remove(id: string): void {
    this.discard(this.items().filter((item) => item.id === id));
    this.uploadNext();
  }

  /** Returns what was uploaded, and starts an empty draft. */
  take(): readonly Attachment[] {
    const attachments = this.items().flatMap(({ attachment }) => attachment ?? []);
    this.clear();
    return attachments;
  }

  /** The server deletes files that were uploaded but never sent. */
  clear(): void {
    this.discard(this.items());
  }

  private uploadNext(): void {
    const waiting = this.items().filter(
      ({ id, attachment, error }) => attachment === null && error === null && !this.uploads.has(id),
    );
    for (const { id, file } of waiting.slice(0, SIMULTANEOUS_UPLOADS - this.uploads.size)) {
      const upload = new Subscription();
      this.uploads.set(id, upload);
      const finish = (change: Partial<DraftFile>) => {
        this.uploads.delete(id);
        this.update(id, change);
        this.uploadNext();
      };
      upload.add(
        this.service.upload(file).subscribe({
          next: ({ progress, result }) => {
            if (result === null) {
              this.update(id, { progress });
            } else {
              finish({ progress: 1, attachment: result });
            }
          },
          error: (error: unknown) =>
            finish({ error, canRetry: !(error instanceof ApiError && error.status === 400) }),
        }),
      );
    }
  }

  private update(id: string, change: Partial<DraftFile>): void {
    this.items.update((items) =>
      items.map((item) => (item.id === id ? { ...item, ...change } : item)),
    );
  }

  private discard(files: readonly DraftFile[]): void {
    this.tooMany.set(false);
    this.items.update((items) => items.filter((item) => !files.includes(item)));
    for (const { id, previewUrl } of files) {
      this.uploads.get(id)?.unsubscribe();
      this.uploads.delete(id);
      if (previewUrl !== null) {
        URL.revokeObjectURL(previewUrl);
      }
    }
  }
}
