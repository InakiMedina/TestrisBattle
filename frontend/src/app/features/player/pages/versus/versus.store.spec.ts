import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Subject } from 'rxjs';
import type {
  BoardSnapshot,
  MatchPlayer,
  MatchSnapshot,
  PlayerStats,
} from '@shared/types/realtime.types';
import { AuthService } from '../../../../core/auth/auth.service';
import { MatchActivityService } from '../../../../core/realtime/match-activity.service';
import { NotificationService } from '../../../../core/notifications/notification.service';
import { RealtimeService } from '../../../../core/realtime/realtime.service';
import { createAuthServiceMock } from '../../../../../testing/auth-service.mock';
import { VersusStore } from './versus.store';

const board = (next: BoardSnapshot['next'] = ['I', 'O', 'T']): BoardSnapshot => ({
  cells: 'L'.padEnd(200, '.'),
  active: { type: 'T', cells: [[4, 0], [5, 0], [6, 0], [5, 1]] },
  next,
});

const player = (id: string, patch: Partial<MatchPlayer> = {}): MatchPlayer => ({
  id,
  username: id,
  elo: 1000,
  highScore: 2000,
  connected: true,
  ready: true,
  finished: false,
  stats: { score: 0, level: 0, lines: 0 },
  board: null,
  powerBase: 0,
  lastRoll: null,
  ...patch,
});

const snapshot = (patch: Partial<MatchSnapshot> = {}): MatchSnapshot => ({
  matchId: 'm1',
  phase: 'playing',
  startsAt: Date.now() - 1000,
  serverTime: Date.now(),
  you: player('yo'),
  opponent: player('rival'),
  result: null,
  ...patch,
});

describe('VersusStore', () => {
  let store: VersusStore;
  let events: Map<string, Subject<unknown>>;
  let sent: Array<[string, unknown]>;
  let auth: ReturnType<typeof createAuthServiceMock>;
  let request: ReturnType<typeof vi.fn>;
  let notifications: { info: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  const emit = (event: string, payload: unknown) => events.get(event)!.next(payload);

  beforeEach(() => {
    vi.useFakeTimers();
    events = new Map();
    sent = [];
    auth = createAuthServiceMock();
    request = vi.fn(async () => ({ ok: true }));
    notifications = { info: vi.fn(), error: vi.fn() };
    const realtime = {
      isConnected: signal(false),
      onConnect: new Subject<void>(),
      on: (event: string) => {
        if (!events.has(event)) events.set(event, new Subject());
        return events.get(event)!.asObservable();
      },
      send: (event: string, payload: unknown) => {
        sent.push([event, payload]);
        return true;
      },
      request,
    };
    const activity = {
      stage: signal('free'),
      setStage: vi.fn(),
      setLatestStats: vi.fn(),
      requestLeave: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        VersusStore,
        { provide: AuthService, useValue: auth },
        { provide: RealtimeService, useValue: realtime },
        { provide: MatchActivityService, useValue: activity },
        { provide: NotificationService, useValue: notifications },
      ],
    });
    store = TestBed.inject(VersusStore);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('muestra el tablero y las próximas piezas que envía el rival', () => {
    emit('match:found', snapshot());
    expect(store.opponentView()?.board).toBeNull();

    emit('opponent:board', board(['S', 'Z', 'J']));

    expect(store.opponentView()?.board?.cells.startsWith('L')).toBe(true);
    expect(store.opponentNextPieces()).toEqual(['S', 'Z', 'J']);
  });

  it('envía el tablero propio al servidor, máximo una vez cada 100 ms', () => {
    emit('match:found', snapshot());

    store.reportBoard(board(['I']));
    store.reportBoard(board(['O']));
    expect(sent.filter(([event]) => event === 'game:board')).toHaveLength(1);

    vi.advanceTimersByTime(100);
    const boards = sent.filter(([event]) => event === 'game:board');
    expect(boards).toHaveLength(2);
    expect((boards[1]![1] as BoardSnapshot).next).toEqual(['O']);
  });

  it('al perder envía el último tablero antes del fin de la partida', () => {
    emit('match:found', snapshot());
    store.reportBoard(board(['I']));
    store.reportBoard(board(['O'])); // queda pendiente por el límite

    store.reportGameOver({ score: 10, level: 0, lines: 0 });

    const order = sent.map(([event]) => event);
    expect(order.lastIndexOf('game:board')).toBeLessThan(order.indexOf('game:over'));
  });

  it('restaura el tablero propio guardado en el servidor al recargar', () => {
    emit('match:found', snapshot({ you: player('yo', { board: board() }) }));
    expect(store.resumeBoard()?.cells.startsWith('L')).toBe(true);
  });

  it('el puntaje más alto sube en vivo si el score supera el récord', () => {
    emit('match:found', snapshot());
    store.reportStats({ score: 1500, level: 0, lines: 2 });
    expect(store.myStats().highScore).toBe(2000);

    store.reportStats({ score: 2600, level: 1, lines: 12 });
    expect(store.myStats().highScore).toBe(2600);
    expect(store.myStats().lines).toBe(12);
  });

  it('el puntaje más alto y las líneas del rival también se actualizan', () => {
    emit('match:found', snapshot());
    const stats: PlayerStats = { score: 3100, level: 1, lines: 11 };
    emit('opponent:update', stats);

    expect(store.opponentStats().highScore).toBe(3100);
    expect(store.opponentStats().lines).toBe(11);
  });

  it('muestra el elo actual durante la partida y el nuevo al terminar', () => {
    emit('match:found', snapshot());
    expect(store.myStats().elo).toBe(1000);
    expect(store.opponentStats().elo).toBe(1000);

    emit('match:end', {
      result: {
        winnerId: 'yo',
        reason: 'topped-out',
        eloChanges: {
          yo: { before: 1000, change: 16, after: 1016 },
          rival: { before: 1000, change: -16, after: 984 },
        },
      },
      you: { score: 900, level: 0, lines: 4 },
      opponent: { score: 300, level: 0, lines: 1 },
    });

    expect(store.myStats().elo).toBe(1016);
    expect(store.opponentStats().elo).toBe(984);
  });

  it('el tablero del rival se marca como terminado si perdió por tablero lleno', () => {
    emit('match:found', snapshot());
    expect(store.opponentView()?.finished).toBe(false);

    emit('match:end', {
      result: {
        winnerId: 'yo',
        reason: 'topped-out',
        eloChanges: {
          yo: { before: 1000, change: 16, after: 1016 },
          rival: { before: 1000, change: -16, after: 984 },
        },
      },
      you: { score: 900, level: 0, lines: 4 },
      opponent: { score: 300, level: 0, lines: 1 },
    });

    expect(store.opponentView()?.finished).toBe(true);
  });

  it('vuelve a pedir el usuario cuando el servidor guardó el elo de la partida', () => {
    const refresh = vi.spyOn(auth, 'refreshCurrentUser');
    emit('match:found', snapshot());

    emit('player:updated', undefined);

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('el contador del dado baja desde 1500 con los puntos ganados', () => {
    emit('match:found', snapshot());
    store.reportStats({ score: 400, level: 0, lines: 0 });
    expect(store.myStats().pointsToNextPower).toBe(1100);
    expect(store.canRoll()).toBe(false);

    store.reportStats({ score: 1700, level: 1, lines: 10 });
    expect(store.myStats().pointsToNextPower).toBe(0);
    expect(store.canRoll()).toBe(true);
  });

  it('lanza el dado en el servidor, muestra el resultado y reinicia el contador', async () => {
    emit('match:found', snapshot());
    store.reportStats({ score: 1700, level: 1, lines: 10 });
    request.mockResolvedValueOnce({ ok: true, roll: { face: 2, powerId: 'shuffle' }, powerBase: 1700 });

    const rolling = store.rollDice();
    expect(store.rolling()).toBe(true);
    await vi.advanceTimersByTimeAsync(900);
    await rolling;

    expect(request).toHaveBeenCalledWith('power:roll');
    expect(store.rolling()).toBe(false);
    expect(store.me()?.lastRoll).toEqual({ face: 2, powerId: 'shuffle' });
    expect(store.myStats().pointsToNextPower).toBe(1500);
    expect(store.canRoll()).toBe(false);
  });

  it('no lanza el dado si todavía no tiene los puntos', async () => {
    emit('match:found', snapshot());
    store.reportStats({ score: 900, level: 0, lines: 0 });
    await store.rollDice();
    expect(request).not.toHaveBeenCalledWith('power:roll');
  });

  it('muestra el poder del rival y avisa 5 segundos', () => {
    emit('match:found', snapshot());
    emit('opponent:update', { score: 1600, level: 0, lines: 0 });

    emit('opponent:power', { roll: { face: 6, powerId: 'chaos' }, powerBase: 1600 });

    expect(store.opponent()?.lastRoll).toEqual({ face: 6, powerId: 'chaos' });
    expect(store.opponentStats().pointsToNextPower).toBe(1500);
    expect(notifications.info).toHaveBeenCalledWith('¡rival usó Chaos!', 5000);
  });

  it('aplica a mi tablero el poder que lanza el rival, salvo si ya terminé', () => {
    const received: string[] = [];
    store.incomingPower$.subscribe((power) => received.push(power));
    emit('match:found', snapshot());

    emit('opponent:power', { roll: { face: 3, powerId: 'block' }, powerBase: 1500 });
    store.reportGameOver({ score: 10, level: 0, lines: 0 });
    emit('opponent:power', { roll: { face: 1, powerId: 'push' }, powerBase: 3000 });

    expect(received).toEqual(['block']);
  });
});
