import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject } from 'rxjs';
import type { PowerId } from '@shared/types/user.types';
import type {
  AckResponse,
  BoardSnapshot,
  DiceRoll,
  MatchPlayer,
  MatchSnapshot,
  PlayerStats,
  SyncResponse,
} from '@shared/types/realtime.types';
import type { SpectatorState } from '../../../../../game/constants';
import type { PieceType } from '../../../../../game/logic/piece-data';
import { AuthService } from '../../../../core/auth/auth.service';
import {
  MatchActivityService,
  type MatchActivityStage,
} from '../../../../core/realtime/match-activity.service';
import { NotificationService } from '../../../../core/notifications/notification.service';
import { OFFLINE_MESSAGE, OfflineError, RealtimeService } from '../../../../core/realtime/realtime.service';
import {
  EMPTY_GAME_DATA_STATS,
  POINTS_REQUIRED_FOR_POWER,
  type GameDataStats,
} from '../../components/game-data/game-data.model';
import type { VersusGameOverResult } from '../../components/game-over/game-over';
import { SendThrottle } from './send-throttle';
import { ALL_POWERS } from '../../data/player-powers';

/** Tiempo mínimo que gira el dado al lanzarlo (ms). */
const MIN_ROLL_ANIMATION_MS = 900;
/** Cuánto dura el aviso de que el rival usó un poder (ms). */
const POWER_NOTICE_MS = 5000;

/** Puntos que le faltan a un jugador para lanzar el dado. */
export function pointsToNextPower(score: number, powerBase: number): number {
  return Math.max(0, POINTS_REQUIRED_FOR_POWER - (score - powerBase));
}

export type VersusView = 'idle' | 'queued' | 'match';

/** Cada cuánto se envían como máximo el puntaje y el tablero al servidor. */
const STATS_THROTTLE_MS = 100;
const BOARD_THROTTLE_MS = 100;

/**
 * Estado de la vista 1 vs 1.
 *
 * Se provee en el componente Versus (no en root): se crea al entrar a la vista
 * y se destruye al salir, y con él todas sus suscripciones (takeUntilDestroyed),
 * así no se duplican listeners al navegar entre vistas.
 */
@Injectable()
export class VersusStore {
  private readonly auth = inject(AuthService);
  private readonly realtime = inject(RealtimeService);
  private readonly notifications = inject(NotificationService);
  private readonly activity = inject(MatchActivityService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly viewState = signal<VersusView>('idle');
  private readonly matchState = signal<MatchSnapshot | null>(null);
  private readonly busyState = signal(false);
  private readonly syncingState = signal(false);
  private readonly countdownState = signal<number | null>(null);
  private readonly myStatsState = signal<PlayerStats>({ score: 0, level: 0, lines: 0 });
  private readonly nextPiecesState = signal<PieceType[]>([]);
  private readonly rollingState = signal(false);
  private readonly incomingPowerSubject = new Subject<PowerId>();

  /** Estadísticas con las que se debe crear el tablero (retomar tras recargar). */
  private readonly resumeStatsState = signal<PlayerStats | null>(null);
  /** Tablero con el que se debe crear el juego (retomar tras recargar). */
  private readonly resumeBoardState = signal<BoardSnapshot | null>(null);
  /** Último tablero propio, para reenviarlo al reconectar. */
  private lastBoard: BoardSnapshot | null = null;

  readonly view = this.viewState.asReadonly();
  readonly match = this.matchState.asReadonly();
  readonly busy = this.busyState.asReadonly();
  readonly syncing = this.syncingState.asReadonly();
  readonly countdown = this.countdownState.asReadonly();
  readonly myStats = computed<GameDataStats>(() => {
    const user = this.auth.currentUser();
    const player = this.me();
    const stats = this.myStatsState();
    return {
      username: player?.username ?? user?.username ?? EMPTY_GAME_DATA_STATS.username,
      score: stats.score,
      level: stats.level,
      elo: this.finalElo(player) ?? player?.elo ?? user?.elo ?? EMPTY_GAME_DATA_STATS.elo,
      lines: stats.lines,
      // Si el score supera el récord, el récord sube en vivo.
      highScore: Math.max(
        player?.highScore ?? user?.stats.highest_score_rank ?? EMPTY_GAME_DATA_STATS.highScore,
        stats.score,
      ),
      pointsToNextPower: pointsToNextPower(stats.score, player?.powerBase ?? 0),
    };
  });
  readonly nextPieces = this.nextPiecesState.asReadonly();
  readonly resumeStats = this.resumeStatsState.asReadonly();
  readonly resumeBoard = this.resumeBoardState.asReadonly();

  readonly isConnected = this.realtime.isConnected;
  readonly phase = computed(() => this.matchState()?.phase ?? null);
  readonly opponent = computed<MatchPlayer | null>(() => this.matchState()?.opponent ?? null);
  readonly me = computed<MatchPlayer | null>(() => this.matchState()?.you ?? null);
  readonly opponentStats = computed<GameDataStats>(() => {
    const opponent = this.opponent();
    const stats = opponent?.stats;
    return {
      username: opponent?.username ?? EMPTY_GAME_DATA_STATS.username,
      score: stats?.score ?? EMPTY_GAME_DATA_STATS.score,
      level: stats?.level ?? EMPTY_GAME_DATA_STATS.level,
      elo: this.finalElo(opponent) ?? opponent?.elo ?? EMPTY_GAME_DATA_STATS.elo,
      lines: stats?.lines ?? EMPTY_GAME_DATA_STATS.lines,
      highScore: Math.max(
        opponent?.highScore ?? EMPTY_GAME_DATA_STATS.highScore,
        stats?.score ?? 0,
      ),
      pointsToNextPower: pointsToNextPower(stats?.score ?? 0, opponent?.powerBase ?? 0),
    };
  });
  /** Poderes que lanza el rival y que se deben aplicar al tablero propio. */
  readonly incomingPower$ = this.incomingPowerSubject.asObservable();
  /** El dado está girando (esperando la respuesta del servidor). */
  readonly rolling = this.rollingState.asReadonly();
  /** Se puede lanzar el dado: partida en curso y contador en 0. */
  readonly canRoll = computed(
    () =>
      this.isPlaying() &&
      !this.me()?.finished &&
      !this.opponent()?.finished &&
      !this.rollingState() &&
      this.myStats().pointsToNextPower === 0,
  );
  /** Lo que dibuja el tablero del rival. */
  readonly opponentView = computed<SpectatorState | null>(() => {
    const opponent = this.opponent();
    if (!opponent) return null;
    // El servidor no avisa por separado que el rival llenó su tablero: se deduce
    // del resultado (perdió por tablero lleno).
    const result = this.matchState()?.result;
    const toppedOut =
      !!result && result.reason === 'topped-out' && result.winnerId !== opponent.id;
    return { board: opponent.board, stats: opponent.stats, finished: opponent.finished || toppedOut };
  });
  /** Próximas piezas del rival. */
  readonly opponentNextPieces = computed<PieceType[]>(() => this.opponent()?.board?.next ?? []);
  readonly showBoard = computed(() => {
    const phase = this.phase();
    return phase === 'countdown' || phase === 'playing' || phase === 'finished';
  });
  readonly isPlaying = computed(() => this.phase() === 'playing' && this.countdownState() === null);
  readonly result = computed<VersusGameOverResult | null>(() => {
    const match = this.matchState();
    if (!match?.result) return null;
    const { winnerId, reason } = match.result;
    const youElo = match.result.eloChanges[match.you.id];
    const opponentElo = match.result.eloChanges[match.opponent.id];
    return {
      reason,
      outcome: winnerId === null ? 'cancelled' : winnerId === match.you.id ? 'won' : 'lost',
      youElo,
      opponentElo,
    };
  });

  private countdownTimer: ReturnType<typeof setInterval> | null = null;
  // volatile: si no hay conexión se descartan; al reconectar se reenvía lo último.
  private readonly statsSender = new SendThrottle<PlayerStats>(STATS_THROTTLE_MS, (stats) => {
    if (this.phase() !== 'finished') this.realtime.send('game:update', stats);
  });
  private readonly boardSender = new SendThrottle<BoardSnapshot>(BOARD_THROTTLE_MS, (board) => {
    if (this.phase() !== 'finished') this.realtime.send('game:board', board);
  });

  constructor() {
    this.listen();
    this.destroyRef.onDestroy(() => this.onLeaveView());
  }

  // -------------------------------------------------------------------------
  // Acciones del usuario
  // -------------------------------------------------------------------------

  /** Botón Play: buscar rival. */
  async findOpponent(): Promise<void> {
    if (!this.realtime.isConnected()) {
      this.notifications.error(OFFLINE_MESSAGE);
      return;
    }
    if (this.busyState()) return;
    // Limpiar antes de enviar: match:found puede llegar antes que la respuesta.
    this.resetMatch();
    this.activity.setStage('queue');
    const res = await this.run(() => this.realtime.request('queue:join'));
    if (res?.ok && this.activity.stage() === 'queue' && this.viewState() !== 'match') {
      this.viewState.set('queued');
    }
    if (!res?.ok && this.activity.stage() === 'queue' && this.viewState() !== 'match') {
      this.activity.setStage('free');
    }
  }

  async cancelSearch(): Promise<void> {
    const res = await this.run(() => this.realtime.request('queue:leave'));
    if (res?.ok && this.viewState() === 'queued') {
      this.activity.setStage('free');
      this.viewState.set('idle');
    } else if (res?.ok && this.activity.stage() === 'match-start') {
      void this.activity.requestLeave();
    }
  }

  async markReady(): Promise<void> {
    const res = await this.run(() => this.realtime.request('match:ready'));
    if (res?.ok) this.patchPlayer('you', { ready: true });
  }

  leaveMatch(): void {
    void this.activity.requestLeave();
  }

  /** Cierra el resultado y vuelve a la vista inactiva. */
  closeResult(): void {
    if (this.phase() !== 'finished') return;
    this.resetMatch();
    this.viewState.set('idle');
    if (this.realtime.isConnected()) {
      void this.realtime.request('match:leave').catch(() => undefined);
    }
  }

  /** El tablero local cambió de puntaje: se refleja en la vista y se envía al rival. */
  reportStats(stats: PlayerStats): void {
    this.myStatsState.set(stats);
    this.activity.setLatestStats(stats);
    this.statsSender.push(stats);
  }

  /**
   * Lanza el dado (botón o tecla Q). Lo lanza el servidor y el poder se ejecuta
   * de inmediato contra el rival; el contador vuelve a empezar.
   */
  async rollDice(): Promise<void> {
    if (!this.canRoll()) return;
    this.rollingState.set(true);
    // El servidor revisa los puntos con el último score que recibió: se envía ya.
    this.statsSender.flush();
    try {
      const [res] = await Promise.all([
        this.realtime.request('power:roll'),
        new Promise((resolve) => setTimeout(resolve, MIN_ROLL_ANIMATION_MS)),
      ]);
      if ('error' in res) {
        this.notifications.error(res.error);
      } else {
        this.patchPlayer('you', { lastRoll: res.roll, powerBase: res.powerBase });
      }
    } catch (error) {
      this.notifications.error(error instanceof Error ? error.message : 'No se pudo lanzar el dado.');
    } finally {
      this.rollingState.set(false);
    }
  }

  /** El tablero local cambió: se envía al rival para que lo vea. */
  reportBoard(board: BoardSnapshot): void {
    this.lastBoard = board;
    this.boardSender.push(board);
  }

  reportNextPieces(pieces: PieceType[]): void {
    this.nextPiecesState.set(pieces);
  }

  /** El tablero local se llenó. Se envía aunque no haya conexión (se entrega al reconectar). */
  reportGameOver(stats: PlayerStats): void {
    this.myStatsState.set(stats);
    this.activity.setLatestStats(stats);
    this.patchPlayer('you', { finished: true, stats });
    // El último tablero sale antes del fin, para que el rival vea cómo quedó.
    this.boardSender.flush();
    this.statsSender.cancel();
    this.realtime.send('game:over', stats, { buffered: true });
  }

  // -------------------------------------------------------------------------
  // Eventos del servidor
  // -------------------------------------------------------------------------

  private listen(): void {
    this.realtime
      .on('match:found')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((match) => this.applySnapshot(match));

    this.realtime
      .on('opponent:ready')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ ready }) => this.patchPlayer('opponent', { ready }));

    this.realtime
      .on('opponent:connection')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ connected }) => {
        this.patchPlayer('opponent', { connected });
        const name = this.opponent()?.username ?? 'Tu rival';
        this.notifications.info(
          connected ? `${name} se reconectó.` : `${name} se desconectó. Esperando a que regrese…`,
        );
      });

    this.realtime
      .on('match:start')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ startsAt, serverTime }) => {
        this.patchMatch({ phase: 'countdown', startsAt });
        this.startCountdown(startsAt, serverTime);
      });

    this.realtime
      .on('opponent:update')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((stats) => this.patchPlayer('opponent', { stats }));

    this.realtime
      .on('opponent:power')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ roll, powerBase }) => this.onOpponentPower(roll, powerBase));

    this.realtime
      .on('opponent:board')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((board) => this.patchPlayer('opponent', { board }));

    this.realtime
      .on('match:end')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ result, you, opponent }) => {
        this.stopCountdown();
        const match = this.matchState();
        if (!match) return;
        this.matchState.set({
          ...match,
          phase: 'finished',
          result,
          you: { ...match.you, stats: you },
          opponent: { ...match.opponent, stats: opponent },
        });
        this.activity.setStage('free');
      });

    // El servidor guardó el elo y las estadísticas de la partida: se actualiza el
    // usuario en sesión para que perfil y práctica muestren los valores nuevos.
    this.realtime
      .on('player:updated')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.auth.refreshCurrentUser().subscribe({ error: () => undefined });
      });

    this.realtime
      .on('match:cancelled')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ leftPlayer, requeued }) => {
        this.resetMatch();
        this.viewState.set(requeued ? 'queued' : 'idle');
        this.activity.setStage(requeued ? 'queue' : 'free');
        if (requeued) {
          this.notifications.info(`${leftPlayer} se fue antes de iniciar. Volviste a la cola.`);
        }
      });

    // Al entrar a la vista y en cada reconexión se resincroniza con el servidor.
    this.realtime.onConnect
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => void this.resync());
    if (this.realtime.isConnected()) void this.resync();
  }

  /** Pide el estado actual al servidor y reconstruye la vista. */
  async resync(): Promise<void> {
    this.syncingState.set(true);
    let res: SyncResponse;
    try {
      res = await this.realtime.request('match:sync');
    } catch {
      return; // sin conexión: se reintenta al reconectar
    } finally {
      this.syncingState.set(false);
    }

    if (res.status === 'in-match') {
      this.applySnapshot(res.match);
      // Reenvía el último puntaje local por si se perdió mientras no había conexión.
      if (res.match.phase === 'playing' && !res.match.you.finished) {
        const local = this.myStatsState();
        if (local.score > res.match.you.stats.score) this.realtime.send('game:update', local);
        if (this.lastBoard) this.realtime.send('game:board', this.lastBoard);
      }
      return;
    }

    if (this.viewState() === 'match' && this.phase() !== 'finished') {
      this.notifications.info('La partida ya no está disponible.');
    }
    if (this.phase() !== 'finished') {
      this.resetMatch();
      this.viewState.set(res.status === 'queued' ? 'queued' : 'idle');
    }
    this.activity.setStage(res.status === 'queued' ? 'queue' : 'free');
  }

  private applySnapshot(snapshot: MatchSnapshot): void {
    const previous = this.matchState();
    const sameMatch = previous?.matchId === snapshot.matchId;

    if (!sameMatch) {
      // Partida nueva o recarga de la página: el tablero arranca con el puntaje del servidor.
      this.myStatsState.set(snapshot.you.stats);
      this.resumeStatsState.set(snapshot.phase === 'playing' ? snapshot.you.stats : null);
      this.resumeBoardState.set(snapshot.phase === 'playing' ? snapshot.you.board : null);
      this.lastBoard = null;
    } else if (this.myStatsState().score >= snapshot.you.stats.score) {
      // El puntaje local es más reciente que el del servidor.
      snapshot = { ...snapshot, you: { ...snapshot.you, stats: this.myStatsState() } };
    }

    this.matchState.set(snapshot);
    this.viewState.set('match');
    this.activity.setStage(this.activityStageFor(snapshot.phase));
    this.activity.setLatestStats(this.myStatsState());

    if (snapshot.phase === 'countdown' && snapshot.startsAt !== null) {
      this.startCountdown(snapshot.startsAt, snapshot.serverTime);
    } else if (snapshot.phase !== 'countdown') {
      this.stopCountdown();
    }
  }

  // -------------------------------------------------------------------------
  // Utilidades
  // -------------------------------------------------------------------------

  /** El rival lanzó el dado: se muestra su resultado y se avisa durante 5 segundos. */
  private onOpponentPower(roll: DiceRoll, powerBase: number): void {
    this.patchPlayer('opponent', { lastRoll: roll, powerBase });
    if (!this.me()?.finished) this.incomingPowerSubject.next(roll.powerId);
    const name = this.opponent()?.username ?? 'Tu rival';
    const power = ALL_POWERS.find((item) => item.id === roll.powerId)?.name ?? roll.powerId;
    this.notifications.info(`¡${name} usó ${power}!`, POWER_NOTICE_MS);
  }

  /** Elo nuevo del jugador cuando la partida ya terminó (null mientras se juega). */
  private finalElo(player: MatchPlayer | null): number | null {
    const result = this.matchState()?.result;
    if (!player || !result) return null;
    return result.eloChanges[player.id]?.after ?? null;
  }

  private startCountdown(startsAt: number, serverTime: number): void {
    this.stopCountdown();
    const offset = serverTime - Date.now(); // diferencia entre relojes
    const localStart = startsAt - offset;

    const update = () => {
      const remaining = localStart - Date.now();
      if (remaining <= 0) {
        this.stopCountdown();
        if (this.phase() === 'countdown') {
          this.patchMatch({ phase: 'playing' });
          this.activity.setStage('playing');
        }
        return;
      }
      this.countdownState.set(Math.ceil(remaining / 1000));
    };
    update();
    if (this.countdownState() !== null) this.countdownTimer = setInterval(update, 100);
  }

  private stopCountdown(): void {
    if (this.countdownTimer !== null) clearInterval(this.countdownTimer);
    this.countdownTimer = null;
    this.countdownState.set(null);
  }

  private patchMatch(patch: Partial<MatchSnapshot>): void {
    const match = this.matchState();
    if (match) this.matchState.set({ ...match, ...patch });
  }

  private patchPlayer(side: 'you' | 'opponent', patch: Partial<MatchPlayer>): void {
    const match = this.matchState();
    if (match) this.matchState.set({ ...match, [side]: { ...match[side], ...patch } });
  }

  private resetMatch(): void {
    this.stopCountdown();
    this.matchState.set(null);
    this.resumeStatsState.set(null);
    this.resumeBoardState.set(null);
    this.lastBoard = null;
    this.statsSender.cancel();
    this.boardSender.cancel();
    this.myStatsState.set({ score: 0, level: 0, lines: 0 });
    this.activity.setLatestStats(this.myStatsState());
    this.nextPiecesState.set([]);
    this.activity.setStage('free');
  }

  /** Ejecuta una acción que depende de la conexión y muestra el error si falla. */
  private async run(action: () => Promise<AckResponse>): Promise<AckResponse | null> {
    if (this.busyState()) return null;
    this.busyState.set(true);
    try {
      const res = await action();
      if ('error' in res) this.notifications.error(res.error);
      return res;
    } catch (error) {
      this.notifications.error(
        error instanceof OfflineError || error instanceof Error
          ? error.message
          : 'No se pudo completar la acción.',
      );
      return null;
    } finally {
      this.busyState.set(false);
    }
  }

  /** Al salir de la vista se abandona la cola o la partida en curso. */
  private onLeaveView(): void {
    this.stopCountdown();
    this.statsSender.cancel();
    this.boardSender.cancel();
    if (!this.realtime.isConnected()) return;
    const stage = this.activity.stage();
    if (stage === 'queue') {
      void this.realtime.request('queue:leave').catch(() => undefined);
    } else if (stage === 'match-start' || stage === 'playing') {
      void this.realtime.request('match:leave').catch(() => undefined);
    } else if (this.viewState() === 'match' && this.phase() === 'finished') {
      void this.realtime.request('match:leave').catch(() => undefined);
    }
  }

  private activityStageFor(phase: MatchSnapshot['phase']): MatchActivityStage {
    if (phase === 'waiting' || phase === 'countdown') return 'match-start';
    if (phase === 'playing') return 'playing';
    return 'free';
  }
}
