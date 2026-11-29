export const POINTS_REQUIRED_FOR_POWER = 1000;

export interface GameDataStats {
  username: string;
  score: number;
  elo: number;
  lines: number;
  highScore: number;
  pointsToNextPower: number;
}

export const EMPTY_GAME_DATA_STATS: GameDataStats = {
  username: '',
  score: 0,
  elo: 1000,
  lines: 0,
  highScore: 0,
  pointsToNextPower: POINTS_REQUIRED_FOR_POWER,
};
