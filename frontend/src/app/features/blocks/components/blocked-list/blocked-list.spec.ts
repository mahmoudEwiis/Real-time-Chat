import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import en from '../../../../core/i18n/translations/en.json';
import { UserProfile } from '../../../chats/models/chat.models';
import { BlockService } from '../../services/block.service';
import { BlockedList } from './blocked-list';

describe('BlockedList', () => {
  const person = (name: string): UserProfile => ({
    id: `id-${name}`,
    userName: name,
    displayName: name,
    bio: null,
    avatarUrl: null,
  });

  async function open(people: UserProfile[]) {
    const unblock = vi.fn<(id: string) => Observable<void>>(() => of(undefined));
    TestBed.configureTestingModule({
      providers: [{ provide: BlockService, useValue: { list: () => of(people), unblock } }],
    });
    const fixture = TestBed.createComponent(BlockedList);
    const element = fixture.nativeElement as HTMLElement;
    document.body.append(element);
    await fixture.whenStable();
    return { element, unblock, stable: () => fixture.whenStable() };
  }

  it('unblocks people one by one', async () => {
    const { element, unblock, stable } = await open([person('omar'), person('mona')]);
    const label = en['blocks.unblock_user'].replace('{name}', 'omar');
    const button = () => element.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`);

    unblock.mockReturnValueOnce(throwError(() => new Error()));
    button()!.click();
    await stable();
    expect(element.querySelector('[role=alert]')?.textContent).toContain(en['errors.unknown']);
    expect(element.textContent).toContain('@omar');

    button()!.click();
    await stable();
    expect(unblock).toHaveBeenLastCalledWith('id-omar');
    expect(button()).toBeNull();
    expect(element.textContent).toContain('@mona');
    expect(document.activeElement?.tagName).toBe('H2');
  });

  it('says when nobody is blocked', async () => {
    const { element } = await open([]);

    expect(element.textContent).toContain(en['blocks.nobody']);
  });
});
