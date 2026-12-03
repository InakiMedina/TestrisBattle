
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import type { PlayerStats } from '@shared/types/realtime.types';
import { PhaserGame } from '../../../../../app/phaser-game.component';
import type { PieceType } from '../../../../../game/logic/piece-data';
import { AuthService } from '../../../../core/auth/auth.service';
import { ALL_POWERS, LEFT_POWERS, RIGHT_POWERS } from '../../data/player-powers';
import { GameOver } from '../../components/game-over/game-over';
import { GameData } from '../../components/game-data/game-data';
import {
  EMPTY_GAME_DATA_STATS,
  POINTS_REQUIRED_FOR_POWER,
  type GameDataStats,
} from '../../components/game-data/game-data.model';
import { NextPieces } from '../../components/next-pieces/next-pieces';

@Component({
  selector: 'app-practice',
  standalone: true,
  imports: [PhaserGame, GameOver, GameData, NextPieces],
  templateUrl: './practice.html',
  styleUrl: './practice.scss',
})
export class Practice {
  private readonly auth = inject(AuthService);
  private readonly practiceGame = viewChild<PhaserGame>('practiceGame');
  private readonly gameStats = signal<PlayerStats>({ score: 0, level: 0, lines: 0 });
  readonly gameOverVisible = signal(false);
  readonly stats = computed<GameDataStats>(() => {
    const user = this.auth.currentUser();
    const gameStats = this.gameStats();
    return {
      username: user?.username ?? EMPTY_GAME_DATA_STATS.username,
      score: gameStats.score,
      level: gameStats.level,
      elo: user?.elo ?? EMPTY_GAME_DATA_STATS.elo,
      lines: gameStats.lines,
      highScore: user?.stats.highest_score_solo ?? EMPTY_GAME_DATA_STATS.highScore,
      pointsToNextPower: Math.max(0, POINTS_REQUIRED_FOR_POWER - gameStats.score),
    };
  });
  readonly nextPieces = signal<PieceType[]>([]);
  readonly poderesIzquierda = LEFT_POWERS;
  readonly poderesDerecha = RIGHT_POWERS;
  readonly todosLosPoderes = ALL_POWERS;

  reportStats(stats: PlayerStats): void {
    this.gameStats.set(stats);
  }

  reportGameOver(stats: PlayerStats): void {
    this.gameStats.set(stats);
    this.gameOverVisible.set(true);
  }

  returnToMenu(): void {
    this.gameOverVisible.set(false);
    this.practiceGame()?.showMainMenu();
  }
}
