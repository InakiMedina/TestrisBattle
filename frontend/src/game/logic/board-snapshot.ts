import type { BoardSnapshot, PieceLetter } from '@shared/types/realtime.types';
import type { ActivePiece } from '../components/ActivePiece';
import { BLOCK_CELL, COLS, PREVIEW_SIZE, ROWS, type Cell } from './TetrisEngine';

const PIECES = new Set<string>(['I', 'O', 'T', 'S', 'Z', 'J', 'L']);
const EMPTY = '.';

/** Celdas que ocupa la pieza que va cayendo, en coordenadas del tablero. */
export function activeCells(piece: ActivePiece): Array<[number, number]> {
  const cells: Array<[number, number]> = [];
  piece.matrix.forEach((row, r) =>
    row.forEach((filled, c) => {
      if (filled) cells.push([piece.x + c, piece.y + r]);
    }),
  );
  return cells;
}

/** Convierte el estado del juego al formato que se envía por socket. */
export function toBoardSnapshot(
  board: Cell[][],
  current: ActivePiece | null,
  next: PieceLetter[],
): BoardSnapshot {
  return {
    cells: board.map((row) => row.map((cell) => cell ?? EMPTY).join('')).join(''),
    active: current ? { type: current.type, cells: activeCells(current) } : null,
    next: next.slice(0, PREVIEW_SIZE),
  };
}

/** Clave para detectar si el tablero cambió desde el último envío. */
export function boardSnapshotKey(snapshot: BoardSnapshot): string {
  const active = snapshot.active
    ? `${snapshot.active.type}${snapshot.active.cells.map(([x, y]) => `${x},${y}`).join(';')}`
    : '-';
  return `${snapshot.cells}|${active}|${snapshot.next.join('')}`;
}

/** Piezas fijas de un snapshot como matriz del tablero, o null si no es válido. */
export function parseBoardCells(cells: string | null | undefined): Cell[][] | null {
  if (typeof cells !== 'string' || cells.length !== ROWS * COLS) return null;
  const board: Cell[][] = [];
  for (let y = 0; y < ROWS; y++) {
    const row: Cell[] = [];
    for (let x = 0; x < COLS; x++) {
      const char = cells[y * COLS + x]!;
      if (char === EMPTY) row.push(null);
      else if (PIECES.has(char)) row.push(char as PieceLetter);
      else if (char === BLOCK_CELL) row.push(BLOCK_CELL);
      else return null;
    }
    board.push(row);
  }
  return board;
}
