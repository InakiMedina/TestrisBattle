import { Component, input, output } from '@angular/core';
import type { DiceRoll } from '@shared/types/realtime.types';
import type { Power } from '../../../../shared/interfaces/power-interface';
import { Dice } from '../dice/dice';
import { EMPTY_GAME_DATA_STATS, type GameDataStats } from './game-data.model';

export type GameDataMode = 'practice' | 'player' | 'opponent';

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
export class GameData {
  readonly mode = input<GameDataMode>('player');
  readonly stats = input<GameDataStats>(EMPTY_GAME_DATA_STATS);
  readonly powers = input<Power[]>([]);
  readonly canRoll = input(false);
  readonly rolling = input(false);
  readonly roll = input<DiceRoll | null>(null);
  readonly rollRequested = output<void>();
}
