import type { PlayerStats } from '@shared/types/realtime.types';
import { rotateActivePiece, type ActivePiece } from '../components/ActivePiece';
import { PIECE_SHAPES, type PieceMatrix, type PieceType } from './piece-data';
export type { PieceType } from './piece-data';

// Reglas de Tetris (tablero, piezas, colisiones, líneas, niveles y puntaje),
// independientes de Phaser y de Angular. La escena Game de Phaser las usa para
// dibujar el tablero; así las reglas se pueden probar y reutilizar por separado.

export const COLS = 10;
export const ROWS = 20;

export type Cell = PieceType | null;

const PIECE_TYPES = Object.keys(PIECE_SHAPES) as PieceType[];

/** Puntos por líneas eliminadas a la vez (se multiplican por nivel + 1). */
const LINE_POINTS = [0, 100, 300, 500, 800];
const LINES_PER_LEVEL = 10;
const LOCK_DELAY_MS = 500;
/** Próximas piezas que ve el jugador. */
export const PREVIEW_SIZE = 5;
/** Paso máximo de simulación: el tiempo largo se avanza en pasos cortos. */
const MAX_STEP_MS = 50;

/** Milisegundos entre cada caída automática según el nivel. */
export function gravityInterval(level: number): number {
  return Math.max(80, 800 - level * 70);
}

export class TetrisEngine {
  readonly board: Cell[][] = Array.from({ length: ROWS }, () => Array<Cell>(COLS).fill(null));
  current: ActivePiece | null = null;
  stats: PlayerStats;
  isOver = false;

  private readonly queue: PieceType[] = [];
  private gravityElapsed = 0;
  private lockElapsed = 0;

  /**
   * @param initial Puntaje con el que arranca (para retomar una partida).
   * @param initialBoard Piezas fijas con las que arranca (para retomar una partida).
   */
  constructor(initial: Partial<PlayerStats> = {}, initialBoard: Cell[][] | null = null) {
    this.stats = {
      score: initial.score ?? 0,
      lines: initial.lines ?? 0,
      level: initial.level ?? Math.floor((initial.lines ?? 0) / LINES_PER_LEVEL),
    };
    if (initialBoard) {
      initialBoard.forEach((row, y) =>
        row.forEach((cell, x) => {
          if (y < ROWS && x < COLS) this.board[y]![x] = cell;
        }),
      );
    }
    this.spawn();
  }

  /** Próximas piezas para la vista previa. */
  get nextPieces(): PieceType[] {
    this.fillQueue();
    return this.queue.slice(0, PREVIEW_SIZE);
  }

  /** Posición vertical de la "sombra" de la pieza actual. */
  get ghostY(): number {
    const piece = this.current;
    if (!piece) return 0;
    let y = piece.y;
    while (this.fits(piece.matrix, piece.x, y + 1)) y++;
    return y;
  }

  /** Avanza el juego `deltaMs` milisegundos (gravedad y fijado de piezas). */
  tick(deltaMs: number): void {
    if (this.isOver || !this.current) return;

    if (this.isGrounded()) {
      this.lockElapsed += deltaMs;
      if (this.lockElapsed >= LOCK_DELAY_MS) this.lock();
      return;
    }

    this.gravityElapsed += deltaMs;
    const interval = gravityInterval(this.stats.level);
    while (this.gravityElapsed >= interval && !this.isGrounded()) {
      this.gravityElapsed -= interval;
      this.current.y++;
    }
  }

  /**
   * Avanza `deltaMs` milisegundos en pasos cortos, como si el juego hubiera
   * corrido cuadro por cuadro. Sirve para ponerse al día cuando pasó mucho
   * tiempo entre llamadas (por ejemplo, con la pestaña en segundo plano).
   */
  advance(deltaMs: number): void {
    let remaining = Math.max(0, deltaMs);
    while (remaining > 0 && !this.isOver) {
      const step = Math.min(remaining, MAX_STEP_MS);
      this.tick(step);
      remaining -= step;
    }
  }

  moveLeft(): void {
    this.shift(-1);
  }

  moveRight(): void {
    this.shift(1);
  }

  /** Baja una fila (1 punto). */
  softDrop(): void {
    const piece = this.current;
    if (this.isOver || !piece) return;
    if (this.fits(piece.matrix, piece.x, piece.y + 1)) {
      piece.y++;
      this.stats = { ...this.stats, score: this.stats.score + 1 };
      this.gravityElapsed = 0;
    }
  }

  /** Deja caer la pieza hasta el fondo (2 puntos por fila). */
  hardDrop(): void {
    const piece = this.current;
    if (this.isOver || !piece) return;
    const target = this.ghostY;
    const distance = target - piece.y;
    piece.y = target;
    this.stats = { ...this.stats, score: this.stats.score + distance * 2 };
    this.lock();
  }

  rotate(direction: 1 | -1 = 1): void {
    const piece = this.current;
    if (this.isOver || !piece) return;
    if (rotateActivePiece(piece, direction, (matrix, x, y) => this.fits(matrix, x, y))) {
      this.lockElapsed = 0;
    }
  }

  private shift(dx: number): void {
    const piece = this.current;
    if (this.isOver || !piece) return;
    if (this.fits(piece.matrix, piece.x + dx, piece.y)) {
      piece.x += dx;
      this.lockElapsed = 0;
    }
  }

  private isGrounded(): boolean {
    const piece = this.current;
    return !!piece && !this.fits(piece.matrix, piece.x, piece.y + 1);
  }

  private fits(matrix: PieceMatrix, x: number, y: number): boolean {
    for (let row = 0; row < matrix.length; row++) {
      for (let col = 0; col < matrix[row]!.length; col++) {
        if (!matrix[row]![col]) continue;
        const boardX = x + col;
        const boardY = y + row;
        if (boardX < 0 || boardX >= COLS || boardY >= ROWS) return false;
        if (boardY >= 0 && this.board[boardY]![boardX]) return false;
      }
    }
    return true;
  }

  private lock(): void {
    const piece = this.current;
    if (!piece) return;

    piece.matrix.forEach((row, r) =>
      row.forEach((filled, c) => {
        const y = piece.y + r;
        if (filled && y >= 0) this.board[y]![piece.x + c] = piece.type;
      }),
    );

    // Si quedó algo por encima del tablero, el jugador pierde.
    const lockedAboveTop = piece.matrix.some((row, r) => row.some((filled) => filled && piece.y + r < 0));
    this.clearLines();
    if (lockedAboveTop) {
      this.endGame();
      return;
    }
    this.spawn();
  }

  private clearLines(): void {
    let cleared = 0;
    for (let y = ROWS - 1; y >= 0; y--) {
      if (this.board[y]!.every((cell) => cell !== null)) {
        this.board.splice(y, 1);
        this.board.unshift(Array<Cell>(COLS).fill(null));
        cleared++;
        y++; // revisar de nuevo la misma fila
      }
    }
    if (cleared === 0) return;

    const lines = this.stats.lines + cleared;
    this.stats = {
      score: this.stats.score + LINE_POINTS[cleared]! * (this.stats.level + 1),
      lines,
      level: Math.max(this.stats.level, Math.floor(lines / LINES_PER_LEVEL)),
    };
  }

  private spawn(): void {
    this.fillQueue();
    const type = this.queue.shift()!;
    const matrix = PIECE_SHAPES[type].map((row) => [...row]);
    const piece: ActivePiece = {
      type,
      matrix,
      x: Math.floor((COLS - matrix.length) / 2),
      y: type === 'I' ? -1 : 0,
    };
    this.current = piece;
    this.gravityElapsed = 0;
    this.lockElapsed = 0;

    if (!this.fits(piece.matrix, piece.x, piece.y)) this.endGame();
  }

  private endGame(): void {
    this.isOver = true;
    this.current = null;
  }

  /** Bolsa de 7: cada grupo de 7 piezas contiene una de cada tipo, en orden aleatorio. */
  private fillQueue(): void {
    while (this.queue.length < PREVIEW_SIZE + 1) {
      const bag = [...PIECE_TYPES];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j]!, bag[i]!];
      }
      this.queue.push(...bag);
    }
  }
}
