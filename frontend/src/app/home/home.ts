import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ThemePicker } from '../core/theme/theme-picker';

@Component({
  selector: 'app-home',
  imports: [ThemePicker],
  template: `
    <main class="grid min-h-dvh place-items-center p-6">
      <div class="w-full max-w-md rounded-2xl border border-line bg-surface p-8">
        <h1 class="text-3xl font-semibold tracking-tight">Real-time Chat</h1>
        <p class="mt-2 text-ink-muted">Conversations that keep up with you.</p>
        <app-theme-picker class="mt-8 block" />
      </div>
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home {}
