import { expect, test } from '../support/test';

test('a new user stays signed in until they sign out', async ({ visit }) => {
  const sara = await visit('Sara');
  await sara.page.goto('/chats');
  await expect(sara.page, 'visitors have to sign in').toHaveURL(/\/login/);

  await sara.register();
  await sara.page.reload();
  await expect(sara.page.getByRole('heading', { name: 'Chats' })).toBeVisible();

  await sara.page.getByRole('link', { name: 'Settings' }).click();
  await expect(sara.page.getByText(`@${sara.userName}`)).toBeVisible();
  await sara.page.getByRole('button', { name: 'Sign out' }).click();
  await expect(sara.page).toHaveURL(/\/login/);

  await sara.page.goto('/chats');
  await expect(sara.page).toHaveURL(/\/login/);
});

test('only the right password signs in', async ({ join, visit }) => {
  const sara = await join('Sara');
  const phone = (await visit('Phone')).page;
  await phone.goto('/login');
  await phone.getByLabel('User name or email').fill(sara.userName);
  await phone.getByLabel('Password', { exact: true }).fill('not-the-password');
  await phone.getByRole('button', { name: 'Sign in' }).click();
  await expect(phone.getByText('The user name, email or password is incorrect.')).toBeVisible();

  await phone.getByLabel('Password', { exact: true }).fill(sara.password);
  await phone.getByRole('button', { name: 'Sign in' }).click();
  await expect(phone).toHaveURL('/chats');
});
