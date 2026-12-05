import { After, Before, setWorldConstructor, World } from '@cucumber/cucumber';
import {
  chromium,
  request as playwrightRequest,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type Page,
} from '@playwright/test';
import { createTestUser, deleteUserById, getAdminToken, type TestUser } from '../helpers/api';
import { loginByUI } from '../helpers/auth';

/** Un jugador de prueba: su usuario en la API y su propia página de navegador. */
export interface Player {
  user: TestUser;
  page: Page;
}

export class PlaywrightWorld extends World {
  browser?: Browser;
  apiRequest?: APIRequestContext;
  adminToken?: string;
  testUser?: TestUser;
  readonly contexts: BrowserContext[] = [];
  readonly pages: Page[] = [];
  /** Jugadores con etiqueta (p. ej. "A", "B") para escenarios multijugador. */
  readonly players = new Map<string, Player>();

  get page(): Page {
    const page = this.pages[0];
    if (!page) throw new Error('No Playwright page has been created for this scenario.');
    return page;
  }

  /**
   * Crea un jugador aislado: una página en su propio BrowserContext (sesión
   * y cookies independientes), registra un usuario nuevo e inicia sesión por UI.
   */
  async addPlayer(label: string): Promise<Player> {
    if (!this.apiRequest) throw new Error('The API request context has not been started.');

    const page = await this.createPlayerPage();
    const user = await createTestUser(this.apiRequest);
    await loginByUI(page, user.email, user.password);

    const player: Player = { user, page };
    this.players.set(label, player);
    return player;
  }

  /** Devuelve un jugador previamente registrado o lanza un error si no existe. */
  player(label: string): Player {
    const player = this.players.get(label);
    if (!player) throw new Error(`No player registered for label "${label}".`);
    return player;
  }

  async start(): Promise<void> {
    const baseURL = process.env.E2E_APP_URL;
    if (!baseURL) throw new Error('E2E_APP_URL is not configured.');

    this.browser = await chromium.launch();
    this.apiRequest = await playwrightRequest.newContext();
    await this.createPlayerPage();
  }

  async createPlayerPage(): Promise<Page> {
    if (!this.browser) throw new Error('The Playwright browser has not been started.');

    const context = await this.browser.newContext({ baseURL: process.env.E2E_APP_URL });
    this.contexts.push(context);
    const page = await context.newPage();
    this.pages.push(page);
    return page;
  }

  async stop(): Promise<void> {
    await Promise.all(this.contexts.map((context) => context.close()));
    await this.browser?.close();
    try {
      // Reúne todos los usuarios creados (single-player y multijugador),
      // sin duplicados por id, para borrarlos todos al terminar.
      const usersById = new Map<string, TestUser>();
      if (this.testUser) usersById.set(this.testUser.id, this.testUser);
      for (const { user } of this.players.values()) usersById.set(user.id, user);

      if (usersById.size > 0 && this.apiRequest) {
        const adminToken = this.adminToken ?? (await getAdminToken(this.apiRequest));
        for (const user of usersById.values()) {
          await deleteUserById(this.apiRequest, user.id, adminToken);
        }
      }
    } finally {
      await this.apiRequest?.dispose();
    }
  }
}

setWorldConstructor(PlaywrightWorld);

Before(async function (this: PlaywrightWorld) {
  await this.start();
});

After(async function (this: PlaywrightWorld) {
  await this.stop();
});
