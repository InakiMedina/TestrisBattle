import { Component, computed, effect, input, signal } from '@angular/core';
import type { Power } from '../../../../shared/interfaces/power-interface';
import { Dice } from '../dice/dice';
import {
  EMPTY_GAME_DATA_STATS,
  POINTS_REQUIRED_FOR_POWER,
  type GameDataStats,
} from './game-data.model';

export type GameDataMode = 'practice' | 'player' | 'opponent';

@Component({
  selector: 'app-game-data',
  standalone: true,
  imports: [Dice],
  templateUrl: './game-data.html',
  styleUrl: './game-data.scss',
})
export class GameData {
  readonly mode = input<GameDataMode>('player');
  readonly stats = input<GameDataStats>(EMPTY_GAME_DATA_STATS);
  readonly powers = input<Power[]>([]);

  protected readonly currentPowerPoints = signal(0);
  private previousScore: number | null = null;
  protected readonly displayStats = computed<GameDataStats>(() => ({
    ...this.stats(),
    pointsToNextPower: this.puntosSiguientePoder(),
  }));

  constructor() {
    effect(() => {
      const score = this.stats().score;
      const previousScore = this.previousScore;
      this.previousScore = score;

      if (previousScore === null || score < previousScore) {
        this.currentPowerPoints.set(score);
      } else if (score > previousScore) {
        this.currentPowerPoints.update((points) => points + score - previousScore);
      }
    });
  }

  protected puntosSiguientePoder(): number {
    return Math.max(0, POINTS_REQUIRED_FOR_POWER - this.currentPowerPoints());
  }

  protected spendPowerPoints(): void {
    if (this.currentPowerPoints() < POINTS_REQUIRED_FOR_POWER) return;
    this.currentPowerPoints.set(0);
  }

  protected readonly canRoll = computed(
    () => this.currentPowerPoints() >= POINTS_REQUIRED_FOR_POWER,
  );
}
