import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Theme, ThemeService } from './theme.service';

@Component({
  selector: 'app-theme-picker',
  template: `
    <fieldset class="flex flex-wrap items-center gap-x-5 gap-y-2">
      <legend class="mb-2 text-sm font-medium">Theme</legend>
      @for (option of options; track option.value) {
        <label class="flex min-h-6 cursor-pointer items-center gap-2 text-sm">
          <input
            type="radio"
            name="theme"
            class="size-4"
            [value]="option.value"
            [checked]="themes.theme() === option.value"
            (change)="themes.select(option.value)"
          />
          {{ option.label }}
        </label>
      }
    </fieldset>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThemePicker {
  protected readonly themes = inject(ThemeService);

  protected readonly options: readonly { value: Theme; label: string }[] = [
    { value: 'system', label: 'System' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];
}
