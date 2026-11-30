import { BackgroundClock, type TickSource } from './background-clock';

class FakeSource implements TickSource {
  onTick: (() => void) | null = null;
  started = 0;
  stopped = 0;
  start(onTick: () => void): void {
    this.onTick = onTick;
    this.started++;
  }
  stop(): void {
    this.onTick = null;
    this.stopped++;
  }
}

describe('BackgroundClock', () => {
  it('entrega el tiempo real transcurrido entre avisos, aunque lleguen tarde', () => {
    let now = 1000;
    const source = new FakeSource();
    const elapsed: number[] = [];
    const clock = new BackgroundClock((ms) => elapsed.push(ms), source, () => now);

    clock.start();
    now += 50;
    source.onTick!();
    now += 3000; // el navegador retrasó el aviso
    source.onTick!();

    expect(elapsed).toEqual([50, 3000]);
  });

  it('se detiene y deja de avisar', () => {
    let now = 0;
    const source = new FakeSource();
    const elapsed: number[] = [];
    const clock = new BackgroundClock((ms) => elapsed.push(ms), source, () => now);

    clock.start();
    const tick = source.onTick!;
    clock.stop();
    now += 100;
    tick();

    expect(clock.isRunning).toBe(false);
    expect(source.stopped).toBe(1);
    expect(elapsed).toEqual([]);
  });

  it('no arranca dos veces', () => {
    const source = new FakeSource();
    const clock = new BackgroundClock(() => undefined, source, () => 0);
    clock.start();
    clock.start();
    expect(source.started).toBe(1);
  });

  it('usa setInterval si el worker no se puede crear', () => {
    vi.useFakeTimers();
    let now = 0;
    const elapsed: number[] = [];
    const failing: TickSource = {
      start: () => {
        throw new Error('sin workers');
      },
      stop: () => undefined,
    };
    const clock = new BackgroundClock((ms) => elapsed.push(ms), failing, () => now);

    clock.start();
    now += 50;
    vi.advanceTimersByTime(50);
    clock.stop();
    vi.useRealTimers();

    expect(elapsed).toEqual([50]);
  });
});
