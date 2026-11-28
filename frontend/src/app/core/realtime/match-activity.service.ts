import { Injectable, inject, signal } from '@angular/core';
import type { PlayerStats } from '@shared/types/realtime.types';
import { NotificationService } from '../notifications/notification.service';
import { OfflineError, RealtimeService } from './realtime.service';

export type MatchActivityStage = 'free' | 'queue' | 'match-start' | 'playing';
export type LeaveConfirmationStage = Exclude<MatchActivityStage, 'free' | 'queue'>;
export type LeaveAttemptResult = 'continue' | 'stay' | 'cancel';

@Injectable({ providedIn: 'root' })
export class MatchActivityService {
  private readonly realtime = inject(RealtimeService);
  private readonly notifications = inject(NotificationService);

  private readonly stageState = signal<MatchActivityStage>('free');
  private readonly confirmationState = signal<LeaveConfirmationStage | null>(null);
  private readonly latestStatsState = signal<PlayerStats>({ score: 0, level: 0, lines: 0 });
  private resolveConfirmation: ((confirmed: boolean) => void) | null = null;

  readonly stage = this.stageState.asReadonly();
  readonly confirmation = this.confirmationState.asReadonly();

  setStage(stage: MatchActivityStage): void {
    this.stageState.set(stage);
  }

  setLatestStats(stats: PlayerStats): void {
    this.latestStatsState.set(stats);
  }

  resolveLeaveConfirmation(confirmed: boolean): void {
    const resolve = this.resolveConfirmation;
    if (!resolve) return;
    this.resolveConfirmation = null;
    this.confirmationState.set(null);
    resolve(confirmed);
  }

  async requestLeave(): Promise<LeaveAttemptResult> {
    const stage = this.stage();
    if (stage === 'free') return 'continue';
    if (stage === 'queue') return this.leaveQueue();

    const confirmed = await this.askForConfirmation(stage);
    if (!confirmed) return 'cancel';

    const currentStage = this.stage();
    if (currentStage === 'free') return 'continue';
    if (currentStage !== stage) return this.requestLeave();

    try {
      if (stage === 'playing') {
        this.realtime.send('game:update', this.latestStatsState());
      }
      const response = await this.realtime.request('match:leave');
      if ('error' in response) {
        this.notifications.error(response.error);
        return 'cancel';
      }

      if (response.outcome !== 'forfeit') {
        this.stageState.set('free');
        return 'continue';
      }
      return 'stay';
    } catch (error) {
      this.notifications.error(this.errorMessage(error));
      return 'cancel';
    }
  }

  private async leaveQueue(): Promise<LeaveAttemptResult> {
    try {
      const response = await this.realtime.request('queue:leave');
      if ('error' in response) {
        this.notifications.error(response.error);
        return 'cancel';
      }

      if (this.stage() !== 'queue') return this.requestLeave();
      this.stageState.set('free');
      return 'continue';
    } catch (error) {
      if (this.stage() !== 'queue') return this.requestLeave();
      if (error instanceof OfflineError) {
        this.stageState.set('free');
        return 'continue';
      }
      this.notifications.error(this.errorMessage(error));
      return 'cancel';
    }
  }

  private askForConfirmation(stage: LeaveConfirmationStage): Promise<boolean> {
    if (this.resolveConfirmation) return Promise.resolve(false);
    this.confirmationState.set(stage);
    return new Promise((resolve) => {
      this.resolveConfirmation = resolve;
    });
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : 'No se pudo abandonar la partida.';
  }
}
