import type { EloRatingChange, PlayerStats } from '@shared/types/realtime.types';
import { User } from '../models/user.model';
import { HttpError } from '../types/httpError';
import { getLeagueNameByElo } from './league';

export interface PlayerMatchUpdate {
  elo: EloRatingChange;
  stats: Pick<PlayerStats, 'score' | 'lines'>;
}

export interface PracticeHighscoreUpdate {
  practiceHighScore: number;
}

export function updatePlayer(playerId: string, update: PracticeHighscoreUpdate): Promise<number>;
export function updatePlayer(playerId: string, update: PlayerMatchUpdate): Promise<void>;
export async function updatePlayer(
  playerId: string,
  update: PracticeHighscoreUpdate | PlayerMatchUpdate,
): Promise<number | void> {
  if ('practiceHighScore' in update) {
    const user = await User.findOneAndUpdate(
      { _id: playerId },
      { $max: { 'stats.highest_score_solo': update.practiceHighScore } },
      { new: true },
    )
      .select('stats.highest_score_solo')
      .lean();
    if (!user) throw new HttpError(404, 'Usuario no encontrado');
    return user.stats?.highest_score_solo ?? 0;
  }

  await User.updateOne(
    { _id: playerId },
    {
      $set: { elo: update.elo.after, league: getLeagueNameByElo(update.elo.after) },
      $inc: { 'stats.games_played': 1, 'stats.lines_destroyed': update.stats.lines },
      $max: { 'stats.highest_score_rank': update.stats.score },
    },
  );
}
