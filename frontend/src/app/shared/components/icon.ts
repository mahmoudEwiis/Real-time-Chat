import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Lines on a square of 24 units. */
const ICONS = {
  'add-member': 'M13.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM3 19.5a7 7 0 0 1 14 0M19 7v6M16 10h6',
  attach:
    'M20 11.5 12.3 19a5 5 0 0 1-7-7.1l8.1-8a3.3 3.3 0 0 1 4.7 4.7l-8.1 8a1.7 1.7 0 0 1-2.4-2.4l7.4-7.3',
  back: 'M20 12H4M10 6l-6 6 6 6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  chats: 'M20 12a8 8 0 0 1-11.6 7.1L4 20l.9-4.4A8 8 0 1 1 20 12z',
  close: 'M7 7l10 10M17 7 7 17',
  copy: 'M10 8.5h8a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 8.5 19v-9A1.5 1.5 0 0 1 10 8.5zM15.5 8.5V5A1.5 1.5 0 0 0 14 3.5H6A1.5 1.5 0 0 0 4.5 5v9A1.5 1.5 0 0 0 6 15.5h2.5',
  dark: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z',
  delete:
    'M4.5 7h15M9.5 7V5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v2M6.5 7l.8 11.6a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4L17.5 7M10 11v5M14 11v5',
  download: 'M12 4v11M7.5 11l4.5 4.5 4.5-4.5M4.5 19.5h15',
  down: 'M7 10l5 5 5-5',
  edit: 'M4 20l1-4.5L16.3 4.2a2.3 2.3 0 0 1 3.3 3.3L8.5 19zM14.5 6l3.4 3.4',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  'eye-off':
    'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM4 4l16 16',
  file: 'M13.5 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8.5zM13.5 3.5v5h5M9 13h6M9 16.5h4',
  group:
    'M12.5 8.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM2.5 19a6.5 6.5 0 0 1 13 0M15.5 5.2a3.5 3.5 0 0 1 0 6.6M18 13.8a6.5 6.5 0 0 1 3.5 5.2',
  image:
    'M5.5 4.5h13A1.5 1.5 0 0 1 20 6v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18V6a1.5 1.5 0 0 1 1.5-1.5zM10 9.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zM4.5 17.5l5-4.5 3 2.5 3.5-3.5 4 4',
  info: 'M12 11v5M12 7.8v.2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  light:
    'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  more: 'M11.5 5h1v.5h-1zM11.5 11.8h1v.5h-1zM11.5 18.5h1v.5h-1z',
  'new-chat':
    'M12 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-6M18.4 3.6a2 2 0 0 1 2.8 2.8L12.5 15 9 16l1-3.5z',
  profile: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4.5 20a7.5 7.5 0 0 1 15 0',
  react: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM8 14a4.7 4.7 0 0 0 8 0M9 9.3v.4M15 9.3v.4',
  reply: 'M9.5 5.5 4 11l5.5 5.5M4 11h9.5a6.5 6.5 0 0 1 6.5 6.5v1',
  search: 'M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM15.7 15.7 20.5 20.5',
  send: 'M21 12 4 4l3 8-3 8zM7 12h14',
  settings:
    'M4 7h9M17 7h3M17 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM4 17h3M11 17h9M11 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  system:
    'M5 4.5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM12 16.5v3.5M8.5 20h7',
} as const;

export type IconName = keyof typeof ICONS;

/** These point in the reading direction. */
const DIRECTIONAL: readonly IconName[] = ['back', 'reply', 'send'];

/** Decorative: the control around it needs a name of its own. */
@Component({
  selector: 'app-icon',
  template: `
    <svg
      viewBox="0 0 24 24"
      class="size-6"
      [class.rtl:-scale-x-100]="directional()"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path [attr.d]="path()" />
    </svg>
  `,
  host: { class: 'block shrink-0' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Icon {
  readonly name = input.required<IconName>();

  protected readonly path = computed(() => ICONS[this.name()]);
  protected readonly directional = computed(() => DIRECTIONAL.includes(this.name()));
}
