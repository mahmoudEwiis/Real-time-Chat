import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-home',
  template: `
    <main class="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <h1 class="text-3xl font-semibold tracking-tight">Real-time Chat</h1>
        <p class="mt-2 text-gray-600">Conversations that keep up with you.</p>
      </div>
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home {}
