import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { stubTopLayer } from '../../../../../testing/top-layer';
import en from '../../../../core/i18n/translations/en.json';
import { ReportTarget } from '../../models/report.models';
import { ReportService } from '../../services/report.service';
import { ReportDialog } from './report-dialog';

describe('ReportDialog', () => {
  const omar: ReportTarget = { kind: 'user', id: 'id-omar', name: 'Omar' };
  const message: ReportTarget = { kind: 'message', id: 'message-1', name: 'Omar' };

  async function open(target: ReportTarget) {
    stubTopLayer();
    localStorage.clear();
    const report = vi.fn<ReportService['report']>(() => of(undefined));
    TestBed.configureTestingModule({
      providers: [{ provide: ReportService, useValue: { report } }],
    });
    const fixture = TestBed.createComponent(ReportDialog);
    const element = fixture.nativeElement as HTMLElement;
    document.body.append(element);
    await fixture.whenStable();
    const ask = async (next: ReportTarget) => {
      fixture.componentInstance.ask(next);
      await fixture.whenStable();
    };
    await ask(target);
    return {
      element,
      report,
      ask,
      choose: (value: string) =>
        element.querySelector<HTMLInputElement>(`[value="${value}"]`)!.click(),
      send: async () => {
        element.querySelector<HTMLButtonElement>('[type=submit]')!.click();
        await fixture.whenStable();
      },
    };
  }

  it('needs a reason', async () => {
    const { element, report, send, choose } = await open(message);
    expect(element.textContent).toContain(en['reports.message']);

    await send();
    expect(report).not.toHaveBeenCalled();
    expect(element.textContent).toContain(en['reports.reason_missing']);
    expect(document.activeElement?.getAttribute('value')).toBe('spam');

    choose('harassment');
    await send();
    expect(report).toHaveBeenCalledExactlyOnceWith(message, 'harassment', '');
    expect(element.querySelector('[role=status]')?.textContent).toBe(en['reports.sent']);
    expect(document.activeElement?.textContent?.trim()).toBe(en['reports.close']);
  });

  it('keeps what was entered when it fails, and starts empty the next time', async () => {
    const { element, report, ask, send, choose } = await open(omar);
    const text = () => element.querySelector('textarea')!;
    report.mockReturnValueOnce(throwError(() => new Error()));

    choose('other');
    text().value = ' Calls all night ';
    text().dispatchEvent(new Event('input'));
    await send();
    expect(element.querySelector('[role=alert]')?.textContent).toContain(en['errors.unknown']);

    await send();
    expect(report).toHaveBeenLastCalledWith(omar, 'other', 'Calls all night');
    expect(element.querySelector('textarea')).toBeNull();

    await ask(message);
    expect(text().value).toBe('');
    expect(element.querySelector(':checked')).toBeNull();
  });

  it('ignores an answer about something else', async () => {
    const answer = new Subject<void>();
    const { element, report, ask, send, choose } = await open(omar);
    report.mockReturnValueOnce(answer as Observable<void>);
    choose('spam');
    await send();

    await ask(message);
    answer.next();

    await vi.waitFor(() =>
      expect(element.querySelector<HTMLButtonElement>('[type=submit]')?.disabled).toBe(false),
    );
    expect(element.querySelector('[role=status]')?.textContent).not.toBe(en['reports.sent']);
  });
});
