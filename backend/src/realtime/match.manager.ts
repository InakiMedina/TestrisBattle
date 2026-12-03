import { randomUUID } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import type {
  AckResponse,
  ClientToServerEvents,
  EloRatingChange,
  MatchPhase,
  MatchLeaveResponse,
  PowerRollResponse,
  MatchPlayer,
  MatchResult,
  MatchSnapshot,
  PlayerStats,
  ServerToClientEvents,
  SocketData,
  SyncResponse,
} from '@shared/types/realtime.types';
import {
  calculateEloChange,
  DEFAULT_ELO_K_FACTOR,
  type EloScore,
} from '../services/elo-calculator';
import { recordFinishedMatch } from '../services/matchRecorder.service';
import { getPlayerData } from '../services/playerData.service';
import { recordPowerUse } from '../services/powerUsage.service';
import { sanitizeBoard } from './board.sanitizer';
import { pointsToNextPower, rollDice } from './power.rules';

type IoServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
type IoSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

/** Segundos de cuenta regresiva cuando ambos jugadores están listos. */
const COUNTDOWN_MS = 3_000;
/** Tiempo que se espera a que un jugador desconectado vuelva antes de darle la partida por perdida. */
const RECONNECT_GRACE_MS = 30_000;
/** Tiempo que una partida terminada se conserva en memoria para que `match:sync` pueda mostrar el resultado. */
const FINISHED_RETENTION_MS = 2 * 60_000;
/** Límite superior razonable para los valores reportados por el cliente. */
const MAX_STAT_VALUE = 100_000_000;

interface Match {
  id: string;
  phase: MatchPhase;
  startsAt: number | null;
  players: [MatchPlayer, MatchPlayer];
  result: MatchResult | null;
  timers: Set<ReturnType<typeof setTimeout>>;
}

const emptyStats = (elo: number): PlayerStats => ({ score: 0, level: 0, lines: 0, elo });

/** Room de Socket.IO con todas las pestañas/conexiones de un mismo usuario. */
const userRoom = (userId: string) => `user:${userId}`;

function sanitizeStats(input: unknown): PlayerStats | null {
  if (typeof input !== 'object' || input === null) return null;
  const { score, level, lines } = input as Record<string, unknown>;
  const clean = (value: unknown) =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_STAT_VALUE
      ? Math.floor(value)
      : null;
  const s = clean(score);
  const lv = clean(level);
  const ln = clean(lines);
  if (s === null || lv === null || ln === null) return null;
  return { score: s, level: lv, lines: ln };
}

/**
 * Lleva la cola de búsqueda y las partidas 1 vs 1 en memoria.
 * Los jugadores se identifican por su id de usuario (no por socket), así una
 * reconexión o una segunda pestaña recuperan la misma partida.
 */
export class MatchManager {
  private readonly queue: string[] = [];
  private readonly queuedUsers = new Map<string, SocketData['user']>();
  private readonly matches = new Map<string, Match>();
  private readonly matchByUser = new Map<string, string>();
  private readonly connectionCount = new Map<string, number>();
  private readonly graceTimers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(private readonly io: IoServer) {}

  /** Indica si el usuario está buscando rival o tiene una partida sin terminar. */
  isBusy(userId: string): boolean {
    return this.queue.includes(userId) || this.activeMatchOf(userId) !== null;
  }

  register(socket: IoSocket): void {
    const user = socket.data.user;
    void socket.join(userRoom(user.id));
    this.onConnected(user.id);

    socket.on('queue:join', (ack) => void this.safeAckAsync(ack, () => this.joinQueue(socket)));
    socket.on('queue:leave', (ack) => this.safeAck(ack, () => this.leaveQueue(user.id)));
    socket.on('match:ready', (ack) => this.safeAck(ack, () => this.setReady(user.id)));
    socket.on('match:leave', (ack) => this.safeAck(ack, () => this.leaveMatch(user.id)));
    socket.on('game:update', (stats) => this.updateStats(user.id, stats));
    socket.on('game:over', (stats) => this.gameOver(user.id, stats));
    socket.on('game:board', (board) => this.updateBoard(user.id, board));
    socket.on('power:roll', (ack) => {
      let response: PowerRollResponse;
      try {
        response = this.rollPower(user.id);
      } catch (error) {
        console.error('[realtime] Error al lanzar el dado:', error);
        response = { ok: false, error: 'Error interno del servidor.' };
      }
      if (typeof ack === 'function') ack(response);
    });
    socket.on('match:sync', (ack) => {
      if (typeof ack === 'function') ack(this.sync(user.id));
    });

    socket.on('disconnect', () => this.onDisconnected(user.id));
  }

  // -------------------------------------------------------------------------
  // Conexión
  // -------------------------------------------------------------------------

  private onConnected(userId: string): void {
    const count = (this.connectionCount.get(userId) ?? 0) + 1;
    this.connectionCount.set(userId, count);
    if (count > 1) return; // otra pestaña del mismo usuario ya estaba conectada

    const grace = this.graceTimers.get(userId);
    if (grace) {
      clearTimeout(grace);
      this.graceTimers.delete(userId);
    }

    const match = this.activeMatchOf(userId);
    if (!match) return;
    const { me, opponent } = this.sides(match, userId);
    me.connected = true;
    this.io.to(userRoom(opponent.id)).emit('opponent:connection', { connected: true });
  }

  private onDisconnected(userId: string): void {
    const count = (this.connectionCount.get(userId) ?? 1) - 1;
    if (count > 0) {
      this.connectionCount.set(userId, count);
      return;
    }
    this.connectionCount.delete(userId);
    this.removeFromQueue(userId);

    const match = this.activeMatchOf(userId);
    if (!match) return;
    const { me, opponent } = this.sides(match, userId);
    me.connected = false;
    this.io.to(userRoom(opponent.id)).emit('opponent:connection', { connected: false });

    // Si no vuelve a tiempo, pierde la partida.
    const timer = setTimeout(() => {
      this.graceTimers.delete(userId);
      const current = this.activeMatchOf(userId);
      if (current) this.endMatch(current, opponent.id, 'disconnected');
    }, RECONNECT_GRACE_MS);
    this.graceTimers.set(userId, timer);
  }

  private isOnline(userId: string): boolean {
    return (this.connectionCount.get(userId) ?? 0) > 0;
  }

  // -------------------------------------------------------------------------
  // Cola y emparejamiento
  // -------------------------------------------------------------------------

  private async joinQueue(socket: IoSocket): Promise<AckResponse> {
    const userId = socket.data.user.id;
    if (socket.data.role !== 'usuario') {
      return { ok: false, error: 'Solo los jugadores pueden buscar partida.' };
    }
    if (this.activeMatchOf(userId)) {
      return { ok: false, error: 'Ya estás en una partida.' };
    }

    // El elo y el mejor puntaje cambian al terminar cada partida: se leen de la
    // base de datos en lugar de usar los que tenía el socket al conectarse.
    // Si la consulta falla, se usan los del socket.
    try {
      const playerData = await getPlayerData(userId);
      if (playerData) {
        socket.data.user = { ...socket.data.user, elo: playerData.elo, highScore: playerData.highScore };
      }
    } catch (error) {
      console.error(`[realtime] No se pudo leer el elo del jugador ${userId}:`, error);
    }

    // Mientras se leía la base de datos pudo desconectarse o entrar a una partida.
    if (!this.isOnline(userId)) {
      return { ok: false, error: 'Se perdió la conexión. Intenta de nuevo.' };
    }
    if (this.activeMatchOf(userId)) {
      return { ok: false, error: 'Ya estás en una partida.' };
    }
    this.forgetFinishedMatch(userId);

    if (!this.queue.includes(userId)) this.queue.push(userId);
    this.queuedUsers.set(userId, socket.data.user);
    this.tryPair();
    return { ok: true };
  }

  private leaveQueue(userId: string): AckResponse {
    this.removeFromQueue(userId);
    return { ok: true };
  }

  private removeFromQueue(userId: string): void {
    const index = this.queue.indexOf(userId);
    if (index >= 0) this.queue.splice(index, 1);
    this.queuedUsers.delete(userId);
  }

  private tryPair(): void {
    while (this.queue.length >= 2) {
      const firstId = this.queue.shift()!;
      const secondId = this.queue.shift()!;
      const first = this.queuedUsers.get(firstId);
      const second = this.queuedUsers.get(secondId);
      this.queuedUsers.delete(firstId);
      this.queuedUsers.delete(secondId);
      if (!first || !second) continue;
      this.createMatch(first, second);
    }
  }

  private createMatch(a: SocketData['user'], b: SocketData['user']): void {
    const toPlayer = (u: SocketData['user']): MatchPlayer => ({
      id: u.id,
      username: u.username,
      elo: u.elo,
      highScore: u.highScore,
      connected: this.isOnline(u.id),
      ready: false,
      finished: false,
      stats: emptyStats(u.elo),
      board: null,
      powerBase: 0,
      lastRoll: null,
    });

    const match: Match = {
      id: randomUUID(),
      phase: 'waiting',
      startsAt: null,
      players: [toPlayer(a), toPlayer(b)],
      result: null,
      timers: new Set(),
    };
    this.matches.set(match.id, match);
    this.matchByUser.set(a.id, match.id);
    this.matchByUser.set(b.id, match.id);

    for (const player of match.players) {
      this.io.to(userRoom(player.id)).emit('match:found', this.snapshot(match, player.id));
    }
  }

  // -------------------------------------------------------------------------
  // Partida
  // -------------------------------------------------------------------------

  private setReady(userId: string): AckResponse {
    const match = this.activeMatchOf(userId);
    if (!match) return { ok: false, error: 'No estás en una partida.' };
    if (match.phase !== 'waiting') return { ok: true };

    const { me, opponent } = this.sides(match, userId);
    me.ready = true;
    this.io.to(userRoom(opponent.id)).emit('opponent:ready', { ready: true });

    if (opponent.ready) {
      match.phase = 'countdown';
      match.startsAt = Date.now() + COUNTDOWN_MS;
      for (const player of match.players) {
        this.io
          .to(userRoom(player.id))
          .emit('match:start', { startsAt: match.startsAt, serverTime: Date.now() });
      }
      this.schedule(match, COUNTDOWN_MS, () => {
        if (match.phase === 'countdown') match.phase = 'playing';
      });
    }
    return { ok: true };
  }

  private updateStats(userId: string, input: unknown): void {
    const match = this.activeMatchOf(userId);
    if (!match || !this.acceptsGameEvents(match)) return;
    const stats = sanitizeStats(input);
    if (!stats) return;

    const { me, opponent } = this.sides(match, userId);
    if (me.finished) return;
    me.stats = { ...stats, elo: me.elo };
    this.io.to(userRoom(opponent.id)).emit('opponent:update', me.stats);
  }

  // Guarda el último tablero del jugador (para restaurarlo al recargar) y se lo
  // reenvía a su rival para que lo vea en vivo.
  private updateBoard(userId: string, input: unknown): void {
    const match = this.activeMatchOf(userId);
    if (!match || !this.acceptsGameEvents(match)) return;
    const board = sanitizeBoard(input);
    if (!board) return;

    const { me, opponent } = this.sides(match, userId);
    if (me.finished) return;
    me.board = board;
    this.io.to(userRoom(opponent.id)).emit('opponent:board', board);
  }

  // El servidor lanza el dado para que no se pueda hacer trampa desde el navegador.
  // El poder se ejecuta de inmediato: se le avisa al rival para que lo aplique en
  // su tablero, y el contador del jugador vuelve a empezar.
  private rollPower(userId: string): PowerRollResponse {
    const match = this.activeMatchOf(userId);
    if (!match || match.phase !== 'playing') return { ok: false, error: 'No hay una partida en curso.' };

    const { me, opponent } = this.sides(match, userId);
    if (me.finished || opponent.finished) return { ok: false, error: 'La partida ya terminó.' };
    if (pointsToNextPower(me.stats.score, me.powerBase) > 0) {
      return { ok: false, error: 'Todavía no tienes los puntos para lanzar el dado.' };
    }

    const roll = rollDice();
    me.powerBase = me.stats.score;
    me.lastRoll = roll;
    this.io.to(userRoom(opponent.id)).emit('opponent:power', { roll, powerBase: me.powerBase });
    // El poder se ejecuta al lanzar el dado: se registra en las estadísticas del jugador.
    void recordPowerUse(userId, roll.powerId);
    return { ok: true, roll, powerBase: me.powerBase };
  }

  private gameOver(userId: string, input: unknown): void {
    const match = this.activeMatchOf(userId);
    if (!match || !this.acceptsGameEvents(match)) return;
    const { me, opponent } = this.sides(match, userId);
    const stats = sanitizeStats(input);
    if (stats) me.stats = { ...stats, elo: me.elo };
    me.finished = true;
    this.endMatch(match, opponent.id, 'topped-out');
  }

  private leaveMatch(userId: string): MatchLeaveResponse {
    const match = this.matchOf(userId);
    if (!match) {
      this.removeFromQueue(userId);
      return { ok: true, outcome: 'not-in-match' };
    }
    if (match.phase === 'finished') {
      this.forgetFinishedMatch(userId);
      return { ok: true, outcome: 'already-finished' };
    }
    if (match.phase === 'waiting' || match.phase === 'countdown') {
      this.cancelBeforePlaying(match, userId);
      return { ok: true, outcome: 'pre-start-cancelled' };
    }

    const { opponent } = this.sides(match, userId);
    this.endMatch(match, opponent.id, 'forfeit');
    this.forgetFinishedMatch(userId);
    return { ok: true, outcome: 'forfeit' };
  }

  private cancelBeforePlaying(match: Match, userId: string): void {
    const { me, opponent } = this.sides(match, userId);
    this.clearTimers(match);
    this.matches.delete(match.id);

    for (const player of match.players) {
      if (this.matchByUser.get(player.id) === match.id) this.matchByUser.delete(player.id);
      const grace = this.graceTimers.get(player.id);
      if (grace) {
        clearTimeout(grace);
        this.graceTimers.delete(player.id);
      }
    }

    this.io.to(userRoom(me.id)).emit('match:cancelled', {
      leftPlayer: me.username,
      requeued: false,
    });

    if (!this.isOnline(opponent.id)) return;
    if (!this.queue.includes(opponent.id)) {
      this.queue.push(opponent.id);
      this.queuedUsers.set(opponent.id, {
        id: opponent.id,
        username: opponent.username,
        elo: opponent.elo,
        highScore: opponent.highScore,
      });
    }
    this.io.to(userRoom(opponent.id)).emit('match:cancelled', {
      leftPlayer: me.username,
      requeued: true,
    });
    this.tryPair();
  }

  private endMatch(match: Match, winnerId: string | null, reason: MatchResult['reason']): void {
    if (match.phase === 'finished') return;
    // La partida solo "empezó" si llegó a la fase de juego (después de la cuenta regresiva).
    const started = match.phase === 'playing';
    this.clearTimers(match);
    match.phase = 'finished';
    match.result = { winnerId, reason, eloChanges: this.calculateEloChanges(match, winnerId) };
    this.saveResult(match, started);

    for (const player of match.players) {
      const { me, opponent } = this.sides(match, player.id);
      this.io.to(userRoom(player.id)).emit('match:end', {
        result: match.result,
        you: me.stats,
        opponent: opponent.stats,
      });
      const grace = this.graceTimers.get(player.id);
      if (grace) {
        clearTimeout(grace);
        this.graceTimers.delete(player.id);
      }
    }

    // Se conserva un rato para que `match:sync` pueda mostrar el resultado.
    const cleanup = setTimeout(() => {
      for (const player of match.players) {
        if (this.matchByUser.get(player.id) === match.id) this.matchByUser.delete(player.id);
      }
      this.matches.delete(match.id);
    }, FINISHED_RETENTION_MS);
    cleanup.unref();
  }

  // Guarda la partida en MongoDB sin retrasar el aviso a los jugadores.
  private saveResult(match: Match, started: boolean): void {
    const result = match.result;
    if (!result) return;
    if (result.winnerId === null) {
      // Hoy no hay partidas sin ganador; el historial solo admite victoria o derrota.
      console.warn(`[partidas] La partida ${match.id} terminó sin ganador y no se guardó.`);
      return;
    }

    const [a, b] = match.players;
    const eloA = result.eloChanges[a.id];
    const eloB = result.eloChanges[b.id];
    if (!eloA || !eloB) return;

    void recordFinishedMatch({
      winnerId: result.winnerId,
      reason: result.reason,
      startedAt: started ? match.startsAt : null,
      endedAt: Date.now(),
      players: [
        { id: a.id, stats: { ...a.stats }, elo: eloA },
        { id: b.id, stats: { ...b.stats }, elo: eloB },
      ],
    }).then((saved) => {
      // Ya guardado: cada jugador puede volver a pedir su perfil actualizado.
      for (const playerId of saved) this.io.to(userRoom(playerId)).emit('player:updated');
    });
  }

  private sync(userId: string): SyncResponse {
    const match = this.matchOf(userId);
    if (match) return { status: 'in-match', match: this.snapshot(match, userId) };
    if (this.queue.includes(userId)) return { status: 'queued' };
    return { status: 'idle' };
  }

  private calculateEloChanges(
    match: Match,
    winnerId: string | null,
  ): Record<string, EloRatingChange> {
    const [playerA, playerB] = match.players;
    const actualScoreA: EloScore =
      winnerId === playerA.id ? 1 : winnerId === playerB.id ? 0 : 0.5;
    const changes = calculateEloChange(
      { ...playerA.stats, elo: playerA.elo },
      { ...playerB.stats, elo: playerB.elo },
      actualScoreA,
      DEFAULT_ELO_K_FACTOR,
    );

    // El elo nunca baja de 0; el cambio se conserva tal como lo dio la fórmula.
    return {
      [playerA.id]: {
        before: playerA.elo,
        change: changes.playerA,
        after: Math.max(0, playerA.elo + changes.playerA),
      },
      [playerB.id]: {
        before: playerB.elo,
        change: changes.playerB,
        after: Math.max(0, playerB.elo + changes.playerB),
      },
    };
  }

  // -------------------------------------------------------------------------
  // Utilidades
  // -------------------------------------------------------------------------

  // El reloj del cliente puede ir unos milisegundos adelantado: se aceptan
  // eventos de juego desde la cuenta regresiva.
  private acceptsGameEvents(match: Match): boolean {
    return match.phase === 'playing' || match.phase === 'countdown';
  }

  private matchOf(userId: string): Match | null {
    const id = this.matchByUser.get(userId);
    return id ? (this.matches.get(id) ?? null) : null;
  }

  private activeMatchOf(userId: string): Match | null {
    const match = this.matchOf(userId);
    return match && match.phase !== 'finished' ? match : null;
  }

  private forgetFinishedMatch(userId: string): void {
    const match = this.matchOf(userId);
    if (match && match.phase === 'finished') this.matchByUser.delete(userId);
  }

  private sides(match: Match, userId: string): { me: MatchPlayer; opponent: MatchPlayer } {
    const [a, b] = match.players;
    return a.id === userId ? { me: a, opponent: b } : { me: b, opponent: a };
  }

  private snapshot(match: Match, userId: string): MatchSnapshot {
    const { me, opponent } = this.sides(match, userId);
    return {
      matchId: match.id,
      phase: match.phase,
      startsAt: match.startsAt,
      serverTime: Date.now(),
      you: { ...me, stats: { ...me.stats } },
      opponent: { ...opponent, stats: { ...opponent.stats } },
      result: match.result,
    };
  }

  private schedule(match: Match, delay: number, fn: () => void): void {
    const timer = setTimeout(() => {
      match.timers.delete(timer);
      fn();
    }, delay);
    match.timers.add(timer);
  }

  private clearTimers(match: Match): void {
    for (const timer of match.timers) clearTimeout(timer);
    match.timers.clear();
  }

  private async safeAckAsync(ack: unknown, action: () => Promise<AckResponse>): Promise<void> {
    let response: AckResponse;
    try {
      response = await action();
    } catch (error) {
      console.error('[realtime] Error al procesar un evento:', error);
      response = { ok: false, error: 'Error interno del servidor.' };
    }
    if (typeof ack === 'function') ack(response);
  }

  private safeAck(ack: unknown, action: () => AckResponse): void {
    let response: AckResponse;
    try {
      response = action();
    } catch (error) {
      console.error('[realtime] Error al procesar un evento:', error);
      response = { ok: false, error: 'Error interno del servidor.' };
    }
    if (typeof ack === 'function') ack(response);
  }
}
