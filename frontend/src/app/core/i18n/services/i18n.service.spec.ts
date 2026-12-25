import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { TitleStrategy, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { I18nService } from './i18n.service';
import { LanguagePicker } from '../components/language-picker/language-picker';
import { TranslatedTitleStrategy } from './translated-title-strategy';
import ar from '../translations/ar.json';
import { TranslationKey } from '../models/translation.models';
import en from '../translations/en.json';

describe('Internationalization', () => {
  const root = document.documentElement;

  beforeEach(() => localStorage.clear());

  afterEach(() => {
    vi.restoreAllMocks();
    root.lang = 'en';
    root.dir = '';
  });

  function useBrowserLanguages(...languages: string[]) {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages);
  }

  it('uses the first supported browser language', async () => {
    useBrowserLanguages('fr-FR', 'ar-EG', 'en-US');
    const i18n = TestBed.inject(I18nService);

    await i18n.initialize();

    expect(i18n.language()).toBe('ar');
    expect([root.lang, root.dir]).toEqual(['ar', 'rtl']);
  });

  it('falls back to English', async () => {
    useBrowserLanguages('fr-FR');
    const i18n = TestBed.inject(I18nService);

    await i18n.initialize();

    expect([root.lang, root.dir]).toEqual(['en', 'ltr']);
  });

  it('prefers the saved language over the browser', async () => {
    useBrowserLanguages('ar');
    localStorage.setItem('language', 'en');
    const i18n = TestBed.inject(I18nService);

    await i18n.initialize();

    expect(i18n.language()).toBe('en');
  });

  it('keeps the last of two quick choices', async () => {
    const i18n = TestBed.inject(I18nService);

    await Promise.all([i18n.select('ar'), i18n.select('en')]);

    expect(i18n.language()).toBe('en');
    expect(root.dir).toBe('ltr');
  });

  it('switches the language from the picker and remembers it', async () => {
    const fixture = TestBed.createComponent(LanguagePicker);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    element.querySelector<HTMLInputElement>('[value="ar"]')!.click();

    await vi.waitFor(() => expect(localStorage.getItem('language')).toBe('ar'));
    await fixture.whenStable();
    expect(element.querySelector('legend')?.textContent?.trim()).toBe(ar['language.label']);
  });

  it('translates the page title and updates it with the language', async () => {
    @Component({ template: '' })
    class Page {}
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '', title: 'theme.label', component: Page }]),
        { provide: TitleStrategy, useExisting: TranslatedTitleStrategy },
      ],
    });
    const harness = await RouterTestingHarness.create('/');
    await harness.fixture.whenStable();
    const title = TestBed.inject(Title);
    expect(title.getTitle()).toBe('Theme · Real-time Chat');

    await TestBed.inject(I18nService).select('ar');
    await harness.fixture.whenStable();

    expect(title.getTitle()).toBe(`${ar['theme.label']} · ${ar['app.name']}`);
  });

  it('has the same keys in every language', () => {
    expect(Object.keys(ar)).toEqual(Object.keys(en));
  });

  it('has the same placeholders in every language', () => {
    const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

    for (const key of Object.keys(en) as TranslationKey[]) {
      expect(placeholders(ar[key]), key).toEqual(placeholders(en[key]));
    }
  });
});
