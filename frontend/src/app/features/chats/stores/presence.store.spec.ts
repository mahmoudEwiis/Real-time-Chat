import { Conversation, Presence } from '../models/chat.models';
import { PresenceStore } from './presence.store';

describe('PresenceStore', () => {
  const online: Presence = { isOnline: true, lastSeenAt: null };
  const offline: Presence = { isOnline: false, lastSeenAt: '2030-01-01T00:00:00Z' };
  const loaded = (partnerPresence: Presence | null) =>
    [{ partner: { id: 'omar' }, partnerPresence } as Conversation] as const;

  it('ignores a response that is older than an event', () => {
    const store = new PresenceStore();

    const requestedAt = store.beforeRequest();
    store.change('omar', online);
    store.learn(loaded(offline), requestedAt);
    expect(store.of('omar')).toEqual(online);

    store.learn(loaded(offline), store.beforeRequest());
    expect(store.of('omar')).toEqual(offline);
  });

  it('forgets a person who is hidden now', () => {
    const store = new PresenceStore();
    store.change('omar', online);

    store.learn(loaded(null), store.beforeRequest());

    expect(store.of('omar')).toBeUndefined();
  });
});
