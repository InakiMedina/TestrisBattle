import type { IGameRecord } from '@shared/types/history.types';
import type { EloRatingChange, MatchEndReason, PlayerStats } from '@shared/types/realtime.types';
import { addGameToHistory } from '../models/history.model';
import { User } from '../models/user.model';
import { getLeagueNameByElo } from './league';

// Guarda en MongoDB el resultado de una partida 1 vs 1 terminada:
// - un registro en el historial de cada jugador (desde su punto de vista), y
// - en el usuario: su elo y liga nuevos, y sus estadísticas acumuladas
//   (partidas jugadas, líneas y mejor puntaje).

export interface FinishedMatchPlayer {
  id: string;
  stats: PlayerStats;
  elo: EloRatingChange;
}

export interface FinishedMatch {
  winnerId: string;
  reason: MatchEndReason;
  /** Inicio de la partida (epoch ms); null si no llegó a empezar. */
  startedAt: number | null;
  /** Fin de la partida (epoch ms). */
  endedAt: number;
  players: [FinishedMatchPlayer, FinishedMatchPlayer];
}

// Segundos entre el inicio y el fin. Una partida que no llegó a empezar dura 0.
export function durationInSeconds(startedAt: number | null, endedAt: number): number {
  if (startedAt === null) return 0;
  return Math.max(0, Math.round((endedAt - startedAt) / 1000));
}

export function buildGameRecord(
  match: FinishedMatch,
  player: FinishedMatchPlayer,
  opponent: FinishedMatchPlayer,
): Omit<IGameRecord, 'id'> {
  return {
    opponentId: opponent.id,
    result: match.winnerId === player.id ? 'victoria' : 'derrota',
    reason: match.reason,
    score: player.stats.score,
    lines: player.stats.lines,
    level: player.stats.level,
    elo: { before: player.elo.before, change: player.elo.change, after: player.elo.after },
    duration: durationInSeconds(match.startedAt, match.endedAt),
    // Si no llegó a empezar, se usa el momento en que terminó.
    startedAt: new Date(match.startedAt ?? match.endedAt),
  };
}

async function savePlayer(
  match: FinishedMatch,
  player: FinishedMatchPlayer,
  opponent: FinishedMatchPlayer,
): Promise<void> {
  await addGameToHistory(player.id, buildGameRecord(match, player, opponent));
  await User.updateOne(
    { _id: player.id },
    {
      $set: { elo: player.elo.after, league: getLeagueNameByElo(player.elo.after) },
      $inc: { 'stats.games_played': 1, 'stats.lines_destroyed': player.stats.lines },
      $max: { 'stats.highest_score_rank': player.stats.score },
    },
  );
}

// Nunca lanza: si algo falla, la partida ya terminó para los jugadores y el
// error solo se registra en el log. Devuelve los ids de los jugadores que se
// guardaron correctamente.
export async function recordFinishedMatch(match: FinishedMatch): Promise<string[]> {
  const [a, b] = match.players;
  const results = await Promise.allSettled([savePlayer(match, a, b), savePlayer(match, b, a)]);
  const saved: string[] = [];
  results.forEach((result, index) => {
    const playerId = match.players[index]?.id;
    if (result.status === 'rejected') {
      console.error(`[partidas] No se pudo guardar la partida del jugador ${playerId}:`, result.reason);
    } else if (playerId) {
      saved.push(playerId);
    }
  });
  return saved;
}
