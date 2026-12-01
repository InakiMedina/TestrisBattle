import type { TickSource } from './background-clock';
import { HiddenBoot, type SteppableGame } from './hidden-boot';

class FakeSource implements TickSource {
  onTick: (() => void) | null = null;
  start(onTick: () => void): void {
    this.onTick = onTick;
  }
  stop(): void {
    this.onTick = null;
  }
}

describe('HiddenBoot', () => {
  let now: number;
  let hidden: boolean;
  let source: FakeSource;
  let steps: number[];
  let game: SteppableGame & { isRunning: boolean };
  let boot: HiddenBoot;

  beforeEach(() => {
    now = 0;
    hidden = true;
    source = new FakeSource();
    steps = [];
    game = { isRunning: true, headlessStep: (_time, delta) => steps.push(delta) };
    boot = new HiddenBoot(game, () => hidden, source, () => now);
  });

  const tick = (ms: number) => {
    now += ms;
    source.onTick?.();
  };

  it('con la pestaña oculta avanza Phaser aunque no haya cuadros de animación', () => {
    boot.update();
    tick(50);
    tick(50);
    expect(steps).toEqual([50, 50]);
  });

  it('con la pestaña visible no hace nada (Phaser avanza solo)', () => {
    hidden = false;
    boot.update();
    tick(50);
    expect(boot.isStepping).toBe(false);
    expect(steps).toEqual([]);
  });

  it('espera a que Phaser termine su arranque interno', () => {
    game.isRunning = false;
    boot.update();
    tick(50);
    expect(steps).toEqual([]);

    game.isRunning = true;
    tick(50);
    expect(steps).toEqual([50]);
  });

  it('se detiene en cuanto existe la escena del juego, aunque siga oculta', () => {
    boot.update();
    tick(50);
    boot.markBooted();
    boot.update();
    tick(50);
    expect(steps).toEqual([50]);
    expect(boot.isStepping).toBe(false);
  });

  it('se detiene al volver a la pestaña y sigue si se oculta otra vez antes de arrancar', () => {
    boot.update();
    hidden = false;
    boot.update();
    expect(boot.isStepping).toBe(false);

    hidden = true;
    boot.update();
    tick(30);
    expect(steps).toEqual([30]);
  });
});
