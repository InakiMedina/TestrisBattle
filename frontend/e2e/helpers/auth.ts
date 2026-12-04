import { expect, type Page } from '@playwright/test';
import { getEnvVar } from './env';

/**
 * Función auxiliar que inicia sesión a través del formulario de login.
 * Si el inicio de sesión es exitoso, la aplicación redirige al usuario:
 * (los administradores van a /admin/users, los jugadores a ?returnUrl= o /practice).
 */
export async function loginByUI(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/login');

  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Iniciar Sesión' }).click();

  await expect(page).not.toHaveURL(/\/login/);
}

/** 
 * Función que inicia sesión con loginByUI usando las credenciales de administrador
 * definidas en las variables de entorno.
*/
export async function loginAsAdmin(page: Page): Promise<void> {
  const email = getEnvVar('E2E_ADMIN_EMAIL');
  const password = getEnvVar('E2E_ADMIN_PASSWORD');

  if (!email || !password) {
    throw new Error('Admin credentials are not defined in environment variables.');
  }

  await loginByUI(page, email, password);
  await expect(page).toHaveURL(/\/admin\/users/);
}
