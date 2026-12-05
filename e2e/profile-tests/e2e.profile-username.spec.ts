
import { test, expect } from '@playwright/test';
import { loginByUI } from '../helpers/auth';
import {
  createTestUser,
  deleteUserById,
  getAdminToken,
  type TestUser,
} from '../helpers/api';

test.describe('Profile - Username edition', () => {
  let userA: TestUser | undefined;
  let userB: TestUser | undefined;

  test.beforeEach(async ({ request }) => {
    userA = await createTestUser(request);
    userB = await createTestUser(request);
  });

  test.afterEach(async ({ request }) => {
    if (!userA && !userB) return;

    const adminToken = await getAdminToken(request);

    const cleanup = await Promise.allSettled(
      [userA, userB]
        .filter((user): user is TestUser => user !== undefined)
        .map((user) => deleteUserById(request, user.id, adminToken)),
    );

    const errors = cleanup
      .filter((result) => result.status === 'rejected')
      .map((result) => result.reason);

    if (errors.length > 0) {
      throw new AggregateError(errors, 'Error limpiando usuarios de prueba');
    }
  });

  async function openProfile(page: import('@playwright/test').Page) {
    if (!userA) throw new Error('Usuario de prueba no creado');

    await loginByUI(page, userA.email, userA.password);
    await page.goto('/profile');

    await expect(
      page.getByRole('button', { name: 'Editar nombre de usuario' }),
    ).toBeVisible();
  }

  function usernamePatchUrl(userId: string): RegExp {
    return new RegExp(`/users/${userId}$`);
  }

  test('PERF-01: muestra el nombre actual del usuario', async ({ page }) => {
    if (!userA) throw new Error('Usuario de prueba no creado');

    await openProfile(page);

    await expect(
      page.locator('.nombre-real').getByText(userA.username, { exact: true }),
    ).toBeVisible();
  });

  test('PERF-02: permite actualizar el nombre correctamente', async ({ page }) => {
    if (!userA) throw new Error('Usuario de prueba no creado');

    const newUsername = `new_${Date.now().toString(36)}`;

    await openProfile(page);

    await page.getByRole('button', { name: 'Editar nombre de usuario' }).click();

    const input = page.getByRole('textbox', { name: 'Nombre de usuario' });
    await expect(input).toHaveValue(userA.username);

    await input.fill(newUsername);

    const patchResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'PATCH' &&
        usernamePatchUrl(userA!.id).test(response.url()),
    );

    await page.getByRole('button', { name: 'Guardar nombre de usuario' }).click();

    expect((await patchResponse).status()).toBe(200);

    await expect(
      page.locator('.nombre-real').getByText(newUsername, { exact: true }),
    ).toBeVisible();
  });

  test('PERF-03: rechaza nombres con menos de dos caracteres', async ({ page }) => {
    if (!userA) throw new Error('Usuario de prueba no creado');

    await openProfile(page);

    let patchCount = 0;

    page.on('request', (request) => {
      if (
        request.method() === 'PATCH' &&
        usernamePatchUrl(userA!.id).test(request.url())
      ) {
        patchCount++;
      }
    });

    await page.getByRole('button', { name: 'Editar nombre de usuario' }).click();

    await page.getByRole('textbox', { name: 'Nombre de usuario' }).fill('A');

    await page.getByRole('button', { name: 'Guardar nombre de usuario' }).click();

    await expect(page.getByRole('alert')).toHaveText(
      'El nombre debe tener una longitud mínimo de 2 caracteres',
    );

    expect(patchCount).toBe(0);
  });

  test('PERF-04: muestra un error cuando el nombre ya está registrado', async ({ page }) => {
    if (!userA || !userB) throw new Error('Usuarios de prueba no creados');

    await openProfile(page);

    await page.getByRole('button', { name: 'Editar nombre de usuario' }).click();

    await page.getByRole('textbox', { name: 'Nombre de usuario' }).fill(userB.username);

    const patchResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'PATCH' &&
        usernamePatchUrl(userA!.id).test(response.url()),
    );

    await page.getByRole('button', { name: 'Guardar nombre de usuario' }).click();

    expect((await patchResponse).status()).toBe(409);

    await expect(page.getByRole('alert')).toHaveText(
      'El nombre de usuario ya está en uso',
    );

    await expect(
      page.getByRole('textbox', { name: 'Nombre de usuario' }),
    ).toBeVisible();
  });

  test('PERF-05: no realiza una petición cuando el nombre no cambia', async ({ page }) => {
    if (!userA) throw new Error('Usuario de prueba no creado');

    await openProfile(page);

    let patchCount = 0;

    page.on('request', (request) => {
      if (
        request.method() === 'PATCH' &&
        usernamePatchUrl(userA!.id).test(request.url())
      ) {
        patchCount++;
      }
    });

    await page.getByRole('button', { name: 'Editar nombre de usuario' }).click();

    await page.getByRole('button', { name: 'Guardar nombre de usuario' }).click();

    await expect(
      page.getByRole('button', { name: 'Editar nombre de usuario' }),
    ).toBeVisible();

    expect(patchCount).toBe(0);
  });

  test('PERF-06: permite cancelar la edición con Escape', async ({ page }) => {
    if (!userA) throw new Error('Usuario de prueba no creado');

    await openProfile(page);

    await page.getByRole('button', { name: 'Editar nombre de usuario' }).click();

    const input = page.getByRole('textbox', { name: 'Nombre de usuario' });

    await input.fill('NombreTemporal');
    await input.press('Escape');

    await expect(input).toHaveCount(0);

    await expect(
      page.locator('.nombre-real').getByText(userA.username, { exact: true }),
    ).toBeVisible();
  });

  test('PERF-07: conserva el nombre actualizado después de recargar', async ({ page }) => {
    if (!userA) throw new Error('Usuario de prueba no creado');

    const newUsername = `reload_${Date.now().toString(36)}`;

    await openProfile(page);

    await page.getByRole('button', { name: 'Editar nombre de usuario' }).click();

    await page.getByRole('textbox', { name: 'Nombre de usuario' }).fill(newUsername);

    const patchResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'PATCH' &&
        usernamePatchUrl(userA!.id).test(response.url()),
    );

    await page.getByRole('button', { name: 'Guardar nombre de usuario' }).click();

    expect((await patchResponse).ok()).toBeTruthy();

    await page.reload();

    await expect(
      page.locator('.nombre-real').getByText(newUsername, { exact: true }),
    ).toBeVisible();
  });

  test('PERF-08: conserva el nombre si el servidor responde con error 500', async ({ page }) => {
    if (!userA) throw new Error('Usuario de prueba no creado');

    await openProfile(page);

    await page.route('**/api/users/*', async (route) => {
      const request = route.request();

      if (
        request.method() === 'PATCH' &&
        usernamePatchUrl(userA!.id).test(request.url())
      ) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Error interno del servidor' }),
        });
        return;
      }

      await route.continue();
    });

    await page.getByRole('button', { name: 'Editar nombre de usuario' }).click();

    const input = page.getByRole('textbox', { name: 'Nombre de usuario' });

    await input.fill('NombreTemporal');

    await page.getByRole('button', { name: 'Guardar nombre de usuario' }).click();

    await expect(input).toBeVisible();
    await expect(input).toHaveValue('NombreTemporal');

  });
});
