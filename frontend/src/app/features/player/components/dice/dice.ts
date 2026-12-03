import { Component, OnDestroy, computed, effect, input, output, signal } from '@angular/core';
import type { DiceRoll } from '@shared/types/realtime.types';
import type { Power } from '../../../../shared/interfaces/power-interface';

const PIPS_BY_FACE: Record<number, readonly number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/** Cada cuánto cambia la cara mientras el dado gira (ms). */
const SPIN_MS = 70;

/**
 * Dado de poderes. El resultado lo decide el servidor: este componente solo
 * pide el lanzamiento (`rollRequested`), gira mientras `rolling` es true y
 * muestra el último resultado (`roll`) y su poder.
 * En modo rival no se puede lanzar: solo muestra su último resultado.
 */
@Component({
  selector: 'app-dice',
  standalone: true,
  templateUrl: './dice.html',
  styleUrl: './dice.scss',
})
export class Dice implements OnDestroy {
  readonly powers = input<Power[]>([]);
  readonly opponent = input(false);
  readonly showRollButton = input(true);
  readonly gameOver = input(false);
  readonly canRoll = input(false);
  readonly rolling = input(false);
  readonly roll = input<DiceRoll | null>(null);
  readonly rollRequested = output<void>();

  /** Cara que se ve mientras gira. */
  protected readonly spinningFace = signal(1);
  protected readonly face = computed(() => (this.rolling() ? this.spinningFace() : (this.roll()?.face ?? 0)));
  protected readonly power = computed<Power | null>(() => {
    const roll = this.roll();
    if (!roll || this.rolling() || this.gameOver()) return null;
    return this.powers().find((power) => power.id === roll.powerId) ?? null;
  });
  protected readonly pipPositions = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    effect(() => {
      if (this.rolling()) this.startSpinning();
      else this.stopSpinning();
    });
  }

  requestRoll(): void {
    if (this.opponent() || this.rolling() || !this.canRoll()) return;
    this.rollRequested.emit();
  }

  protected hasPip(position: number): boolean {
    return (PIPS_BY_FACE[this.face() || 1] ?? []).includes(position);
  }

  private startSpinning(): void {
    if (this.timer !== null) return;
    this.timer = setInterval(() => this.spinningFace.update((face) => (face % 6) + 1), SPIN_MS);
  }

  private stopSpinning(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  ngOnDestroy(): void {
    this.stopSpinning();
  }
}
