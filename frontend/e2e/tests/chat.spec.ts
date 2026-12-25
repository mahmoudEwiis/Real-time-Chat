import { WebSocketRoute } from '@playwright/test';
import { expect, test } from '../support/test';

test('two people talk without reloading', async ({ join }) => {
  const [sara, omar] = await Promise.all([join('Sara'), join('Omar')]);

  await sara.startChatWith(omar);
  await sara.send('Hello Omar 👋');
  const hello = sara.message('Hello Omar 👋');
  await expect(hello.getByRole('img', { name: 'Delivered' })).toBeVisible();

  const chat = omar.chatWith(sara);
  await expect(chat).toContainText('Hello Omar 👋');
  await expect(chat).toContainText('Unread: 1');

  await omar.openChatWith(sara);
  await expect(omar.message('Hello Omar 👋')).toBeVisible();
  await expect(chat).not.toContainText('Unread');
  await expect(hello.getByRole('img', { name: 'Read' })).toBeVisible();

  await omar.page.getByLabel('Message', { exact: true }).pressSequentially('Hi');
  await expect(sara.chats.getByText('typing…')).toBeVisible();

  await omar.send('Hi Sara');
  await expect(sara.message('Hi Sara')).toBeVisible();
});

test('messages stay after a reload, in order', async ({ join }) => {
  const [sara, omar] = await Promise.all([join('Sara'), join('Omar')]);
  await sara.startChatWith(omar);
  const texts = ['One', 'Two', 'Three'];
  for (const text of texts) {
    await sara.send(text);
  }

  // Sending continues in the background, and a reload would interrupt it.
  await expect(sara.messages.getByRole('img', { name: /Sent|Delivered/ })).toHaveCount(3);
  await sara.page.reload();

  await expect(sara.messages.locator('app-message-text')).toHaveText(texts);
});

test('messages that were missed appear when the connection is back', async ({ visit, join }) => {
  const [sara, omar] = await Promise.all([join('Sara'), visit('Omar')]);
  const sockets: WebSocketRoute[] = [];
  await omar.context.routeWebSocket('**/hubs/chat*', (socket) => {
    socket.connectToServer();
    sockets.push(socket);
  });
  await omar.register();
  await sara.startChatWith(omar);
  await sara.send('Before');
  await omar.openChatWith(sara);
  await expect(omar.message('Before')).toBeVisible();

  await omar.context.route('**/hubs/**', (route) => route.abort());
  await Promise.all(sockets.map((socket) => socket.close()));
  await sara.send('Meanwhile 1');
  await sara.send('Meanwhile 2');
  await expect(sara.messages.getByRole('img', { name: /Sent|Delivered|Read/ })).toHaveCount(3);
  await expect(omar.message('Meanwhile')).toHaveCount(0);

  await omar.context.unroute('**/hubs/**');
  // The attempts to connect become less frequent.
  await expect(omar.message('Meanwhile 2')).toBeVisible({ timeout: 15_000 });
  await expect(omar.messages.locator('app-message-text')).toHaveText([
    'Before',
    'Meanwhile 1',
    'Meanwhile 2',
  ]);
  await sara.send('After');
  await expect(omar.message('After')).toBeVisible();
});
