import type { MatchEndReason } from './realtime.types';

// Historial de partidas 1 vs 1. Cada usuario tiene su propio historial y cada
// partida se guarda desde su punto de vista.

export type GameResult = 'victoria' | 'derrota';

/** Elo del jugador en la partida. */
export interface IGameElo {
	before: number;
	change: number;
	after: number;
}

/** Partida tal como se guarda en MongoDB. */
export interface IGameRecord {
	id?: string;
	opponentId: string;
	result: GameResult;
	/** Cómo terminó: 'topped-out' (tablero lleno), 'forfeit' (abandono) o 'disconnected'. */
	reason: MatchEndReason;
	score: number;
	lines: number;
	level: number;
	elo: IGameElo;
	/** Duración en segundos (0 si la partida no llegó a empezar). */
	duration: number;
	/** Inicio de la partida (o fin, si no llegó a empezar). */
	startedAt: Date;
}

export interface IHistory {
	playerId: string;
	games: IGameRecord[];
}

/** Partida tal como la devuelve la API. */
export interface IPublicGameRecord {
	id: string;
	opponentId: string;
	/** Nombre actual del rival, o "Usuario eliminado" si ya no existe. */
	opponentUsername: string;
	result: GameResult;
	reason: MatchEndReason;
	score: number;
	lines: number;
	level: number;
	elo: IGameElo;
	/** Duración en segundos. */
	duration: number;
	/** Duración en formato mm:ss. */
	durationText: string;
	/** Fecha ISO 8601. */
	startedAt: string;
}
