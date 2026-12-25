import { BrowserContext, Locator, Page, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

/** Somebody who uses the application in a browser of their own. */
export class Person {
  readonly userName: string;
  readonly password = `P-${randomUUID()}`;
  /** The messages of the open conversation. */
  readonly messages: Locator;
  /** The list of conversations. */
  readonly chats: Locator;

  constructor(
    readonly name: string,
    readonly page: Page,
  ) {
    // Tests run at the same time and leave their accounts behind.
    this.userName = `${name.toLowerCase()}_${randomUUID().slice(0, 8)}`;
    this.messages = page.locator('app-message-list');
    this.chats = page.locator('app-conversation-list');
  }

  get context(): BrowserContext {
    return this.page.context();
  }

  async register(): Promise<void> {
    await this.page.goto('/register');
    await this.page.getByLabel('Name', { exact: true }).fill(this.name);
    await this.page.getByLabel('User name').fill(this.userName);
    await this.page.getByLabel('Email').fill(`${this.userName}@example.com`);
    await this.page.getByLabel('Password', { exact: true }).fill(this.password);
    await this.page.getByRole('button', { name: 'Create account' }).click();
    await expect(this.page).toHaveURL('/chats');
  }

  async startChatWith(other: Person): Promise<void> {
    await this.page.getByRole('link', { name: 'New chat' }).first().click();
    await this.page.getByLabel('Name or user name').fill(other.userName);
    await this.page.getByRole('button', { name: other.userName }).click();
    await expect(this.page.getByLabel('Message', { exact: true })).toBeVisible();
  }

  /** The conversation with somebody in the list. */
  chatWith(other: Person): Locator {
    return this.chats.getByRole('link', { name: other.name });
  }

  async openChatWith(other: Person): Promise<void> {
    await this.chatWith(other).click();
  }

  async send(text: string): Promise<void> {
    await this.page.getByLabel('Message', { exact: true }).fill(text);
    await this.page.getByRole('button', { name: 'Send', exact: true }).click();
  }

  /** The bubble of a message in the open conversation. */
  message(text: string): Locator {
    return this.messages.getByRole('listitem').filter({ hasText: text });
  }
}
