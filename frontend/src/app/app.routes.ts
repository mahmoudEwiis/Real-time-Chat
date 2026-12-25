import { Routes } from '@angular/router';
import { TranslationKey } from './core/i18n/translations/en';

export const routes: Routes = [
  {
    path: '',
    title: 'app.name' satisfies TranslationKey,
    loadComponent: () => import('./home/home').then((module) => module.Home),
  },
  {
    path: 'login',
    title: 'login.title' satisfies TranslationKey,
    loadComponent: () => import('./auth/login').then((module) => module.Login),
  },
  {
    path: 'register',
    title: 'register.title' satisfies TranslationKey,
    loadComponent: () => import('./auth/register').then((module) => module.Register),
  },
  { path: '**', redirectTo: '' },
];
