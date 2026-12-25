import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'Real-time Chat',
    loadComponent: () => import('./home/home').then((module) => module.Home),
  },
  { path: '**', redirectTo: '' },
];
