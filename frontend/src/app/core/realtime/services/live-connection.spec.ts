import { FakeHub } from '../../../../testing/fake-hub';
import { LiveConnection } from './live-connection';

describe('LiveConnection', () => {
  let hub: FakeHub;
  let connection: LiveConnection;

  beforeEach(() => {
    vi.useFakeTimers();
    hub = new FakeHub();
    connection = new LiveConnection(hub);
  });

  afterEach(async () => {
    await connection.stop();
    vi.useRealTimers();
  });

  const settle = () => vi.advanceTimersByTimeAsync(0);

  it('connects again after the connection was closed', async () => {
    void connection.run();
    await settle();

    hub.disconnect();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(hub.start).toHaveBeenCalledTimes(2);
    expect(connection.connections()).toBe(2);
    expect(connection.interrupted()).toBe(false);
  });

  it('keeps trying, less and less often, until it works', async () => {
    hub.start.mockRejectedValue(new Error('offline'));
    void connection.run();
    await settle();
    expect(connection.interrupted()).toBe(true);

    await vi.advanceTimersByTimeAsync(10 * 60_000);
    const attempts = hub.start.mock.calls.length;
    // At most 30 seconds and at least 15 seconds between two attempts.
    expect(attempts).toBeGreaterThan(20);
    expect(attempts).toBeLessThan(50);

    hub.start.mockResolvedValue();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(connection.interrupted()).toBe(false);
  });

  it('does not wait when the device is online again', async () => {
    hub.start.mockRejectedValueOnce(new Error('offline'));
    void connection.run();
    await settle();

    connection.retryNow();
    await settle();

    expect(hub.start).toHaveBeenCalledTimes(2);
    expect(connection.interrupted()).toBe(false);
  });

  it('stays closed after it was stopped', async () => {
    void connection.run();
    await settle();

    await connection.stop();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(hub.start).toHaveBeenCalledTimes(1);
  });
});
