import { Injectable, effect, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { PageTitleService } from '../../browser/services/page-title.service';
import { I18nService } from './i18n.service';
import { TranslationKey } from '../models/translation.models';
import en from '../translations/en.json';

/** Treats route titles as translation keys and keeps the page title in the current language. */
@Injectable({ providedIn: 'root' })
export class TranslatedTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly i18n = inject(I18nService);
  private readonly pageTitle = inject(PageTitleService);
  private readonly key = signal<TranslationKey>('app.name');

  constructor() {
    super();
    effect(() => {
      const page = this.pageTitle.name() ?? this.i18n.t(this.key());
      const app = this.i18n.t('app.name');
      this.title.setTitle(page === app ? app : `${page} · ${app}`);
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const key = this.buildTitle(snapshot);
    this.key.set(key !== undefined && key in en ? (key as TranslationKey) : 'app.name');
  }
}
