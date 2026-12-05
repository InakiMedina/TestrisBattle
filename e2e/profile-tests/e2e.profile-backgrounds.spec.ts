
import { test, expect } from '@playwright/test';
import { loginByUI } from '../helpers/auth';
import {
  createTestUser,
  deleteUserById,
  getAdminToken,
  type TestUser,
} from '../helpers/api';
import { Buffer } from 'node:buffer';

test.describe('Profile - Custom backgrounds', () => {
  let userA: TestUser | undefined;

  test.beforeEach(async ({ request }) => {
    userA = await createTestUser(request);
  });

  test.afterEach(async ({ request }) => {
    if (!userA) return;

    const adminToken = await getAdminToken(request);
    await deleteUserById(request, userA.id, adminToken);
  });

  async function openProfile(page: import('@playwright/test').Page) {
    if (!userA) throw new Error('Usuario de prueba no creado');

    await loginByUI(page, userA.email, userA.password);
    await page.goto('/profile');

    await expect(
      page.getByRole('heading', { name: 'Fondos' }),
    ).toBeVisible();
  }

  function backgroundUploadUrl(userId: string): RegExp {
    return new RegExp(`/users/${userId}/backgrounds$`);
  }

  test('FON-01: permite subir una imagen válida y seleccionarla', async ({ page }) => {
    if (!userA) throw new Error('Usuario de prueba no creado');

    await openProfile(page);

    // Imagen PNG válida de 1x1 píxel para la prueba.
    const imageBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=',
      'base64',
    );

    await page.getByLabel('Elegir imagen').setInputFiles({
      name: 'fondo-e2e.png',
      mimeType: 'image/png',
      buffer: imageBuffer,
    });

    // Debe aparecer la vista previa antes de subir.
    await expect(
      page.getByRole('img', { name: 'Vista previa del fondo a subir' }),
    ).toBeVisible();

    const uploadResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        backgroundUploadUrl(userA!.id).test(response.url()),
    );

    await page.getByRole('button', { name: 'Subir', exact: true }).click();

    const response = await uploadResponse;

    expect(response.status()).toBe(201);

    // El componente debe confirmar la subida.
    await expect(
        page.getByText('Imagen cargada correctamente.', { exact: true }),
    ).toBeVisible();

    // El fondo personalizado debe aparecer seleccionado.
    const customBackground = page.getByRole('button', {
      name: 'Seleccionar Fondo personalizado',
    });

    await expect(customBackground).toBeVisible();
    await expect(customBackground).toHaveAttribute('aria-pressed', 'true');
  });


  test('FON-02: rechaza archivos con formatos no permitidos', async ({ page }) => {
    if (!userA) throw new Error('Usuario de prueba no creado');

    await openProfile(page);

    let uploadCount = 0;

    page.on('request', (request) => {
      if (
        request.method() === 'POST' &&
        backgroundUploadUrl(userA!.id).test(request.url())
      ) {
        uploadCount++;
      }
    });

    await page.getByLabel('Elegir imagen').setInputFiles({
      name: 'documento-e2e.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 archivo de prueba'),
    });

    await expect(
      page.getByRole('alert'),
    ).toHaveText(
      '"documento-e2e.pdf" no es un formato permitido. Usa PNG, JPG, WEBP, GIF, AVIF o BMP.',
    );

    expect(uploadCount).toBe(0);
  });


  test('FON-03: rechaza imágenes que superan los 8 MB', async ({ page }) => {
    if (!userA) throw new Error('Usuario de prueba no creado');

    await openProfile(page);

    let uploadCount = 0;

    page.on('request', (request) => {
      if (
        request.method() === 'POST' &&
        backgroundUploadUrl(userA!.id).test(request.url())
      ) {
        uploadCount++;
      }
    });

    // Genera un archivo PNG de más de 8 MB.
    const imageBuffer = Buffer.alloc(8 * 1024 * 1024 + 1);

    await page.getByLabel('Elegir imagen').setInputFiles({
      name: 'imagen-grande-e2e.png',
      mimeType: 'image/png',
      buffer: imageBuffer,
    });

    await expect(page.getByRole('alert')).toHaveText(
      '"imagen-grande-e2e.png" pesa 8.0 MB. El máximo es 8.0 MB.',
    );

    expect(uploadCount).toBe(0);
  });



  test('FON-04: permite cancelar una imagen antes de subirla', async ({ page }) => {
    if (!userA) throw new Error('Usuario de prueba no creado');

    await openProfile(page);

    let uploadCount = 0;

    page.on('request', (request) => {
      if (
        request.method() === 'POST' &&
        backgroundUploadUrl(userA!.id).test(request.url())
      ) {
        uploadCount++;
      }
    });

    const imageBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=',
      'base64',
    );

    await page.getByLabel('Elegir imagen').setInputFiles({
      name: 'fondo-cancelado-e2e.png',
      mimeType: 'image/png',
      buffer: imageBuffer,
    });

    await expect(
      page.getByRole('img', { name: 'Vista previa del fondo a subir' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();

    await expect(
      page.getByRole('img', { name: 'Vista previa del fondo a subir' }),
    ).toHaveCount(0);

    expect(uploadCount).toBe(0);
  });


  test('FON-05: permite seleccionar otro fondo personalizado', async ({ page }) => {
    if (!userA) throw new Error('Usuario de prueba no creado');

    await openProfile(page);

    const imageBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=',
      'base64',
    );

    // Subir dos fondos personalizados.
    for (const name of ['fondo-uno.png', 'fondo-dos.png']) {
      await page.getByLabel('Elegir imagen').setInputFiles({
        name,
        mimeType: 'image/png',
        buffer: imageBuffer,
      });

      const uploadResponse = page.waitForResponse(
        (response) =>
          response.request().method() === 'POST' &&
          backgroundUploadUrl(userA!.id).test(response.url()),
      );

      await page.getByRole('button', { name: 'Subir', exact: true }).click();

      expect((await uploadResponse).status()).toBe(201);

      await expect(
        page.getByText('Imagen cargada correctamente.', { exact: true }),
      ).toBeVisible();
    }

    // El segundo fondo subido aparece primero en la lista.
    const fondosPersonalizados = page.locator('.fondo-card-wrapper');

    await expect(fondosPersonalizados).toHaveCount(2);

    // Seleccionar el fondo anterior.
    const primerFondoSubido = fondosPersonalizados.nth(1).locator('button.fondo-card');

    const patchResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'PATCH' &&
        new RegExp(`/users/${userA!.id}$`).test(response.url()),
    );

    await primerFondoSubido.click();

    expect((await patchResponse).status()).toBe(200);

    await expect(primerFondoSubido).toHaveAttribute('aria-pressed', 'true');

    // El fondo que estaba seleccionado debe quedar deseleccionado.
    await expect(
      fondosPersonalizados.nth(0).locator('button.fondo-card'),
    ).toHaveAttribute('aria-pressed', 'false');
  });



  test('FON-06: conserva el fondo personalizado seleccionado después de recargar', async ({ page }) => {
    if (!userA) throw new Error('Usuario de prueba no creado');

    await openProfile(page);

    const imageBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=',
      'base64',
    );

    await page.getByLabel('Elegir imagen').setInputFiles({
      name: 'fondo-persistencia.png',
      mimeType: 'image/png',
      buffer: imageBuffer,
    });

    const uploadResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        backgroundUploadUrl(userA!.id).test(response.url()),
    );

    await page.getByRole('button', { name: 'Subir', exact: true }).click();

    expect((await uploadResponse).status()).toBe(201);

    const customBackground = page.getByRole('button', {
      name: 'Seleccionar Fondo personalizado',
    });

    await expect(customBackground).toHaveAttribute('aria-pressed', 'true');

    // Recargar la página para comprobar que la selección se conserva.
    await page.reload();

    await expect(
      page.getByRole('heading', { name: 'Fondos' }),
    ).toBeVisible();

    const backgroundAfterReload = page.getByRole('button', {
      name: 'Seleccionar Fondo personalizado',
    });

    await expect(backgroundAfterReload).toBeVisible();
    await expect(backgroundAfterReload).toHaveAttribute('aria-pressed', 'true');
  });



  test('FON-07: permite eliminar un fondo personalizado', async ({ page }) => {
    if (!userA) throw new Error('Usuario de prueba no creado');

    await openProfile(page);

    const imageBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=',
      'base64',
    );

    await page.getByLabel('Elegir imagen').setInputFiles({
      name: 'fondo-eliminar.png',
      mimeType: 'image/png',
      buffer: imageBuffer,
    });

    const uploadResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        backgroundUploadUrl(userA!.id).test(response.url()),
    );

    await page.getByRole('button', { name: 'Subir', exact: true }).click();

    expect((await uploadResponse).status()).toBe(201);

    await expect(
      page.getByRole('button', {
        name: 'Seleccionar Fondo personalizado',
      }),
    ).toBeVisible();

    // Aceptar la confirmación de eliminación.
    page.once('dialog', (dialog) => dialog.accept());

    const deleteResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'DELETE' &&
        new RegExp(`/users/${userA!.id}/backgrounds/[^/]+$`).test(response.url()),
    );

    await page.getByRole('button', {
      name: 'Eliminar fondo personalizado',
    }).click();

    expect((await deleteResponse).status()).toBe(200);

    await expect(
      page.locator('.fondo-card-wrapper'),
    ).toHaveCount(0);

    await expect(
      page.getByText('Fondo eliminado correctamente.', { exact: true }),
    ).toBeVisible();
  });



  test('FON-08: permite cancelar la eliminación de un fondo personalizado', async ({ page }) => {
    if (!userA) throw new Error('Usuario de prueba no creado');

    await openProfile(page);

    const imageBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=',
      'base64',
    );

    await page.getByLabel('Elegir imagen').setInputFiles({
      name: 'fondo-no-eliminar.png',
      mimeType: 'image/png',
      buffer: imageBuffer,
    });

    const uploadResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        backgroundUploadUrl(userA!.id).test(response.url()),
    );

    await page.getByRole('button', { name: 'Subir', exact: true }).click();

    expect((await uploadResponse).status()).toBe(201);

    const customBackground = page.getByRole('button', {
      name: 'Seleccionar Fondo personalizado',
    });

    await expect(customBackground).toBeVisible();

    let deleteCount = 0;

    page.on('request', (request) => {
      if (
        request.method() === 'DELETE' &&
        new RegExp(`/users/${userA!.id}/backgrounds/[^/]+$`).test(request.url())
      ) {
        deleteCount++;
      }
    });

    // Cancelar el diálogo de confirmación.
    page.once('dialog', (dialog) => dialog.dismiss());

    await page.getByRole('button', {
      name: 'Eliminar fondo personalizado',
    }).click();

    // El fondo debe permanecer.
    await expect(customBackground).toBeVisible();
    await expect(page.locator('.fondo-card-wrapper')).toHaveCount(1);

    // No debe haberse enviado la petición DELETE.
    expect(deleteCount).toBe(0);
  });



  test('FON-09: impide subir más de seis fondos personalizados', async ({ page }) => {
    if (!userA) throw new Error('Usuario de prueba no creado');

    await openProfile(page);

    const imageBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=',
      'base64',
    );

    // Subir seis fondos para alcanzar el límite.
    for (let i = 1; i <= 6; i++) {
      await page.getByLabel('Elegir imagen').setInputFiles({
        name: `fondo-limite-${i}.png`,
        mimeType: 'image/png',
        buffer: imageBuffer,
      });

      const uploadResponse = page.waitForResponse(
        (response) =>
          response.request().method() === 'POST' &&
          backgroundUploadUrl(userA!.id).test(response.url()),
      );

      await page.getByRole('button', { name: 'Subir', exact: true }).click();

      expect((await uploadResponse).status()).toBe(201);

      await expect(
        page.getByText('Imagen cargada correctamente.', { exact: true }),
      ).toBeVisible();
    }

    // Deben aparecer los seis fondos.
    await expect(page.locator('.fondo-card-wrapper')).toHaveCount(6);

    // La zona de subida debe indicar que se alcanzó el límite.
    await expect(
      page.getByText('Ya tienes 6 fondos personalizados.', { exact: true }),
    ).toBeVisible();

    await expect(
      page.getByText('Elimina uno para subir otro.', { exact: true }),
    ).toBeVisible();

    // Ya no debe estar disponible el selector de archivos.
    await expect(page.getByLabel('Elegir imagen')).toHaveCount(0);
  });



  test('FON-10: el backend rechaza un séptimo fondo personalizado', async ({ request }) => {
    if (!userA) throw new Error('Usuario de prueba no creado');

    const apiUrl = `${process.env.E2E_API_URL}/users/${userA.id}/backgrounds`;

    const imageBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=',
      'base64',
    );

    // Crear seis fondos directamente mediante la API.
    for (let i = 1; i <= 6; i++) {
      const response = await request.post(apiUrl, {
        headers: {
          Authorization: `Bearer ${userA.token}`,
        },
        multipart: {
          image: {
            name: `fondo-backend-${i}.png`,
            mimeType: 'image/png',
            buffer: imageBuffer,
          },
        },
      });

      expect(response.status()).toBe(201);
    }

    // Intentar subir un séptimo fondo directamente.
    const seventhResponse = await request.post(apiUrl, {
      headers: {
        Authorization: `Bearer ${userA.token}`,
      },
      multipart: {
        image: {
          name: 'fondo-backend-septimo.png',
          mimeType: 'image/png',
          buffer: imageBuffer,
        },
      },
    });

    expect(seventhResponse.status()).toBe(400);

    const error = await seventhResponse.json();

    expect(error.message).toBe(
      'Solo puedes tener 6 fondos personalizados',
    );
  });

});
