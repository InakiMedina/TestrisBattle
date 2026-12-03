import { model, Schema } from 'mongoose';
import type { IUser, IUserBackground } from '@shared/types/user.types';

// Referencia a un fondo personalizado almacenado en S3.
const userBackgroundSchema = new Schema<IUserBackground>({
  key: { type: String, required: true },
  createdAt: { type: Date, required: true, default: Date.now },
});

const userSchema = new Schema<IUser>(
  {
    username: { type: String, required: true, trim: true, unique: true },
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    hashPass: { type: String, required: true, select: false },
    role: { type: String, enum: ['admin', 'usuario'], required: true, default: 'usuario' },
    profilePicture: { type: String, required: false, default: '' },
    elo: { type: Number, required: true, default: 1000, min: 0 },
    background: { type: String, required: false, default: '' },
    // Los documentos existentes sin este campo se leen como lista vacía.
    customBackgrounds: { type: [userBackgroundSchema], default: [] },
    league: { type: String, required: true, default: 'Unranked' },
    stats: {
      games_played: { type: Number, default: 0, min: 0 },
      highest_score_rank: { type: Number, default: 0, min: 0 },
      highest_score_solo: { type: Number, default: 0, min: 0 },
      lines_destroyed: { type: Number, default: 0, min: 0 },
      powers_used: { type: Number, default: 0, min: 0 },
      // Usos acumulados de cada poder. Todavía no se actualiza: se sumará cuando
      // los poderes se apliquen en la partida. Los usuarios existentes lo leen en 0.
      powers: {
        push: { type: Number, default: 0, min: 0 },
        shuffle: { type: Number, default: 0, min: 0 },
        block: { type: Number, default: 0, min: 0 },
        'gravity-minus': { type: Number, default: 0, min: 0 },
        'gravity-plus': { type: Number, default: 0, min: 0 },
        chaos: { type: Number, default: 0, min: 0 },
      },
    },
  },
  { timestamps: true },
);

export const User = model<IUser>('User', userSchema);