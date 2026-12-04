import { test, expect } from '@playwright/test';
import { loginAsAdmin } from '../helpers/auth';

/**Smoke Test */
test('Admin can log in', async ({ page }) => {
  await loginAsAdmin(page);
  await expect(page.getByRole('heading', { name: 'Usuarios registrados' })).toBeVisible();
});
