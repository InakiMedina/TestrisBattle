import { expect, type Page } from '@playwright/test';

/**
 * Page-scoped helpers for the 1v1 (versus) page.
 * Reused by both the single-player and multi-player queue steps so that the
 * same UI interaction is described in exactly one place.
 */

/* Navega a la página de 1 vs 1 desde el enlace de la barra de navegación. */
export async function openVersusPage(page: Page): Promise<void> {
  await page.getByRole('link', { name: '1 vs 1', exact: true }).click();
  await expect(page).toHaveURL(/\/versus$/);
}

/**
 * Hace clic en el botón Play.
 * El nombre accesible real es "▶ Play" (icono + texto), por eso NO se usa
 * exact: true: la coincidencia por subcadena encuentra el botón igualmente.
 */
export async function clickPlay(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Play' }).click();
}

/* Confirma que el jugador está esperando rival en la cola. */
export async function expectSearching(page: Page): Promise<void> {
  await expect(page.getByText('Buscando rival…', { exact: true })).toBeVisible({
    timeout: 10_000,
  });
}

/**
 * Confirma que el jugador fue emparejado con un rival concreto.
 * El cartel "Rival encontrado: <username>" se consulta como una sola unidad
 * para evitar colisiones con el nombre del rival que aparece en otros paneles.
 */
export async function expectMatchedWith(page: Page, opponentUsername: string): Promise<void> {
  const banner = page.getByText('Rival encontrado:', { exact: false });
  await expect(banner).toBeVisible({ timeout: 10_000 });
  await expect(banner).toContainText(opponentUsername);
}

/* Marca "Listo" (botón "▶ Listo"), sin exact por el icono que precede al texto. */
export async function markReady(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Listo' }).click();
}

/**
 * Confirma que aparece la cuenta regresiva previa a la partida y que el número
 * mostrado está dentro del rango esperado (1..maxSeconds).
 */
export async function expectCountdown(page: Page, maxSeconds: number): Promise<void> {
  const countdown = page.locator('.countdown');
  await expect(countdown).toBeVisible({ timeout: 10_000 });
  const value = Number((await countdown.innerText()).trim());
  expect(value).toBeGreaterThanOrEqual(1);
  expect(value).toBeLessThanOrEqual(maxSeconds);
}

/* Espera a que termine la cuenta regresiva: el overlay desaparece al empezar a jugar. */
export async function waitForMatchStart(page: Page): Promise<void> {
  await expect(page.locator('.countdown')).toBeHidden({ timeout: 10_000 });
}

/**
 * Da foco al tablero propio. El teclado del juego escucha en window, así que
 * basta con que el foco no esté en un input; un clic en el tablero lo asegura.
 */
export async function focusBoard(page: Page): Promise<void> {
  await page.locator('section[aria-label="Tu tablero"]').click({ position: { x: 4, y: 4 } });
}

/* Deja caer la pieza actual de golpe (hard drop = tecla Espacio). */
export async function hardDrop(page: Page): Promise<void> {
  await page.keyboard.press('Space');
}

/* La pantalla de fin de partida está visible cuando aparece el botón "Volver". */
export async function expectGameOver(page: Page): Promise<void> {
  await expect(page.getByRole('button', { name: 'Volver' })).toBeVisible({ timeout: 15_000 });
}

/* Verifica el resultado mostrado: "¡Ganaste!" o "Perdiste". */
export async function expectOutcome(page: Page, outcome: 'won' | 'lost'): Promise<void> {
  await expect(page.locator('.result')).toHaveText(outcome === 'won' ? '¡Ganaste!' : 'Perdiste');
}

/**
 * Verifica que la línea de elo contenga "<nombre> <elo final> (<±cambio>)".
 * La UI solo muestra el elo final y el cambio; el valor previo no se dibuja.
 * Este texto aparece en ambas pantallas (como jugador y como rival).
 */
export async function expectEloResult(
  page: Page,
  name: string,
  after: number,
  change: number,
): Promise<void> {
  const sign = change > 0 ? '+' : '';
  await expect(page.locator('.result-elo')).toContainText(`${name} ${after} (${sign}${change})`);
}

/** Lee los puntajes del marcador final: "Tú <tuyo> — <rival> <nombre rival>". */
export async function readResultScores(page: Page): Promise<{ you: number; opponent: number }> {
  const text = await page.locator('.result-detail').innerText();
  const match = text.match(/Tú\s+(\d+)\s*—\s*(\d+)/);
  if (!match) throw new Error(`Could not parse result scores from: "${text}"`);
  return { you: Number(match[1]), opponent: Number(match[2]) };
}
