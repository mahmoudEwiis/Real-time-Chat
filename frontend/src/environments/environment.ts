import { Environment } from './environment.model';

/** Production. Development builds use environment.development.ts instead; see angular.json. */
export const environment: Environment = {
  apiUrl: '/api',
  hubUrl: '/hubs',
  requestTimeout: 30_000,
  logLiveConnection: false,
};
