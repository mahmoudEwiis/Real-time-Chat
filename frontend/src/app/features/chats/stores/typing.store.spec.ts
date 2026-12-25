import { TestBed } from '@angular/core/testing';
import { TypingStore } from './typing.store';

describe('TypingStore', () => {
  let store: TypingStore;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [TypingStore] });
    store = TestBed.inject(TypingStore);
  });

  afterEach(() => vi.useRealTimers());

  it('forgets somebody a few seconds after their last event', () => {
    store.start('chat', 'omar');
    vi.advanceTimersByTime(4_000);
    store.start('chat', 'omar');
    vi.advanceTimersByTime(4_000);
    expect(store.isTyping('chat', 'omar')).toBe(true);

    vi.advanceTimersByTime(1_000);
    expect(store.isTyping('chat', 'omar')).toBe(false);
  });

  it('keeps people and conversations apart', () => {
    store.start('chat', 'omar');
    store.start('chat', 'mona');
    store.stop('chat', 'omar');

    expect(store.isTyping('chat', 'omar')).toBe(false);
    expect(store.isTyping('chat', 'mona')).toBe(true);
    expect(store.isTyping('other', 'mona')).toBe(false);
  });
});
