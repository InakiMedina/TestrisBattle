/**
 * Limita cuántas veces por segundo se envía un valor que cambia seguido
 * (puntaje, tablero). Envía de inmediato si ya pasó el intervalo y, si no,
 * guarda el último valor y lo envía al cumplirse.
 *
 * Decide con la hora actual y no solo con setTimeout: con la pestaña en segundo
 * plano el navegador retrasa los temporizadores, pero cada valor nuevo que llega
 * revisa si ya toca enviar.
 */
export class SendThrottle<T> {
  private last = Number.NEGATIVE_INFINITY;
  private pending: T | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly intervalMs: number,
    private readonly send: (value: T) => void,
    private readonly now: () => number = () => Date.now(),
  ) {}

  push(value: T): void {
    this.pending = value;
    const wait = this.last + this.intervalMs - this.now();
    if (wait <= 0) {
      this.flush();
      return;
    }
    if (this.timer === null) {
      this.timer = setTimeout(() => {
        this.timer = null;
        this.flush();
      }, wait);
    }
  }

  /** Envía ya el valor pendiente, si hay. */
  flush(): void {
    this.clearTimer();
    const value = this.pending;
    this.pending = null;
    if (value === null) return;
    this.last = this.now();
    this.send(value);
  }

  /** Descarta el valor pendiente. */
  cancel(): void {
    this.clearTimer();
    this.pending = null;
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
}
