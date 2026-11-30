import type { IPublicGameRecord } from '@shared/types/history.types';
import { History } from '../models/history.model';
import { User } from '../models/user.model';
import { HttpError } from '../types/httpError';

export const DELETED_USER_NAME = 'Usuario eliminado';

// Segundos → "mm:ss" (los minutos pueden pasar de 59, por ejemplo "75:03").
export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

// Historial de partidas del usuario, de la más reciente a la más antigua,
// con el nombre actual de cada rival.
export async function getMatchHistory(userId: string): Promise<IPublicGameRecord[]> {
  const [userExists, history] = await Promise.all([
    User.exists({ _id: userId }),
    History.findOne({ playerId: userId }).lean(),
  ]);
  if (!userExists) throw new HttpError(404, 'Usuario no encontrado');
  if (!history || history.games.length === 0) return [];

  const opponentIds = [...new Set(history.games.map((game) => String(game.opponentId)))];
  const opponents = await User.find({ _id: { $in: opponentIds } }).select('username').lean();
  const usernames = new Map(opponents.map((user) => [String(user._id), user.username]));

  return [...history.games].reverse().map((game) => {
    const opponentId = String(game.opponentId);
    return {
      id: String(game._id),
      opponentId,
      opponentUsername: usernames.get(opponentId) ?? DELETED_USER_NAME,
      result: game.result,
      reason: game.reason,
      score: game.score,
      lines: game.lines,
      level: game.level,
      elo: { before: game.elo.before, change: game.elo.change, after: game.elo.after },
      duration: game.duration,
      durationText: formatDuration(game.duration),
      startedAt: new Date(game.startedAt).toISOString(),
    };
  });
}
