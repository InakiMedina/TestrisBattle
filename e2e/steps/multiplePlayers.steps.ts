import { Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';
import { createTestUser, getAdminToken } from '../helpers/api';
import { loginByUI } from '../helpers/auth';
import type { PlaywrightWorld } from '../support/world';

Given('a user is logged in and no other users are queued', async function (this: PlaywrightWorld) {
  if (!this.apiRequest) throw new Error('The API request context has not been started.');

  this.adminToken = await getAdminToken(this.apiRequest);
  this.testUser = await createTestUser(this.apiRequest);
  await loginByUI(this.page, this.testUser.email, this.testUser.password);
});

When('the user opens the 1 vs 1 page', async function (this: PlaywrightWorld) {
  await this.page.getByRole('link', { name: '1 vs 1', exact: true }).click();
  await expect(this.page).toHaveURL(/\/versus$/);
});

When('the user clicks Play', async function (this: PlaywrightWorld) {
  await this.page.getByRole('button', { name: '▶ Play', exact: false }).click();
});

Then('the user sees the matchmaking queue', async function (this: PlaywrightWorld) {
  await expect(this.page.getByText('Buscando rival…', { exact: true })).toBeVisible({
    timeout: 10_000,
  });
});

Then('the user stays in the queue for {int} seconds', async function (
  this: PlaywrightWorld,
  seconds: number,
) {
  await this.page.waitForTimeout(seconds * 1_000);
  await expect(this.page.getByText('Buscando rival…', { exact: true })).toBeVisible();
  await expect(this.page.getByRole('button', { name: 'Cancelar', exact: true })).toBeVisible();
});
