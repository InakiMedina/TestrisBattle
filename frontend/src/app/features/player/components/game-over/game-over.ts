import { Component, input, output } from '@angular/core';
import type { EloRatingChange, MatchEndReason } from '@shared/types/realtime.types';

export interface VersusGameOverResult {
  reason: MatchEndReason;
  outcome: 'won' | 'lost' | 'cancelled';
  youElo: EloRatingChange;
  opponentElo: EloRatingChange;
}

@Component({
  selector: 'app-game-over',
  standalone: true,
  templateUrl: './game-over.html',
  styleUrl: './game-over.scss',
})
export class GameOver {
  readonly mode = input<'practice' | 'versus'>('practice');
  readonly score = input(0);
  readonly playerName = input('');
  readonly opponentName = input('');
  readonly opponentScore = input(0);
  readonly result = input<VersusGameOverResult | null>(null);
  readonly closed = output<void>();
}
