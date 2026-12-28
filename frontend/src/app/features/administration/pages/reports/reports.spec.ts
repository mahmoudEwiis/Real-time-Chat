import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { stubTopLayer } from '../../../../../testing/top-layer';
import en from '../../../../core/i18n/translations/en.json';
import { CursorPage, UserProfile } from '../../../chats/models/chat.models';
import { Report, ReportStatus } from '../../models/administration.models';
import { AdministrationService } from '../../services/administration.service';
import { Reports } from './reports';

describe('Reports', () => {
  beforeEach(stubTopLayer);

  const person = (name: string): UserProfile => ({
    id: `id-${name}`,
    userName: name,
    displayName: name,
    bio: null,
    avatarUrl: null,
  });

  const report = (id: string, about: string, changes: Partial<Report> = {}): Report => ({
    id,
    reason: 'spam',
    details: null,
    reportedAt: '2026-12-01T10:00:00Z',
    reporter: person('sara'),
    reportedUser: { profile: person(about), suspendedAt: null, openReports: 1 },
    message: { id: `message-${id}`, body: `text of ${id}` },
    resolution: null,
    ...changes,
  });

  const done = () => vi.fn<(id: string) => Observable<void>>(() => of(undefined));

  async function open(list: (status: ReportStatus, cursor?: string) => CursorPage<Report>) {
    const service = {
      listReports: vi.fn((status: ReportStatus, cursor?: string) => of(list(status, cursor))),
      resolveReport: done(),
      reopenReport: done(),
      suspendUser: done(),
      endSuspension: done(),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: AdministrationService, useValue: service }],
    });
    const fixture = TestBed.createComponent(Reports);
    const page = fixture.nativeElement as HTMLElement;
    document.body.append(page);
    await fixture.whenStable();

    const cards = () => [...page.querySelectorAll('article')];
    const click = async (label: string, within: Element = page) => {
      [...within.querySelectorAll('button')]
        .find((button) => button.textContent.trim() === label)!
        .click();
      await fixture.whenStable();
    };
    const status = () => page.querySelector('[role=status]')?.textContent.trim();
    const show = async (value: ReportStatus) => {
      page.querySelector<HTMLInputElement>(`input[value=${value}]`)!.click();
      await fixture.whenStable();
    };
    return { page, service, cards, click, status, show };
  }

  const single = (...items: Report[]): CursorPage<Report> => ({ items, nextCursor: null });

  it('shows what was reported, and by whom', async () => {
    const { cards } = await open(() =>
      single(
        report('1', 'omar', { details: 'Third time today' }),
        report('2', 'mona', { message: { id: 'm', body: '' } }),
        report('3', 'ali', { message: null }),
      ),
    );

    const [message, attachments, user] = cards().map((card) => card.textContent);
    for (const text of ['@omar', en['reports.spam'], 'text of 1', 'Third time today', '@sara']) {
      expect(message).toContain(text);
    }
    expect(attachments).toContain(en['administration.only_attachments']);
    expect(user).toContain(en['administration.about_person']);
  });

  it('resolves a report and continues with the next one', async () => {
    const omar = { profile: person('omar'), suspendedAt: null, openReports: 3 };
    const { cards, click, service, status } = await open(() =>
      single(
        report('1', 'omar', { reportedUser: omar }),
        report('2', 'omar', { reportedUser: omar }),
      ),
    );
    const count = (value: number) =>
      en['administration.open_reports'].replace('{count}', String(value));
    expect(cards()[1].textContent).toContain(count(3));

    await click(en['administration.resolve'], cards()[0]);

    expect(service.resolveReport).toHaveBeenCalledExactlyOnceWith('1');
    expect(cards()).toHaveLength(1);
    expect(cards()[0].textContent).toContain('text of 2');
    expect(cards()[0].textContent).toContain(count(2));
    expect(cards()[0].contains(document.activeElement)).toBe(true);
    expect(status()).toBe(en['administration.done_resolved']);
  });

  it('gets more reports when all of them are resolved', async () => {
    const { cards, click, service } = await open((_status, cursor) =>
      cursor === undefined
        ? { items: [report('1', 'omar')], nextCursor: 'next' }
        : single(report('2', 'mona')),
    );

    await click(en['administration.resolve']);

    expect(service.listReports).toHaveBeenLastCalledWith('open', 'next');
    await vi.waitFor(() => expect(cards()[0]?.textContent).toContain('text of 2'));
  });

  it('says next to the report why something did not work', async () => {
    const { cards, click, service } = await open(() =>
      single(report('1', 'omar'), report('2', 'mona')),
    );
    service.resolveReport.mockReturnValueOnce(throwError(() => new Error()));

    await click(en['administration.resolve'], cards()[1]);

    expect(cards()).toHaveLength(2);
    expect(cards()[0].textContent).not.toContain(en['errors.unknown']);
    expect(cards()[1].textContent).toContain(en['errors.unknown']);
  });

  it('suspends a person only after a confirmation, and can end it', async () => {
    const { page, cards, click, service } = await open(() =>
      single(report('1', 'omar'), report('2', 'omar'), report('3', 'mona')),
    );
    const suspended = () =>
      cards().map((card) => card.textContent.includes(en['administration.end_suspension']));
    const dialog = page.querySelector('dialog')!;

    await click(en['administration.suspend'], cards()[0]);
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain('omar');
    expect(service.suspendUser).not.toHaveBeenCalled();

    await click(en['administration.suspend'], dialog);
    expect(service.suspendUser).toHaveBeenCalledExactlyOnceWith('id-omar');
    expect(dialog.open).toBe(false);
    expect(suspended()).toEqual([true, true, false]);

    await click(en['administration.end_suspension'], cards()[1]);
    expect(service.endSuspension).toHaveBeenCalledExactlyOnceWith('id-omar');
    expect(suspended()).toEqual([false, false, false]);
  });

  it('reopens resolved reports', async () => {
    const resolution = { resolvedAt: '2026-12-02T10:00:00Z', resolvedBy: 'admin' };
    const { page, cards, click, service, show } = await open((status) =>
      status === 'open' ? single() : single(report('1', 'omar', { resolution })),
    );
    expect(page.textContent).toContain(en['administration.nothing_open']);

    await show('resolved');
    expect(cards()[0].textContent).toContain('@admin');

    await click(en['administration.reopen']);
    expect(service.reopenReport).toHaveBeenCalledExactlyOnceWith('1');
    expect(page.textContent).toContain(en['administration.nothing_resolved']);
    expect(document.activeElement?.tagName).toBe('H1');
  });
});
