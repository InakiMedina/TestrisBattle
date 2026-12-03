
import { Component, computed, DestroyRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { PlayerStats } from '@shared/types/realtime.types';
import type { PowerId } from '@shared/types/user.types';
import type { PowerResolution } from '../../../../../game/constants';
import { PhaserGame } from '../../../../../app/phaser-game.component';
import type { PieceType } from '../../../../../game/logic/piece-data';
import { AuthService } from '../../../../core/auth/auth.service';
import { UserProfileService } from '../../../../services/user-profile.service';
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
export class Practice implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly practiceGame = viewChild<PhaserGame>('practiceGame');
  private readonly userProfile = inject(UserProfileService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly gameStats = signal<PlayerStats>({ score: 0, level: 0, lines: 0 });
  private readonly practicePowerBase = signal(0);
  private nextPowerActionId = 0;
  private activePowerActionId: number | null = null;
  readonly gameOverVisible = signal(false);
  readonly activePowerId = signal<PowerId | null>(null);
  private readonly practiceHighScore = signal<number | null>(null);
  readonly stats = computed<GameDataStats>(() => {
    const user = this.auth.currentUser();
    const gameStats = this.gameStats();
    return {
      username: user?.username ?? EMPTY_GAME_DATA_STATS.username,
      score: gameStats.score,
      level: gameStats.level,
      elo: user?.elo ?? EMPTY_GAME_DATA_STATS.elo,
      lines: gameStats.lines,
      highScore: this.practiceHighScore()
        ?? user?.stats.highest_score_solo
        ?? EMPTY_GAME_DATA_STATS.highScore,
      pointsToNextPower: Math.max(
        0,
        POINTS_REQUIRED_FOR_POWER - (gameStats.score - this.practicePowerBase()),
      ),
    };
  });
  readonly nextPieces = signal<PieceType[]>([]);
  readonly poderesIzquierda = LEFT_POWERS;
  readonly poderesDerecha = RIGHT_POWERS;
  readonly todosLosPoderes = ALL_POWERS;

  ngOnInit(): void {
    if (!this.auth.currentUser()) return;

    this.userProfile
      .getPracticeHighScore()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (highScore) => this.keepHighestPracticeScore(highScore),
        error: (error: unknown) => console.error('No se pudo cargar el récord de práctica:', error),
      });
  }

  reportStats(stats: PlayerStats): void {
    if (stats.score < this.practicePowerBase()) {
      this.practicePowerBase.set(0);
      this.activePowerId.set(null);
      this.activePowerActionId = null;
    }
    this.gameStats.set(stats);
  }

  reportGameOver(stats: PlayerStats): void {
    this.gameStats.set(stats);
    this.practicePowerBase.set(stats.score);
    this.activePowerId.set(null);
    this.activePowerActionId = null;
    this.gameOverVisible.set(true);
  }

  onPracticePowerRolled(powerId: PowerId): void {
    const actionId = ++this.nextPowerActionId;
    this.activePowerId.set(powerId);
    this.activePowerActionId = actionId;
    this.practicePowerBase.set(this.gameStats().score);
    this.practiceGame()?.applyPower(powerId, actionId);
  }

  reportPowerResolved({ power, actionId }: PowerResolution): void {
    if (power !== this.activePowerId() || actionId !== this.activePowerActionId) return;
    this.activePowerId.set(null);
    this.activePowerActionId = null;
  }

  returnToMenu(): void {
    this.gameOverVisible.set(false);
    this.practiceGame()?.showMainMenu();
  }

  completeGame(stats: PlayerStats): void {
    this.gameStats.set(stats);
    if (!this.auth.currentUser()) return;

    this.userProfile
      .updatePracticeHighScore(stats.score)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (highScore) => this.keepHighestPracticeScore(highScore),
        error: (error: unknown) => console.error('No se pudo guardar el récord de práctica:', error),
      });
  }

  private keepHighestPracticeScore(score: number): void {
    this.practiceHighScore.update((current) => Math.max(current ?? 0, score));
  }
}
