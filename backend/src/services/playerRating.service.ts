import { User } from '../models/user.model';

export interface PlayerRating {
  elo: number;
  /** Mejor puntaje en partidas clasificatorias (stats.highest_score_rank). */
  highScore: number;
}

// Elo y mejor puntaje actuales del jugador, leídos de MongoDB.
// Devuelve null si el usuario no existe o la consulta falla.
export async function getPlayerRating(userId: string): Promise<PlayerRating | null> {
  try {
    const user = await User.findById(userId).select('elo stats.highest_score_rank').lean();
    if (!user) return null;
    return { elo: user.elo, highScore: user.stats?.highest_score_rank ?? 0 };
  } catch (error) {
    console.error(`[realtime] No se pudo leer el elo del jugador ${userId}:`, error);
    return null;
  }
}
