export const SQUARE_SIZE = 34;

import type { BoardSnapshot, PlayerStats } from '@shared/types/realtime.types';
import type { PowerId } from '@shared/types/user.types';

/**
 * Modo en el que arranca el juego:
 * - 'practice': menú principal con botón Play y juego libre (/practice).
 * - 'versus': sin menú; Angular decide cuándo corre el juego (/versus).
 *   Sigue avanzando aunque la pestaña esté en segundo plano.
 * - 'spectator': solo dibuja el tablero del rival que llega por socket (/versus).
 */
export type GameMode = 'practice' | 'versus' | 'spectator';

/**
 * No se reservan filas para un encabezado: las estadísticas se muestran en Angular.
 */
export function headerRowsFor(_mode: GameMode): number {
  return 0;
}

/** Lo que dibuja el modo 'spectator'. */
export interface SpectatorState {
  board: BoardSnapshot | null;
  stats: PlayerStats;
  /** El rival llenó su tablero. */
  finished: boolean;
}

export interface PowerResolution {
  power: PowerId;
  actionId: number | null;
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
  /** (Escena → Angular) El poder terminó de aplicarse al tablero. */
  powerResolved: 'tetris:power-resolved',
} as const;
