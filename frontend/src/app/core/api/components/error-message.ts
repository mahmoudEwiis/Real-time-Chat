import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../../i18n/services/i18n.service';
import { TranslationKey } from '../../i18n/models/translation.models';
import en from '../../i18n/translations/en.json';
import { ApiError } from '../models/api-error';

/**
 * Explains a failed action in the page, next to what caused it. Keep the element in the template
 * and only change its input: screen readers announce text that appears inside an existing alert.
 */
@Component({
  selector: 'app-error-message',
  template: `
    <div role="alert">
      @if (message(); as text) {
        <p class="rounded-lg border border-danger px-3 py-2 text-sm text-danger">{{ text }}</p>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ErrorMessage {
  readonly error = input.required<unknown>();

  private readonly t = inject(I18nService).t;

  protected readonly message = computed(() => {
    const error = this.error();
    return error === null || error === undefined ? null : this.t(errorKey(error));
  });
}

/** Finds the translation for an error. Codes without their own text get a general one. */
export function errorKey(error: unknown): TranslationKey {
  const key = error instanceof ApiError ? `errors.${error.code}` : '';
  return Object.hasOwn(en, key) ? (key as TranslationKey) : 'errors.unknown';
}
