import { Component, OnDestroy, computed, effect, input, output, signal } from '@angular/core';
import type { DiceRoll } from '@shared/types/realtime.types';
import type { PowerId } from '@shared/types/user.types';
import type { Power } from '../../../../shared/interfaces/power-interface';
import { Dice } from '../dice/dice';
import { EMPTY_GAME_DATA_STATS, type GameDataStats } from './game-data.model';

export type GameDataMode = 'practice' | 'player' | 'opponent';

const PRACTICE_ROLL_ANIMATION_MS = 900;

/**
 * Panel lateral con las estadísticas de un jugador y su dado de poderes.
 * Los puntos que faltan para lanzar el dado y si se puede lanzar los calcula
 * quien lo usa (en 1 vs 1, el store de versus con los datos del servidor).
 */
@Component({
  selector: 'app-game-data',
  standalone: true,
  imports: [Dice],
  templateUrl: './game-data.html',
  styleUrl: './game-data.scss',
})
export class GameData implements OnDestroy {
  readonly mode = input<GameDataMode>('player');
  readonly stats = input<GameDataStats>(EMPTY_GAME_DATA_STATS);
  readonly powers = input<Power[]>([]);
  readonly canRoll = input(false);
  readonly rolling = input(false);
  readonly roll = input<DiceRoll | null>(null);
  readonly rollRequested = output<void>();
  readonly powerRolled = output<PowerId>();

  private readonly practiceRollState = signal<DiceRoll | null>(null);
  private readonly practiceRollingState = signal(false);
  private practiceRollStarted = false;
  private practiceRollTimer: ReturnType<typeof setTimeout> | null = null;

  readonly displayedRoll = computed(() =>
    this.mode() === 'practice' ? this.practiceRollState() : this.roll(),
  );
  readonly isRolling = computed(() =>
    this.mode() === 'practice' ? this.practiceRollingState() : this.rolling(),
  );

  constructor() {
    effect(() => {
      if (this.mode() !== 'practice' || this.stats().pointsToNextPower > 0) {
        this.practiceRollStarted = false;
        return;
      }

      const powers = this.powers();
      if (this.practiceRollStarted || powers.length === 0) return;

      this.practiceRollStarted = true;
      this.practiceRollingState.set(true);
      this.practiceRollTimer = setTimeout(() => {
        const power = powers[Math.floor(Math.random() * powers.length)];
        if (power) {
          this.practiceRollState.set({
            face: Math.floor(Math.random() * 6) + 1,
            powerId: power.id,
          });
          this.powerRolled.emit(power.id);
        }
        this.practiceRollingState.set(false);
        this.practiceRollTimer = null;
      }, PRACTICE_ROLL_ANIMATION_MS);
    });
  }

  ngOnDestroy(): void {
    if (this.practiceRollTimer !== null) clearTimeout(this.practiceRollTimer);
  }
}
