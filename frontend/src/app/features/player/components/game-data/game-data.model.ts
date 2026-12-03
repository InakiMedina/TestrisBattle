import { POINTS_REQUIRED_FOR_POWER } from '@shared/constants/power.constants';

export { POINTS_REQUIRED_FOR_POWER };

export interface GameDataStats {
  username: string;
  score: number;
  level: number;
  elo: number;
  lines: number;
  highScore: number;
  pointsToNextPower: number;
}

export const EMPTY_GAME_DATA_STATS: GameDataStats = {
  username: '',
  score: 0,
  level: 0,
  elo: 1000,
  lines: 0,
  highScore: 0,
  pointsToNextPower: POINTS_REQUIRED_FOR_POWER,
};
