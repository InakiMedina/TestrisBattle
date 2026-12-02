import { User } from '../models/user.model';

export interface PlayerData {
  elo: number;
  highScore: number;
  practiceHighScore: number;
}

export async function getPlayerData(userId: string): Promise<PlayerData | null> {
  const user = await User.findById(userId)
    .select('elo stats.highest_score_rank stats.highest_score_solo')
    .lean();
  if (!user) return null;

  return {
    elo: user.elo,
    highScore: user.stats?.highest_score_rank ?? 0,
    practiceHighScore: user.stats?.highest_score_solo ?? 0,
  };
}
