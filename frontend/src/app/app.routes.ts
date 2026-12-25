import { Routes } from '@angular/router';
import { TranslationKey } from './core/i18n/translations/en';

export const routes: Routes = [
  {
    path: '',
    title: 'app.name' satisfies TranslationKey,
    loadComponent: () => import('./home/home').then((module) => module.Home),
  },
  { path: '**', redirectTo: '' },
];
