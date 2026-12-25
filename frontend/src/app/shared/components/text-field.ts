import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FieldTree, FormField, ValidationError } from '@angular/forms/signals';
import { I18nService } from '../../core/i18n/services/i18n.service';
import { TranslationKey } from '../../core/i18n/models/translation.models';
import en from '../../core/i18n/translations/en.json';
import { Tooltip } from '../directives/tooltip';
import { Icon } from './icon';

/** A labelled text input that explains what is wrong with its value. */
@Component({
  selector: 'app-text-field',
  imports: [FormField, Icon, Tooltip],
  template: `
    <label class="mb-1 block text-sm font-medium" [for]="name()">{{ t(label()) }}</label>
    <div class="relative">
      @if (multiline()) {
        <textarea
          class="field-sizing-content min-h-28 w-full min-w-0 rounded-lg border border-line-strong bg-surface px-3 py-2 text-base aria-invalid:border-danger"
          [id]="name()"
          [attr.autocomplete]="autocomplete()"
          dir="auto"
          [attr.aria-invalid]="error() !== null"
          [attr.aria-describedby]="error() !== null || hint() ? messageId() : null"
          [formField]="field()"
        ></textarea>
      } @else {
        <input
          class="min-h-12 w-full min-w-0 rounded-lg border border-line-strong bg-surface px-3 text-base aria-invalid:border-danger"
          [class.pr-13]="type() === 'password'"
          [id]="name()"
          [type]="revealed() ? 'text' : type()"
          [attr.autocomplete]="autocomplete()"
          [attr.dir]="prose() ? 'auto' : 'ltr'"
          [attr.autocapitalize]="prose() ? null : 'none'"
          [attr.autocorrect]="prose() ? null : 'off'"
          [attr.spellcheck]="prose() ? null : 'false'"
          [attr.aria-invalid]="error() !== null"
          [attr.aria-describedby]="error() !== null || hint() ? messageId() : null"
          [formField]="field()"
        />
      }
      @if (type() === 'password') {
        <!-- A password starts on the left in every language, so this is always on the right. -->
        <button
          type="button"
          class="absolute inset-y-0 right-0 grid w-12 cursor-pointer place-items-center rounded-lg text-ink-muted hover:text-brand"
          [attr.aria-pressed]="revealed()"
          [appTooltip]="t('field.show_password')"
          [attr.aria-label]="t('field.show_password')"
          (click)="revealed.set(!revealed())"
        >
          <app-icon [name]="revealed() ? 'eye-off' : 'eye'" />
        </button>
      }
    </div>
    <!--
      The line keeps its height when it is empty. Otherwise an error that appears while the user
      presses the submit button would move the button away from the pointer.
      After a submit the focus moves to the first error, so nothing else is announced.
    -->
    <p
      class="mt-1 min-h-5 text-sm"
      [class]="error() === null ? 'text-ink-muted' : 'text-danger'"
      [id]="messageId()"
      [attr.aria-live]="submitted() ? null : 'polite'"
    >
      @if (error(); as text) {
        <span aria-hidden="true">&#9888;&#xFE0E; </span>{{ text }}
      } @else if (hint(); as key) {
        {{ t(key) }}
      }
    </p>
  `,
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
