import type { BoardSnapshot, PieceLetter } from '@shared/types/realtime.types';

// Tamaño del tablero; debe coincidir con frontend/src/game/logic/TetrisEngine.ts.
export const BOARD_ROWS = 20;
export const BOARD_COLS = 10;

const PIECES: readonly PieceLetter[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
// 'B' = pieza gris que deja el poder Block.
const CELLS_REGEX = new RegExp(`^[IOTSZJLB.]{${BOARD_ROWS * BOARD_COLS}}$`);
const MAX_ACTIVE_CELLS = 4;
/** Debe coincidir con PREVIEW_SIZE de frontend/src/game/logic/TetrisEngine.ts. */
const MAX_NEXT_PIECES = 5;
/** Filas por encima del tablero donde puede aparecer una pieza nueva. */
const MIN_ACTIVE_Y = -4;

const isPiece = (value: unknown): value is PieceLetter =>
  typeof value === 'string' && (PIECES as readonly string[]).includes(value);

const isInt = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

// Valida el tablero que envía el cliente antes de guardarlo y reenviarlo al rival.
// Devuelve null si no tiene el formato esperado.
export function sanitizeBoard(input: unknown): BoardSnapshot | null {
  if (typeof input !== 'object' || input === null) return null;
  const { cells, active, next } = input as Record<string, unknown>;

  if (typeof cells !== 'string' || !CELLS_REGEX.test(cells)) return null;

  let cleanActive: BoardSnapshot['active'] = null;
  if (active !== null && active !== undefined) {
    if (typeof active !== 'object') return null;
    const { type, cells: activeCells } = active as Record<string, unknown>;
    if (!isPiece(type) || !Array.isArray(activeCells) || activeCells.length > MAX_ACTIVE_CELLS) return null;
    const coords: Array<[number, number]> = [];
    for (const cell of activeCells) {
      if (!Array.isArray(cell) || cell.length !== 2) return null;
      const [x, y] = cell as unknown[];
      if (!isInt(x, 0, BOARD_COLS - 1) || !isInt(y, MIN_ACTIVE_Y, BOARD_ROWS - 1)) return null;
      coords.push([x, y]);
    }
    cleanActive = { type, cells: coords };
  }

  if (!Array.isArray(next) || next.length > MAX_NEXT_PIECES || !next.every(isPiece)) return null;

  return { cells, active: cleanActive, next: [...next] };
}
