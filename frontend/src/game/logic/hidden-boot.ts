import { BackgroundClock, type TickSource } from './background-clock';

/** Lo que necesita el arranque en segundo plano de una instancia de Phaser. */
export interface SteppableGame {
  /** true cuando Phaser terminó su arranque interno y ya puede avanzar escenas. */
  readonly isRunning: boolean;
  /** Avanza un cuadro sin dibujar (escenas, cargador, cambios de escena). */
  headlessStep(time: number, delta: number): void;
}

/**
 * Arranca el juego aunque la pestaña esté en segundo plano.
 *
 * Phaser carga las piezas y crea sus escenas cuadro por cuadro, y el navegador
 * no da cuadros de animación a una pestaña oculta. Si el tablero se crea con la
 * pestaña oculta (por ejemplo, al empezar la cuenta regresiva mientras el
 * jugador está en otra pestaña), la escena del juego nunca se crearía y las
 * piezas no caerían. Mientras la pestaña esté oculta y la escena no exista, este
 * arranque avanza Phaser con un reloj que el navegador no frena. En cuanto la
 * escena del juego existe, su propio reloj de segundo plano toma el control.
 */
export class HiddenBoot {
  private booted = false;
  private readonly clock: BackgroundClock;

  constructor(
    private readonly game: SteppableGame,
    private readonly isHidden: () => boolean = () => document.hidden,
    source?: TickSource,
    private readonly now: () => number = () => performance.now(),
  ) {
    this.clock = new BackgroundClock((elapsed) => this.step(elapsed), source, now);
  }

  get isStepping(): boolean {
    return this.clock.isRunning;
  }

  /** Revisa la visibilidad: avanza el arranque solo con la pestaña oculta. */
  update(): void {
    if (!this.booted && this.isHidden()) this.clock.start();
    else this.clock.stop();
  }

  /** La escena del juego ya existe: desde aquí la maneja su propio reloj. */
  markBooted(): void {
    this.booted = true;
    this.clock.stop();
  }

  stop(): void {
    this.clock.stop();
  }

  private step(elapsed: number): void {
    // Antes de que Phaser termine su arranque interno no hay escenas que avanzar.
    if (this.booted || !this.game.isRunning) return;
    this.game.headlessStep(this.now(), elapsed);
  }
}
