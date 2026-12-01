export const SQUARE_SIZE = 34;

/** Filas libres arriba del tablero, donde se muestra el puntaje (solo en práctica). */
export const HEADER_ROWS = 4;

import type { BoardSnapshot, PlayerStats } from '@shared/types/realtime.types';

/**
 * Modo en el que arranca el juego:
 * - 'practice': menú principal con botón Play y juego libre (/practice).
 * - 'versus': sin menú; Angular decide cuándo corre el juego (/versus).
 *   Sigue avanzando aunque la pestaña esté en segundo plano.
 * - 'spectator': solo dibuja el tablero del rival que llega por socket (/versus).
 */
export type GameMode = 'practice' | 'versus' | 'spectator';

/**
 * Filas de encabezado (Score, Level y Lines) según el modo. En 1 vs 1 no hay
 * encabezado: esos datos ya están en el panel lateral y así el tablero es más grande.
 */
export function headerRowsFor(mode: GameMode): number {
  return mode === 'practice' ? HEADER_ROWS : 0;
}

/** Lo que dibuja el modo 'spectator'. */
export interface SpectatorState {
  board: BoardSnapshot | null;
  stats: PlayerStats;
  /** El rival llenó su tablero. */
  finished: boolean;
}

/** Claves del registry de Phaser que Angular escribe para configurar el juego. */
export const REGISTRY = {
  mode: 'mode',
  running: 'running',
  initialStats: 'initialStats',
  /** Piezas fijas con las que arranca el tablero (al retomar una partida). */
  initialBoard: 'initialBoard',
  /** Solo en 'spectator': el estado del rival a dibujar. */
  spectator: 'spectator',
} as const;

/**
 * Eventos que la escena Game emite en `game.events` (uno por instancia de Phaser,
 * así no se mezclan entre juegos ni se acumulan al navegar).
 */
export const GAME_EVENTS = {
  stats: 'tetris:stats',
  next: 'tetris:next',
  over: 'tetris:game-over',
  /** El tablero cambió (piezas fijas, pieza que cae o próximas piezas). */
  board: 'tetris:board',
  /** El jugador presionó la tecla para lanzar el dado de poderes. */
  powerRequest: 'tetris:power-request',
  /** (Angular → escena) El rival lanzó un poder contra este tablero. */
  applyPower: 'tetris:apply-power',
} as const;
