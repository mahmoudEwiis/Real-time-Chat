import { test as base, expect } from '@playwright/test';
import { Person } from './person';

interface Fixtures {
  /** Registers somebody in a new browser. */
  join: (name: string) => Promise<Person>;
  /** Opens a new browser for somebody who has no account yet. */
  visit: (name: string) => Promise<Person>;
}

/** Also fails when a page has an unexpected error, or the browser blocks something of ours. */
export const test = base.extend<Fixtures>({
  visit: async ({ browser }, use) => {
    const contexts: { close: () => Promise<void> }[] = [];
    const problems: string[] = [];

    await use(async (name) => {
      const context = await browser.newContext();
      contexts.push(context);
      context.on('weberror', (error) => problems.push(`${name}: ${error.error().message}`));
      context.on('console', (message) => {
        if (message.text().includes('Content Security Policy')) {
          problems.push(`${name}: ${message.text()}`);
        }
      });
      return new Person(name, await context.newPage());
    });

    await Promise.all(contexts.map((context) => context.close()));
    expect(problems).toEqual([]);
  },

  join: async ({ visit }, use) => {
    await use(async (name) => {
      const person = await visit(name);
      await person.register();
      return person;
    });
  },
});

export { expect };
