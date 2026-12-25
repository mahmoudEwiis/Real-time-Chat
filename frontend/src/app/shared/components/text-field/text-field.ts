import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FieldTree, FormField, ValidationError } from '@angular/forms/signals';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { TranslationKey } from '../../../core/i18n/models/translation.models';
import en from '../../../core/i18n/translations/en.json';
import { Tooltip } from '../../directives/tooltip';
import { Icon } from '../icon/icon';

/** A labelled text input that explains what is wrong with its value. */
@Component({
  selector: 'app-text-field',
  imports: [FormField, Icon, Tooltip],
  templateUrl: './text-field.html',
  styleUrl: './text-field.css',
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TextField {
  readonly field = input.required<FieldTree<string>>();
  /** Also the id of the input. Must be unique on the page and stable, or autofill stops working. */
  readonly name = input.required<string>();
  readonly label = input.required<TranslationKey>();
  readonly autocomplete = input.required<string>();
  readonly type = input<'text' | 'email' | 'password'>('text');
  readonly hint = input<TranslationKey>();
  /** Human text in any language, as opposed to identifiers such as emails. */
  readonly prose = input(false);
  /** Several lines of human text. */
  readonly multiline = input(false);
  /** Whether the user has tried to submit the form, which also reveals errors in untouched fields. */
  readonly submitted = input(false);

  protected readonly t = inject(I18nService).t;
  protected readonly revealed = signal(false);
  protected readonly messageId = computed(() => `${this.name()}-message`);

  /** Appears after the user leaves an edited field, never while they are still typing in it. */
  protected readonly error = computed(() => {
    const state = this.field()();
    const visible = state.touched() && (state.dirty() || this.submitted());
    const error = visible ? state.errors()[0] : undefined;
    return error === undefined ? null : this.describe(error);
  });

  private describe(error: ValidationError): string {
    const state = this.field()();

    switch (error.kind) {
      case 'required':
        return this.t('validation.required');
      case 'email':
        return this.t('validation.email');
      case 'minLength':
        return this.t('validation.min_length', { min: state.minLength?.() ?? '' });
      case 'maxLength':
        return this.t('validation.max_length', { max: state.maxLength?.() ?? '' });
      default: {
        // Other rules name their own translation.
        const key = error.message ?? '';
        return this.t(Object.hasOwn(en, key) ? (key as TranslationKey) : 'validation.invalid');
      }
    }
  }
}
