import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Tooltip } from './tooltip';

@Component({
  imports: [Tooltip],
  template: `<button type="button" appTooltip="Settings">icon</button>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {}

describe('Tooltip', () => {
  let button: HTMLButtonElement;
  const shown = () => document.querySelector('.tooltip')?.textContent;
  const point = (type: string, pointerType = 'mouse') =>
    button.dispatchEvent(Object.assign(new Event(type), { pointerType }));

  beforeEach(async () => {
    // The test environment has no top layer.
    HTMLElement.prototype.showPopover ??= () => undefined;
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    vi.useFakeTimers();
  });

  afterEach(() => vi.useRealTimers());

  it('appears after resting on the control, and disappears after leaving it', () => {
    point('pointerenter');
    expect(shown()).toBeUndefined();
    vi.advanceTimersByTime(300);
    expect(shown()).toBe('Settings');

    point('pointerleave');
    vi.advanceTimersByTime(150);
    expect(shown()).toBeUndefined();
  });

  it('stays while the pointer is on the tooltip', () => {
    point('pointerenter');
    vi.advanceTimersByTime(300);

    point('pointerleave');
    document.querySelector('.tooltip')!.dispatchEvent(new Event('pointerenter'));
    vi.advanceTimersByTime(1_000);

    expect(shown()).toBe('Settings');
  });

  it('closes with Escape and after a click', () => {
    point('pointerenter');
    vi.advanceTimersByTime(300);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(shown()).toBeUndefined();

    point('pointerenter');
    vi.advanceTimersByTime(300);
    button.click();
    expect(shown()).toBeUndefined();
  });

  it('does not appear on touch, or when the control is gone', () => {
    point('pointerenter', 'touch');
    vi.advanceTimersByTime(1_000);
    expect(shown()).toBeUndefined();

    point('pointerenter');
    vi.advanceTimersByTime(300);
    TestBed.resetTestingModule();
    expect(shown()).toBeUndefined();
  });
});
