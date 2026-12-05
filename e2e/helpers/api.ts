import type { APIRequestContext, APIResponse } from '@playwright/test';
import { getEnvVar } from './env';

/**
 * Helpers que usan el request de Playwright para hablar directo con la API de TestrisBattle.
 * Solo preparan y limpian datos; no cuentan como login de prueba.
 *
 * E2E_API_URL debe incluir el prefijo /api (igual que apiUrl en environment.ts),
 * por ejemplo: http://localhost:8000/api
 */

/* Variable que guarda la ruta de la API, para no repetirla en cada request. */
function apiUrl(path: string): string {
  return `${getEnvVar('E2E_API_URL').replace(/\/+$/, '')}${path}`;
}

/* Validador de respuesta de la API. Si falló, indica la acción que se intentaba y el status code. */
async function ensureOk(response: APIResponse, action: string): Promise<void> {
  if (!response.ok()) {
    throw new Error(`${action} failed: ${response.status()} ${await response.text()}`);
  }
}

export interface TestUser {
  id: string;
  username: string;
  email: string;
  password: string;
  token: string;
}

/* Lee el usuario autenticado (incluye su elo) con su propio token. */
export async function getUserElo(request: APIRequestContext, token: string): Promise<number> {
  const response = await request.get(apiUrl('/auth/me'), {
    headers: { Authorization: `Bearer ${token}` },
  });
  await ensureOk(response, 'Fetch current user');

  const data = await response.json();
  return data.user.elo;
}

export async function getAdminToken(request: APIRequestContext): Promise<string> {
  const response = await request.post(apiUrl('/auth/login'), {
    data: {
      email: getEnvVar('E2E_ADMIN_EMAIL'),
      password: getEnvVar('E2E_ADMIN_PASSWORD'),
    },
  });
  await ensureOk(response, 'Admin login');

  const data = await response.json();
  return data.token;
}

/**
 * Registra un usuario nuevo con datos únicos.
 * Devuelve también la contraseña para poder iniciar sesión con él en la prueba.
 */
export async function createTestUser(request: APIRequestContext): Promise<TestUser> {
  // El username admite máximo 20 caracteres: letras, números, - y _
  const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const username = `e2e_${suffix}`;
  const email = `e2e_${suffix}@example.com`;
  const password = 'E2eTest1234!';

  const response = await request.post(apiUrl('/auth/register'), {
    data: { username, email, password },
  });
  await ensureOk(response, 'Test user registration');

  const data = await response.json();
  return { id: data.user.id, username, email, password, token: data.token };
}

/* Acepta 404 sin fallar porque el usuario puede haber sido borrado en una prueba anterior */
export async function deleteUserById(
  request: APIRequestContext,
  userId: string,
  token: string,
): Promise<APIResponse> {
  const response = await request.delete(apiUrl(`/users/${userId}`), {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (response.status() === 404) {
    console.warn(`User with ID ${userId} not found. It may have already been deleted.`);
    return response;
  }
  await ensureOk(response, 'User deletion');
  return response;
}
