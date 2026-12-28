import { Routes } from '@angular/router';
import { administratorGuard, signedInGuard, signedOutGuard } from './core/auth/guards/auth.guards';
import { TranslationKey } from './core/i18n/models/translation.models';

export const routes: Routes = [
  {
    path: 'login',
    title: 'login.title' satisfies TranslationKey,
    canActivate: [signedOutGuard],
    loadComponent: () => import('./features/auth/pages/login/login').then((module) => module.Login),
  },
  {
    path: 'register',
    title: 'register.title' satisfies TranslationKey,
    canActivate: [signedOutGuard],
    loadComponent: () =>
      import('./features/auth/pages/register/register').then((module) => module.Register),
  },
  {
    path: '',
    canActivate: [signedInGuard],
    loadComponent: () => import('./layout/shell/shell').then((module) => module.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'chats' },
      {
        path: 'chats',
        title: 'chats.title' satisfies TranslationKey,
        loadComponent: () =>
          import('./features/chats/pages/chats/chats').then((module) => module.Chats),
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () =>
              import('./features/chats/pages/no-conversation/no-conversation').then(
                (module) => module.NoConversation,
              ),
          },
          {
            path: 'new',
            title: 'new_chat.title' satisfies TranslationKey,
            loadComponent: () =>
              import('./features/chats/pages/new-conversation/new-conversation').then(
                (module) => module.NewConversation,
              ),
          },
          {
            path: 'new-group',
            title: 'new_group.title' satisfies TranslationKey,
            loadComponent: () =>
              import('./features/chats/pages/new-group/new-group').then(
                (module) => module.NewGroup,
              ),
          },
          {
            path: ':id/details',
            title: 'group.details' satisfies TranslationKey,
            loadComponent: () =>
              import('./features/chats/pages/group-details/group-details').then(
                (module) => module.GroupDetails,
              ),
          },
          {
            path: ':id/contact',
            title: 'contact.details' satisfies TranslationKey,
            loadComponent: () =>
              import('./features/chats/pages/contact-details/contact-details').then(
                (module) => module.ContactDetails,
              ),
          },
          {
            path: ':id/add-members',
            title: 'group.add' satisfies TranslationKey,
            loadComponent: () =>
              import('./features/chats/pages/add-members/add-members').then(
                (module) => module.AddMembers,
              ),
          },
          {
            path: ':id',
            loadComponent: () =>
              import('./features/chats/pages/conversation-page/conversation-page').then(
                (module) => module.ConversationPage,
              ),
            children: [
              {
                path: 'search',
                title: 'search.in_conversation' satisfies TranslationKey,
                loadComponent: () =>
                  import('./features/chats/pages/conversation-search/conversation-search').then(
                    (module) => module.ConversationSearch,
                  ),
              },
            ],
          },
        ],
      },
      {
        path: 'administration',
        title: 'administration.title' satisfies TranslationKey,
        canActivate: [administratorGuard],
        loadComponent: () =>
          import('./features/administration/pages/reports/reports').then(
            (module) => module.Reports,
          ),
      },
      {
        path: 'profile',
        title: 'profile.title' satisfies TranslationKey,
        loadComponent: () =>
          import('./features/profile/pages/profile/profile').then((module) => module.Profile),
      },
      {
        path: 'settings',
        title: 'settings.title' satisfies TranslationKey,
        loadComponent: () =>
          import('./features/settings/pages/settings/settings').then((module) => module.Settings),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
