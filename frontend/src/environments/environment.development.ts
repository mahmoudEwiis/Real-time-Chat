import { Environment } from './environment.model';

/** The development server forwards these addresses to the API; see proxy.conf.json. */
export const environment: Environment = {
  apiUrl: '/api',
  hubUrl: '/hubs',
  requestTimeout: 30_000,
  logLiveConnection: true,
};
