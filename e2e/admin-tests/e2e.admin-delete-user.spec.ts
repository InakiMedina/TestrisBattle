import { test, expect } from '@playwright/test';
import { loginAsAdmin } from '../helpers/auth';
import { createTestUser, deleteUserById, getAdminToken, type TestUser } from '../helpers/api';

test.describe('Admin delete user', () => {
  let testUser: TestUser;

  /* Crear un usuario que se borrará en el test (se crea mediante la API) */
  test.beforeEach(async ({ request }) => {
    testUser = await createTestUser(request);
  });

  /* Limpieza: si la prueba falló antes de borrar, el usuario se elimina por API (404 se acepta) */
  test.afterEach(async ({ request }) => {
    if (!testUser) return;
    const adminToken = await getAdminToken(request);
    await deleteUserById(request, testUser.id, adminToken);
  });

  /* Test: el admin puede borrar un usuario desde la lista de usuarios */
  test('Admin can delete a user from the users list', async ({ page }) => {
    await loginAsAdmin(page);

    /* La lista se ordena del más reciente al más antiguo, así que el usuario nuevo está en la página 1 */
    const userRow = page.getByRole('row').filter({ hasText: testUser.email });
    await expect(userRow).toBeVisible();

    await userRow.getByRole('button', { name: 'Eliminar' }).click();
    await expect(userRow).toContainText(`¿Eliminar a ${testUser.username}?`);
    await userRow.getByRole('button', { name: 'Sí, eliminar' }).click();

    await expect(page.getByText(`Usuario ${testUser.username} eliminado.`)).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: testUser.email })).toHaveCount(0);
  });
});
