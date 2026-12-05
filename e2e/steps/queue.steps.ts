import { Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';
import { getUserElo } from '../helpers/api';
import {
  clickPlay,
  expectCountdown,
  expectEloResult,
  expectGameOver,
  expectMatchedWith,
  expectOutcome,
  expectSearching,
  focusBoard,
  hardDrop,
  markReady,
  openVersusPage,
  readResultScores,
  waitForMatchStart,
} from '../helpers/versus';
import type { PlaywrightWorld } from '../support/world';

/**
 * Pasos parametrizados por etiqueta de jugador ("A", "B", ...) para escenarios
 * de matchmaking con varios jugadores. Cada jugador vive en su propio
 * BrowserContext, así que sus sesiones y sockets no se mezclan.
 */

Given('user {string} is logged in and waiting in the 1v1 queue', async function (
  this: PlaywrightWorld,
  label: string,
) {
  const { page } = await this.addPlayer(label);
  await openVersusPage(page);
  await clickPlay(page);
  await expectSearching(page);
});

When('user {string} logs in and clicks Play', async function (
  this: PlaywrightWorld,
  label: string,
) {
  const { page } = await this.addPlayer(label);
  await openVersusPage(page);
  await clickPlay(page);
});

Then('user {string} is matched with user {string}', async function (
  this: PlaywrightWorld,
  label: string,
  opponentLabel: string,
) {
  const { page } = this.player(label);
  const opponent = this.player(opponentLabel);
  await expectMatchedWith(page, opponent.user.username);
});

// ---------------------------------------------------------------------------
// Partida completa: dos jugadores juegan y uno pierde por llenar el tablero.
// ---------------------------------------------------------------------------

Given('user {string} with an Elo of {int} is logged in and waiting in the 1v1 queue', async function (
  this: PlaywrightWorld,
  label: string,
  elo: number,
) {
  const player = await this.addPlayer(label);
  expect(await getUserElo(this.apiRequest!, player.user.token)).toBe(elo);
  await openVersusPage(player.page);
  await clickPlay(player.page);
  await expectSearching(player.page);
});

Given('user {string} with an Elo of {int} logs in and clicks Play', async function (
  this: PlaywrightWorld,
  label: string,
  elo: number,
) {
  const player = await this.addPlayer(label);
  expect(await getUserElo(this.apiRequest!, player.user.token)).toBe(elo);
  await openVersusPage(player.page);
  await clickPlay(player.page);
});

Given('both players mark ready', async function (this: PlaywrightWorld) {
  for (const { page } of this.players.values()) {
    await markReady(page);
  }
});

Then('both players see a {int} second countdown before the match starts', async function (
  this: PlaywrightWorld,
  seconds: number,
) {
  for (const { page } of this.players.values()) {
    await expectCountdown(page, seconds);
  }
  for (const { page } of this.players.values()) {
    await waitForMatchStart(page);
  }
});

When('user {string} hard-drops {int} pieces', async function (
  this: PlaywrightWorld,
  label: string,
  count: number,
) {
  const { page } = this.player(label);
  await focusBoard(page);
  for (let i = 0; i < count; i++) {
    await hardDrop(page);
    await page.waitForTimeout(150);
  }
});

When('user {string} hard-drops pieces as fast as possible until topping out', async function (
  this: PlaywrightWorld,
  label: string,
) {
  const { page } = this.player(label);
  await focusBoard(page);
  const volver = page.getByRole('button', { name: 'Volver' });
  for (let i = 0; i < 80 && !(await volver.isVisible()); i++) {
    await hardDrop(page);
    await page.waitForTimeout(60);
  }
  await expectGameOver(page);
});

Then('both players see the game over screen', async function (this: PlaywrightWorld) {
  for (const { page } of this.players.values()) {
    await expectGameOver(page);
  }
});

Then('both players see that user {string} won and user {string} lost', async function (
  this: PlaywrightWorld,
  winner: string,
  _loser: string,
) {
  for (const [label, { page }] of this.players) {
    await expectOutcome(page, label === winner ? 'won' : 'lost');
  }
});

Then('both players see user {string} gain {int} Elo, to a new rating of {int}', async function (
  this: PlaywrightWorld,
  label: string,
  gain: number,
  after: number,
) {
  const name = this.player(label).user.username;
  for (const { page } of this.players.values()) {
    await expectEloResult(page, name, after, gain);
  }
});

Then('both players see user {string} lose {int} Elo, to a new rating of {int}', async function (
  this: PlaywrightWorld,
  label: string,
  loss: number,
  after: number,
) {
  const name = this.player(label).user.username;
  for (const { page } of this.players.values()) {
    await expectEloResult(page, name, after, -loss);
  }
});

Then("both players see user {string}'s final score between {int} and {int} points", async function (
  this: PlaywrightWorld,
  label: string,
  min: number,
  max: number,
) {
  for (const [pageLabel, { page }] of this.players) {
    const scores = await readResultScores(page);
    const value = pageLabel === label ? scores.you : scores.opponent;
    expect(value).toBeGreaterThanOrEqual(min);
    expect(value).toBeLessThanOrEqual(max);
  }
});
