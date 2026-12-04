// Contrato de eventos de tiempo real (Socket.IO) del modo 1 vs 1.
// Lo comparten el backend (servidor) y el frontend (cliente) para que ambos
// lados usen exactamente los mismos nombres de eventos y payloads.
// Solo contiene tipos: se importa con `import type` y no genera código.

/** Puntaje que un jugador reporta durante la partida. */
export interface PlayerStats {
  score: number;
  level: number;
  lines: number;
  elo?: number;
}

import type { PowerId } from './user.types';

/** Resultado del dado de poderes: la cara (1 a 6) y el poder que activó. */
export interface DiceRoll {
  face: number;
  powerId: PowerId;
}

/** Tipos de pieza de Tetris. */
export type PieceLetter = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

/** Tablero de un jugador, para mostrárselo a su rival y restaurarlo al recargar. */
export interface BoardSnapshot {
  /**
   * Piezas fijas, fila por fila de arriba hacia abajo (20 filas × 10 columnas = 200
   * caracteres): la letra de la pieza, 'B' si es de la pieza gris del poder Block,
   * o '.' si la celda está vacía.
   */
  cells: string;
  /** Pieza que va cayendo: su tipo y sus celdas [x, y] (y < 0 = arriba del tablero). */
  active: { type: PieceLetter; cells: Array<[number, number]> } | null;
  /** Próximas piezas (hasta 5). */
  next: PieceLetter[];
}

/** Fase de la partida. */
export type MatchPhase =
  | 'waiting' // emparejados, esperando a que ambos estén listos
  | 'countdown' // ambos listos, cuenta regresiva antes de iniciar
  | 'playing' // partida en curso
  | 'finished'; // partida terminada

/** Por qué terminó la partida. */
export type MatchEndReason =
  | 'topped-out' // un jugador llenó su tablero
  | 'forfeit' // un jugador abandonó la partida
  | 'disconnected'; // un jugador no volvió a conectarse a tiempo

/** Estado de un jugador dentro de la partida. */
export interface MatchPlayer {
  id: string;
  username: string;
  elo: number;
  /** Mejor puntaje en partidas clasificatorias (stats.highest_score_rank). */
  highScore: number;
  connected: boolean;
  ready: boolean;
  finished: boolean;
  stats: PlayerStats;
  /** Último tablero que reportó el jugador (null si aún no envía ninguno). */
  board: BoardSnapshot | null;
  /** Score del jugador cuando se reinició su contador para el dado (0 al empezar). */
  powerBase: number;
  /** Último dado que lanzó (null si aún no lanza ninguno). */
  lastRoll: DiceRoll | null;
}

export interface MatchResult {
  /** null si no hay ganador (empate). */
  winnerId: string | null;
  reason: MatchEndReason;
  eloChanges: Record<string, EloRatingChange>;
}

export interface EloRatingChange {
  before: number;
  change: number;
  after: number;
}

/** Fotografía completa de la partida vista por un jugador. */
export interface MatchSnapshot {
  matchId: string;
  phase: MatchPhase;
  /** Momento (epoch ms, reloj del servidor) en el que inicia la partida. */
  startsAt: number | null;
  /** Hora del servidor al generar la fotografía (para compensar diferencias de reloj). */
  serverTime: number;
  you: MatchPlayer;
  opponent: MatchPlayer;
  result: MatchResult | null;
}

/** Respuesta de `match:sync`: en qué situación está el usuario. */
export type SyncResponse =
  | { status: 'idle' }
  | { status: 'queued' }
  | { status: 'in-match'; match: MatchSnapshot };

/** Respuesta genérica (acknowledgement) de las acciones del cliente. */
export type AckResponse = { ok: true } | { ok: false; error: string };

/** Respuesta de `power:roll`. */
export type PowerRollResponse =
  | { ok: true; roll: DiceRoll; powerBase: number }
  | { ok: false; error: string };

export type MatchLeaveResponse =
  | {
      ok: true;
      outcome: 'pre-start-cancelled' | 'forfeit' | 'already-finished' | 'not-in-match';
    }
  | { ok: false; error: string };

// ---------------------------------------------------------------------------
// Eventos que ENVÍA el cliente y RECIBE el servidor
// ---------------------------------------------------------------------------
export interface ClientToServerEvents {
  /** Entrar a la cola de búsqueda de rival. */
  'queue:join': (ack: (res: AckResponse) => void) => void;
  /** Salir de la cola de búsqueda. */
  'queue:leave': (ack: (res: AckResponse) => void) => void;
  /** Marcarse como listo dentro de la partida. */
  'match:ready': (ack: (res: AckResponse) => void) => void;
  /** Enviar el puntaje actual (se envía cada vez que cambia). */
  'game:update': (stats: PlayerStats) => void;
  /** Avisar que el tablero se llenó (el jugador pierde). */
  'game:over': (stats: PlayerStats) => void;
  /** Enviar el tablero actual (se envía cuando cambia, máximo 10 veces por segundo). */
  'game:board': (board: BoardSnapshot) => void;
  /** Lanzar el dado de poderes; el poder se ejecuta de inmediato contra el rival. */
  'power:roll': (ack: (res: PowerRollResponse) => void) => void;
  /** Abandonar la partida (cuenta como derrota). */
  'match:leave': (ack: (res: MatchLeaveResponse) => void) => void;
  /** Pedir el estado actual; se usa al entrar a la vista y al reconectar. */
  'match:sync': (ack: (res: SyncResponse) => void) => void;
}

// ---------------------------------------------------------------------------
// Eventos que ENVÍA el servidor y RECIBE el cliente
// ---------------------------------------------------------------------------
export interface ServerToClientEvents {
  /** Se encontró rival y se creó la partida. */
  'match:found': (match: MatchSnapshot) => void;
  /** El rival cambió su estado de "listo". */
  'opponent:ready': (payload: { ready: boolean }) => void;
  /** El rival se desconectó o se reconectó. */
  'opponent:connection': (payload: { connected: boolean }) => void;
  /** Ambos están listos: la partida inicia en `startsAt`. */
  'match:start': (payload: { startsAt: number; serverTime: number }) => void;
  /** Un jugador salió antes de jugar; el rival vuelve a la cola. */
  'match:cancelled': (payload: { leftPlayer: string; requeued: boolean }) => void;
  /** El rival actualizó su puntaje. */
  'opponent:update': (stats: PlayerStats) => void;
  /** El rival actualizó su tablero. */
  'opponent:board': (board: BoardSnapshot) => void;
  /** Se guardaron el elo, la liga y las estadísticas del jugador tras una partida. */
  'player:updated': () => void;
  /** El rival lanzó el dado: su poder se aplica a tu tablero. */
  'opponent:power': (payload: { roll: DiceRoll; powerBase: number }) => void;
  /** La partida terminó. */
  'match:end': (payload: { result: MatchResult; you: PlayerStats; opponent: PlayerStats }) => void;
}

/** Datos que el servidor guarda en cada socket autenticado. */
export interface SocketData {
  user: { id: string; username: string; elo: number; highScore: number };
  role: 'admin' | 'usuario';
}
