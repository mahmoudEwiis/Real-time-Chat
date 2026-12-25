import { DOCUMENT, Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { HttpService, UploadProgress } from '../../../core/api/services/http.service';
import { Attachment } from '../models/chat.models';

/** Files can be large, and mobile connections slow. */
const TRANSFER_TIMEOUT = 10 * 60_000;

/** Uploads and downloads the files of messages. */
@Injectable({ providedIn: 'root' })
export class AttachmentService {
  private readonly http = inject(HttpService);
  private readonly document = inject(DOCUMENT);

  /** Sending a message with the id of the result shares the file. Unsubscribing stops the upload. */
  upload(file: File): Observable<UploadProgress<Attachment>> {
    return this.http.upload<Attachment>(['attachments'], file, { timeout: TRANSFER_TIMEOUT });
  }

  /** An image element cannot say who the user is, so the content has to be loaded like this. */
  load(id: string): Observable<Blob> {
    return this.http.getFile(['attachments', id], { timeout: TRANSFER_TIMEOUT });
  }

  /** Saves the file on the user's device. */
  async download({ id, fileName }: Attachment): Promise<void> {
    const url = URL.createObjectURL(await firstValueFrom(this.load(id)));
    const link = this.document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    // The browser has to start reading it first.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
