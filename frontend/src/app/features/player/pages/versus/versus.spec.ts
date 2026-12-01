import { Component, input, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import type { MatchPlayer, MatchSnapshot } from '@shared/types/realtime.types';
import { AuthService } from '../../../../core/auth/auth.service';
import { MatchActivityService } from '../../../../core/realtime/match-activity.service';
import { NotificationService } from '../../../../core/notifications/notification.service';
import { RealtimeService } from '../../../../core/realtime/realtime.service';
import { createAuthServiceMock } from '../../../../../testing/auth-service.mock';

// Phaser revisa el lienzo al cargarse y jsdom no lo implementa: se simula un
// contexto 2D que acepta cualquier llamada antes de importar la vista.
function stubCanvasContext(): void {
  const context = new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, prop) =>
      prop in target
        ? target[prop]
        : prop === 'getImageData'
          ? () => ({ data: new Uint8ClampedArray(4) })
          : () => undefined,
    set: (target, prop, value) => {
      target[prop] = value;
      return true;
    },
  });
  HTMLCanvasElement.prototype.getContext = (() => context) as unknown as HTMLCanvasElement['getContext'];
}

// jsdom no puede dibujar el lienzo de Phaser: se usa un sustituto con las mismas entradas.
@Component({ selector: 'phaser-game', standalone: true, template: '<canvas></canvas>' })
class PhaserGameStub {
  readonly mode = input('practice');
  readonly running = input(true);
  readonly initialStats = input<unknown>(null);
  readonly initialBoard = input<unknown>(null);
  readonly spectator = input<unknown>(null);
  readonly statsChange = output<unknown>();
  readonly nextChange = output<unknown>();
  readonly gameOver = output<unknown>();
  readonly boardChange = output<unknown>();
  readonly powerRequest = output<void>();
  applyPower(): void {}
}

const player = (id: string, patch: Partial<MatchPlayer> = {}): MatchPlayer => ({
  id,
  username: id,
  elo: 1000,
  highScore: 0,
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
  you: player('Yo'),
  opponent: player('Rival_1'),
  result: null,
  ...patch,
});

describe('Versus (diseño de los tableros)', () => {
  let fixture: ComponentFixture<unknown>;
  let events: Map<string, Subject<unknown>>;
  const root = () => fixture.nativeElement as HTMLElement;
  const columns = () => root().querySelectorAll<HTMLElement>('.board-column');

  beforeEach(async () => {
    stubCanvasContext();
    const { Versus } = await import('./versus');
    const { PhaserGame } = await import('../../../../phaser-game.component');
    events = new Map();
    const realtime = {
      isConnected: signal(true),
      onConnect: new Subject<void>(),
      on: (event: string) => {
        if (!events.has(event)) events.set(event, new Subject());
        return events.get(event)!.asObservable();
      },
      send: () => true,
      request: async () => ({ status: 'idle' }),
    };

    await TestBed.configureTestingModule({
      imports: [Versus],
      providers: [
        { provide: AuthService, useValue: createAuthServiceMock() },
        { provide: RealtimeService, useValue: realtime },
        {
          provide: MatchActivityService,
          useValue: { stage: signal('free'), setStage: () => undefined, setLatestStats: () => undefined, requestLeave: () => undefined },
        },
        { provide: NotificationService, useValue: { info: () => undefined, error: () => undefined } },
      ],
    })
      .overrideComponent(Versus, { remove: { imports: [PhaserGame] }, add: { imports: [PhaserGameStub] } })
      .compileComponents();

    fixture = TestBed.createComponent(Versus);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  const showMatch = (patch: Partial<MatchSnapshot> = {}) => {
    events.get('match:found')!.next(snapshot(patch));
    fixture.detectChanges();
  };

  it('durante la partida, sobre el tablero del rival no hay nombre ni estado', () => {
    showMatch();
    const rivalBoard = columns()[1]!.querySelector('.game-board')!;

    expect(rivalBoard.querySelector('phaser-game')).not.toBeNull();
    expect(rivalBoard.querySelector('.rival-name')).toBeNull();
    expect(rivalBoard.querySelector('.chip')).toBeNull();
    expect(rivalBoard.textContent).not.toContain('Rival_1');
  });

  it('el botón Abandonar está debajo del tablero, fuera del borde', () => {
    showMatch();
    const ownColumn = columns()[0]!;
    const button = ownColumn.querySelector('.leave-button');

    expect(button).not.toBeNull();
    expect(button!.closest('.game-board')).toBeNull();
    expect(button!.closest('.board-actions')).not.toBeNull();
  });

  it('antes de empezar, la vista del rival sigue igual (nombre y si está listo)', () => {
    showMatch({ phase: 'waiting', startsAt: null, opponent: player('Rival_1', { ready: false }) });
    const rivalBoard = columns()[1]!.querySelector('.game-board')!;

    expect(rivalBoard.querySelector('.rival-name')?.textContent).toContain('Rival_1');
    expect(rivalBoard.textContent).toContain('No listo');
  });
});
