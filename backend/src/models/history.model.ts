import { model, Schema, Types } from 'mongoose';
import type { IGameRecord, IHistory } from '@shared/types/history.types';

/** Partidas que se conservan por usuario; al superarlo se descarta la más antigua. */
export const MAX_HISTORY_GAMES = 30;

type IGameRecordDocument = Omit<IGameRecord, 'id' | 'opponentId'> & {
  _id: Types.ObjectId;
  opponentId: Types.ObjectId;
};

type IHistoryDocument = Omit<IHistory, 'playerId' | 'games'> & {
  playerId: Types.ObjectId;
  games: IGameRecordDocument[];
};

const gameRecordSchema = new Schema<IGameRecordDocument>({
  // Solo el id: el nombre del rival se busca al mostrar el historial.
  opponentId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  result: { type: String, enum: ['victoria', 'derrota'], required: true },
  reason: { type: String, enum: ['topped-out', 'forfeit', 'disconnected'], required: true },
  score: { type: Number, required: true, min: 0 },
  lines: { type: Number, required: true, min: 0 },
  level: { type: Number, required: true, min: 0 },
  elo: {
    before: { type: Number, required: true },
    change: { type: Number, required: true },
    after: { type: Number, required: true },
  },
  // Segundos
  duration: { type: Number, required: true, min: 0 },
  startedAt: { type: Date, required: true },
});

const historySchema = new Schema<IHistoryDocument>(
  {
    playerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    games: {
      type: [gameRecordSchema],
      validate: {
        validator: (games: IGameRecordDocument[]) => games.length <= MAX_HISTORY_GAMES,
        message: `History can contain at most ${MAX_HISTORY_GAMES} games`,
      },
      default: [],
    },
  },
  { timestamps: true },
);

export const History = model<IHistoryDocument>('History', historySchema);

// Agrega una partida al historial del jugador (lo crea si no existe) y conserva
// solo las últimas MAX_HISTORY_GAMES.
export function addGameToHistory(playerId: string, game: Omit<IGameRecord, 'id'>) {
  return History.updateOne(
    { playerId },
    { $push: { games: { $each: [game], $slice: -MAX_HISTORY_GAMES } } },
    { upsert: true, runValidators: true },
  );
}
