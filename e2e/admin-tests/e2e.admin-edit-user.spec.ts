import { test, expect } from '@playwright/test';
import { loginAsAdmin } from '../helpers/auth';
import { createTestUser, deleteUserById, getAdminToken, type TestUser } from '../helpers/api';

test.describe('Admin edit user', () => {
  let testUser: TestUser;

  /* Crear por API el usuario que se va a editar en la prueba */
  test.beforeEach(async ({ request }) => {
    testUser = await createTestUser(request);
  });

  /* Limpieza: se borra por id, porque el username y el email cambian durante la prueba */
  test.afterEach(async ({ request }) => {
    if (!testUser) return;
    const adminToken = await getAdminToken(request);
    await deleteUserById(request, testUser.id, adminToken);
  });

  /* Test: el admin puede editar el username y el email de un usuario desde la lista */
  test('Admin can edit a user from the users list', async ({ page }) => {
    /* Valores nuevos únicos; el username admite máximo 20 caracteres (aquí son 11) */
    const suffix = Date.now().toString(36);
    const newUsername = `ed_${suffix}`;
    const newEmail = `ed_${suffix}@example.com`;

    await loginAsAdmin(page);

    /* La lista se ordena del más reciente al más antiguo, así que el usuario nuevo está en la página 1 */
    const userRow = page.getByRole('row').filter({ hasText: testUser.email });
    await userRow.getByRole('button', { name: 'Editar' }).click();

    /* En edición la fila cambia a inputs y ya no contiene el email como texto,
       así que se ubica la fila por sus campos (solo una fila puede estar en edición) */
    const editingRow = page.getByRole('row').filter({ has: page.getByLabel('Nombre de usuario') });
    await editingRow.getByLabel('Nombre de usuario').fill(newUsername);
    await editingRow.getByLabel('Correo electrónico').fill(newEmail);

    /* Se prepara la espera del PATCH antes de hacer clic para no perder la respuesta */
    const patchResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'PATCH' && response.url().endsWith(`/users/${testUser.id}`),
    );
    await editingRow.getByRole('button', { name: 'Guardar' }).click();
    expect((await patchResponse).ok()).toBeTruthy();

    const updatedRow = page.getByRole('row').filter({ hasText: newEmail });
    await expect(updatedRow).toContainText(newUsername);
    await expect(page.getByText(`Usuario ${newUsername} actualizado.`)).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: testUser.email })).toHaveCount(0);
  });
});
