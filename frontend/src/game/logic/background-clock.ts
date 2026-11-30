// Reloj que sigue avanzando cuando la pestaña está en segundo plano.
//
// Con la pestaña oculta, Phaser pausa su ciclo y el navegador deja de dar
// cuadros de animación; además frena los temporizadores de la página. Los
// temporizadores de un Web Worker no se frenan igual, así que el reloj usa uno.
// Si el navegador no permite workers, usa setInterval como respaldo.

/** Cada cuánto avisa el reloj (ms). */
export const BACKGROUND_TICK_MS = 50;

const WORKER_SOURCE = `
let timer = null;
onmessage = (event) => {
  if (event.data && event.data.type === 'start') {
    clearInterval(timer);
    timer = setInterval(() => postMessage('tick'), event.data.interval);
  } else if (event.data && event.data.type === 'stop') {
    clearInterval(timer);
    timer = null;
  }
};
`;

export interface TickSource {
  start(onTick: () => void, intervalMs: number): void;
  stop(): void;
}

class WorkerTickSource implements TickSource {
  private worker: Worker | null = null;
  private url: string | null = null;

  start(onTick: () => void, intervalMs: number): void {
    this.stop();
    this.url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
    this.worker = new Worker(this.url);
    this.worker.onmessage = () => onTick();
    this.worker.postMessage({ type: 'start', interval: intervalMs });
  }

  stop(): void {
    this.worker?.terminate();
    this.worker = null;
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
  }
}

class IntervalTickSource implements TickSource {
  private timer: ReturnType<typeof setInterval> | null = null;

  start(onTick: () => void, intervalMs: number): void {
    this.stop();
    this.timer = setInterval(onTick, intervalMs);
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }
}

function defaultTickSource(): TickSource {
  const canUseWorker =
    typeof Worker !== 'undefined' &&
    typeof Blob !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function';
  if (canUseWorker) {
    try {
      return new WorkerTickSource();
    } catch {
      // Sin permiso para crear workers: se usa el respaldo.
    }
  }
  return new IntervalTickSource();
}

/**
 * Llama a `onElapsed(ms)` con el tiempo real transcurrido desde la llamada anterior.
 * Si el navegador retrasa los avisos, el siguiente trae todo el tiempo acumulado.
 */
export class BackgroundClock {
  private last = 0;
  private running = false;
  private active: TickSource | null = null;

  constructor(
    private readonly onElapsed: (elapsedMs: number) => void,
    private readonly source: TickSource = defaultTickSource(),
    private readonly now: () => number = () => performance.now(),
  ) {}

  get isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = this.now();
    try {
      this.source.start(() => this.tick(), BACKGROUND_TICK_MS);
      this.active = this.source;
    } catch {
      // Si el worker falla al crearse, se usa setInterval.
      const fallback = new IntervalTickSource();
      fallback.start(() => this.tick(), BACKGROUND_TICK_MS);
      this.active = fallback;
    }
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    this.active?.stop();
    this.active = null;
  }

  private tick(): void {
    if (!this.running) return;
    const now = this.now();
    const elapsed = now - this.last;
    this.last = now;
    if (elapsed > 0) this.onElapsed(elapsed);
  }
}
