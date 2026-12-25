import { Routes } from '@angular/router';
import { signedInGuard, signedOutGuard } from './core/auth/auth.guards';
import { TranslationKey } from './core/i18n/translations/en';

export const routes: Routes = [
  {
    path: 'login',
    title: 'login.title' satisfies TranslationKey,
    canActivate: [signedOutGuard],
    loadComponent: () => import('./auth/login').then((module) => module.Login),
  },
  {
    path: 'register',
    title: 'register.title' satisfies TranslationKey,
    canActivate: [signedOutGuard],
    loadComponent: () => import('./auth/register').then((module) => module.Register),
  },
  {
    path: '',
    canActivate: [signedInGuard],
    loadComponent: () => import('./shell/shell').then((module) => module.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'chats' },
      {
        path: 'chats',
        title: 'chats.title' satisfies TranslationKey,
        loadComponent: () => import('./chats/chats').then((module) => module.Chats),
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () =>
              import('./chats/no-conversation').then((module) => module.NoConversation),
          },
          {
            path: 'new',
            title: 'new_chat.title' satisfies TranslationKey,
            loadComponent: () =>
              import('./chats/new-conversation').then((module) => module.NewConversation),
          },
          {
            path: ':id',
            loadComponent: () =>
              import('./chats/conversation-page').then((module) => module.ConversationPage),
          },
        ],
      },
      {
        path: 'profile',
        title: 'profile.title' satisfies TranslationKey,
        loadComponent: () => import('./profile/profile').then((module) => module.Profile),
      },
      {
        path: 'settings',
        title: 'settings.title' satisfies TranslationKey,
        loadComponent: () => import('./settings/settings').then((module) => module.Settings),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
