import type { PlayerStats } from '@shared/types/realtime.types';
import type { PowerId } from '@shared/types/user.types';
import { rotateActivePiece, type ActivePiece } from '../components/ActivePiece';
import { PIECE_SHAPES, type PieceMatrix, type PieceType } from './piece-data';
export type { PieceType } from './piece-data';

// Reglas de Tetris (tablero, piezas, colisiones, líneas, niveles y puntaje),
// independientes de Phaser y de Angular. La escena Game de Phaser las usa para
// dibujar el tablero; así las reglas se pueden probar y reutilizar por separado.

export const COLS = 10;
export const ROWS = 20;

/** Celda de la pieza que deja caer el poder Block (se dibuja en gris). */
export const BLOCK_CELL = 'B';
export type BlockCell = typeof BLOCK_CELL;

export type Cell = PieceType | BlockCell | null;

const PIECE_TYPES = Object.keys(PIECE_SHAPES) as PieceType[];

/** Puntos por líneas eliminadas a la vez (se multiplican por nivel + 1). */
const LINE_POINTS = [0, 100, 300, 500, 800];
const LINES_PER_LEVEL = 10;
const LOCK_DELAY_MS = 500;
/** Próximas piezas que ve el jugador. */
export const PREVIEW_SIZE = 5;
/** Paso máximo de simulación: el tiempo largo se avanza en pasos cortos. */
const MAX_STEP_MS = 50;

/** Poderes que se aplican después de que el jugador fija su pieza actual. */
export type AfterLockPower = Extract<PowerId, 'block' | 'gravity-minus' | 'gravity-plus' | 'chaos'>;

/** Gravity +: la siguiente pieza cae este número de veces más rápido. */
export const GRAVITY_PLUS_FACTOR = 5;
/** Chaos: huecos por fila (mínimo y máximo). */
export const CHAOS_MIN_HOLES = 2;
export const CHAOS_MAX_HOLES = 4;

/** Chaos: filas que se agregan según la altura de la pila. */
export function chaosRowsForHeight(height: number): number {
  if (height <= 5) return 3;
  if (height <= 10) return 2;
  return 1;
}

function rotateMatrix(matrix: PieceMatrix): PieceMatrix {
  const size = matrix.length;
  return matrix.map((row, y) => row.map((_, x) => matrix[size - 1 - x]![y]!));
}

/** Milisegundos entre cada caída automática según el nivel. */
export function gravityInterval(level: number): number {
  //return Math.max(80, 800 - level * 70);
  return 725 * 0.85 ** level + level;
}

export class TetrisEngine {
  readonly board: Cell[][] = Array.from({ length: ROWS }, () => Array<Cell>(COLS).fill(null));
  current: ActivePiece | null = null;
  stats: PlayerStats;
  isOver = false;

  /** Fuente de azar de los poderes (se puede reemplazar en las pruebas). */
  random: () => number = Math.random;

  private readonly queue: PieceType[] = [];
  private gravityElapsed = 0;
  private lockElapsed = 0;

  /** Poderes del rival que esperan a que el jugador fije su pieza (uno por pieza). */
  private readonly pendingPowers: AfterLockPower[] = [];
  /** Poderes diferidos cuyo efecto ya se aplicó y aún no notificó la escena. */
  private readonly resolvedPowers: AfterLockPower[] = [];
  /** Gravity -: la pieza actual no puede bajar ni dejarse caer. */
  private dropsDisabled = false;
  /** Gravity +: la pieza actual cae más rápido. */
  private gravityFactor = 1;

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
    const interval = gravityInterval(this.stats.level) / this.gravityFactor;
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

  /** Poderes que esperan a que el jugador fije su pieza. */
  get pendingPowerCount(): number {
    return this.pendingPowers.length;
  }

  /** La pieza actual tiene desactivados el soft drop y el hard drop (Gravity -). */
  get dropsBlocked(): boolean {
    return this.dropsDisabled;
  }

  /** Multiplicador de velocidad de la pieza actual (Gravity +). */
  get speedFactor(): number {
    return this.gravityFactor;
  }

  /**
   * Aplica un poder al tablero actual.
   * - Push y Shuffle: de inmediato.
   * - Block, Gravity -, Gravity + y Chaos: cuando el jugador fija su pieza
   *   actual, uno por cada pieza que fije.
   */
  applyPower(power: PowerId): boolean {
    if (this.isOver) return false;
    switch (power) {
      case 'push':
        this.pushToWall(this.random() < 0.5 ? -1 : 1);
        return false;
      case 'shuffle':
        this.shuffleNext();
        return false;
      default:
        this.pendingPowers.push(power);
        return true;
    }
  }

  /** Drena los poderes diferidos que terminaron de aplicarse. */
  takeResolvedPowers(): AfterLockPower[] {
    return this.resolvedPowers.splice(0);
  }

  /** Push: mueve la pieza que cae hasta el borde izquierdo (-1) o derecho (1). */
  pushToWall(direction: -1 | 1): void {
    const piece = this.current;
    if (this.isOver || !piece) return;
    while (this.fits(piece.matrix, piece.x + direction, piece.y)) piece.x += direction;
  }

  /** Shuffle: revuelve las próximas piezas que ve el jugador. */
  shuffleNext(): void {
    this.fillQueue();
    const next = this.queue.slice(0, PREVIEW_SIZE);
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [next[i], next[j]] = [next[j]!, next[i]!];
    }
    this.queue.splice(0, PREVIEW_SIZE, ...next);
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
    if (this.isOver || !piece || this.dropsDisabled) return;
    if (this.fits(piece.matrix, piece.x, piece.y + 1)) {
      piece.y++;
      this.stats = { ...this.stats, score: this.stats.score + 1 };
      this.gravityElapsed = 0;
    }
  }

  /** Deja caer la pieza hasta el fondo (2 puntos por fila). */
  hardDrop(): void {
    const piece = this.current;
    if (this.isOver || !piece || this.dropsDisabled) return;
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

    // Filas que ya estaban llenas (por la pieza de un Block): no se eliminan
    // hasta que el jugador complete una línea él mismo.
    const fullBefore = this.countFullRows();

    piece.matrix.forEach((row, r) =>
      row.forEach((filled, c) => {
        const y = piece.y + r;
        if (filled && y >= 0) this.board[y]![piece.x + c] = piece.type;
      }),
    );

    // Si quedó algo por encima del tablero, el jugador pierde.
    const lockedAboveTop = piece.matrix.some((row, r) => row.some((filled) => filled && piece.y + r < 0));
    if (this.countFullRows() > fullBefore) this.clearLines();
    if (lockedAboveTop) {
      this.endGame();
      return;
    }

    // Los efectos de Gravity - y Gravity + duran solo la pieza que se acaba de fijar.
    this.dropsDisabled = false;
    this.gravityFactor = 1;

    // Un poder pendiente del rival por cada pieza fijada.
    const power = this.pendingPowers.shift();
    if (power === 'block' && !this.placeRandomPiece()) {
      this.resolvedPowers.push(power);
      return this.endGame();
    }
    if (power === 'chaos' && !this.addChaosRows()) {
      this.resolvedPowers.push(power);
      return this.endGame();
    }

    this.spawn();
    if (power === 'gravity-minus') this.dropsDisabled = true;
    if (power === 'gravity-plus') this.gravityFactor = GRAVITY_PLUS_FACTOR;
    if (power) this.resolvedPowers.push(power);
  }

  private countFullRows(): number {
    return this.board.filter((row) => row.every((cell) => cell !== null)).length;
  }

  /** Altura de la pila: filas desde el fondo hasta el bloque más alto (0 si está vacía). */
  stackHeight(): number {
    const top = this.board.findIndex((row) => row.some((cell) => cell !== null));
    return top === -1 ? 0 : ROWS - top;
  }

  /**
   * Block: deja caer una pieza al azar (tipo, rotación y columna) directo sobre
   * la pila. No elimina las líneas que complete. Devuelve false si no cabe.
   */
  private placeRandomPiece(): boolean {
    const type = PIECE_TYPES[Math.floor(this.random() * PIECE_TYPES.length)]!;
    let matrix = PIECE_SHAPES[type].map((row) => [...row]);
    const turns = Math.floor(this.random() * 4);
    for (let i = 0; i < turns; i++) matrix = rotateMatrix(matrix);

    // Columnas donde la pieza cabe dentro del tablero (empezando por encima).
    const startY = -matrix.length;
    const columns: number[] = [];
    for (let x = -matrix.length; x <= COLS; x++) {
      if (this.fits(matrix, x, startY)) columns.push(x);
    }
    if (columns.length === 0) return false;

    const x = columns[Math.floor(this.random() * columns.length)]!;
    let y = startY;
    while (this.fits(matrix, x, y + 1)) y++;

    let fitsInBoard = true;
    matrix.forEach((row, r) =>
      row.forEach((filled, c) => {
        if (!filled) return;
        if (y + r < 0) fitsInBoard = false;
        else this.board[y + r]![x + c] = BLOCK_CELL;
      }),
    );
    return fitsInBoard;
  }

  /**
   * Chaos: agrega filas con huecos encima de la pila (3, 2 o 1 según su altura).
   * Devuelve false si no caben y la pila sale del tablero.
   */
  private addChaosRows(): boolean {
    const rows = chaosRowsForHeight(this.stackHeight());
    const top = ROWS - this.stackHeight();
    for (let i = 1; i <= rows; i++) {
      const y = top - i;
      if (y < 0) return false;
      this.board[y] = this.chaosRow();
    }
    return true;
  }

  private chaosRow(): Cell[] {
    const holes = CHAOS_MIN_HOLES + Math.floor(this.random() * (CHAOS_MAX_HOLES - CHAOS_MIN_HOLES + 1));
    const columns = Array.from({ length: COLS }, (_, x) => x);
    for (let i = columns.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [columns[i], columns[j]] = [columns[j]!, columns[i]!];
    }
    const empty = new Set(columns.slice(0, holes));
    return Array.from({ length: COLS }, (_, x) =>
      empty.has(x) ? null : PIECE_TYPES[Math.floor(this.random() * PIECE_TYPES.length)]!,
    );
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
