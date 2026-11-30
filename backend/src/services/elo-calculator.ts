import type { PlayerStats } from '@shared/types/realtime.types';

export interface RatedPlayerStats extends PlayerStats {
  elo: number;
}

export type EloScore = 0 | 0.5 | 1;

export interface EloRatingDeltas {
  playerA: number;
  playerB: number;
}

export const DEFAULT_ELO_K_FACTOR = 32;
export const maxEloGain = 32

export function calculateEloChange(
  playerA: RatedPlayerStats,
  playerB: RatedPlayerStats,
  actualScoreA: EloScore,
  kFactor = DEFAULT_ELO_K_FACTOR,
): EloRatingDeltas {
  if (!Number.isFinite(kFactor) || kFactor <= 0) {
    throw new RangeError('The Elo K-factor must be a positive finite number.');
  }
  const ratingsAreValid =
    Number.isFinite(playerA.elo) &&
    playerA.elo >= 0 &&
    Number.isFinite(playerB.elo) &&
    playerB.elo >= 0;
  if (!ratingsAreValid) {
    throw new RangeError('Player Elo ratings must be non-negative finite numbers.');
  }
  if (actualScoreA !== 0 && actualScoreA !== 0.5 && actualScoreA !== 1) {
    throw new RangeError('The actual score must be 0, 0.5, or 1.');
  }

  const expectedScoreA = 1 / (1 + 10 ** ((playerB.elo - playerA.elo) / 400));
  let playerAChange = Math.round(kFactor * (actualScoreA - expectedScoreA));
  let playerBChange = playerAChange === 0 ? 0 : -playerAChange;

  if (Math.abs(playerAChange) > 32)
    playerAChange = playerAChange / Math.abs(playerAChange) * 32
  if (Math.abs(playerBChange) > 32)
    playerBChange = playerBChange / Math.abs(playerBChange) * 32

  return {
    playerA: playerAChange,
    playerB: playerBChange,
  };
}
