import { TestBed } from '@angular/core/testing';
import { ThemePicker } from './theme-picker';

describe('ThemePicker', () => {
  let meta: HTMLMetaElement;

  beforeEach(() => {
    localStorage.clear();
    meta = document.createElement('meta');
    meta.name = 'color-scheme';
    meta.content = 'light dark';
    document.head.append(meta);
  });

  afterEach(() => meta.remove());

  async function render() {
    const fixture = TestBed.createComponent(ThemePicker);
    await fixture.whenStable();
    const radio = (value: string) =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(`[value="${value}"]`)!;
    return { fixture, radio };
  }

  it('follows the system by default', async () => {
    const { radio } = await render();

    expect(radio('system').checked).toBe(true);
    expect(meta.content).toBe('light dark');
  });

  it('applies and remembers an explicit theme', async () => {
    const { radio } = await render();

    radio('dark').click();

    expect(meta.content).toBe('dark');
    expect(localStorage.getItem('color-scheme')).toBe('dark');
  });

  it('forgets the choice when returning to the system theme', async () => {
    localStorage.setItem('color-scheme', 'light');
    const { radio } = await render();
    expect(radio('light').checked).toBe(true);

    radio('system').click();

    expect(meta.content).toBe('light dark');
    expect(localStorage.getItem('color-scheme')).toBeNull();
  });

  it('ignores an unknown stored value', async () => {
    localStorage.setItem('color-scheme', 'purple');

    const { radio } = await render();

    expect(radio('system').checked).toBe(true);
    expect(meta.content).toBe('light dark');
  });

  it('follows a change made in another tab', async () => {
    const { fixture, radio } = await render();

    localStorage.setItem('color-scheme', 'dark');
    window.dispatchEvent(new StorageEvent('storage', { key: 'color-scheme', newValue: 'dark' }));
    await fixture.whenStable();

    expect(radio('dark').checked).toBe(true);
    expect(meta.content).toBe('dark');
  });

  it('still applies the theme when storage is blocked', async () => {
    const { radio } = await render();
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });

    radio('dark').click();

    expect(meta.content).toBe('dark');
    setItem.mockRestore();
  });
});
