import { execFileSync } from 'node:child_process';

const NAME = 'realtimechat_e2e';

/**
 * The tests use a database of their own, on the same server as the API: from user secrets on a
 * developer's computer, and from the environment elsewhere. The API creates it when it starts.
 */
export function databaseConnection(): string {
  const connection = process.env['ConnectionStrings__Database'] || readUserSecret();
  if (!connection) {
    throw new Error("Set the 'Database' connection string to run the end-to-end tests.");
  }

  const settings = connection
    .split(';')
    .filter((setting) => !/^\s*(database|db)\s*=/i.test(setting));
  return [...settings.filter(Boolean), `Database=${NAME}`].join(';');
}

function readUserSecret(): string | undefined {
  const output = execFileSync(
    'dotnet',
    ['user-secrets', 'list', '--json', '--id', 'realtimechat-api'],
    { encoding: 'utf8' },
  );
  // The command puts a comment before and after the JSON.
  const secrets = JSON.parse(output.replace(/^\/\/.*$/gm, '')) as Record<string, string>;
  return secrets['ConnectionStrings:Database'];
}
