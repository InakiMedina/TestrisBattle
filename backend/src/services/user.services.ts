import bcrypt from 'bcryptjs';
import type { IAuthUser } from '@shared/types/auth.types';
import { History } from '../models/history.model';
import { User } from '../models/user.model';
import { HttpError } from '../types/httpError';
import { isUserInMatchOrQueue } from '../realtime/socket';
import { toPublicUser } from './user.mapper';
import { CUSTOM_BACKGROUND_PREFIX, deleteAllUserFiles } from './userFiles.service';

export const SALT_ROUNDS = 10;

export interface CreateUserInput {
  username: string;
  email: string;
  password: string;
}

export interface UpdateUserInput {
  username?: string;
  email?: string;
  background?: string;
}

interface MongoDuplicateError {
  code?: number;
  keyPattern?: Record<string, unknown>;
}

function rethrowMongoError(error: unknown): never {
  const e = error as MongoDuplicateError;
  if (e?.code === 11000) {
    const field = Object.keys(e.keyPattern ?? {})[0];
    const message =
      field === 'email' ? 'El correo electrónico ya está registrado'
      : field === 'username' ? 'El nombre de usuario ya está en uso'
      : 'El usuario ya existe';
    throw new HttpError(409, message);
  }
  throw error;
}

export async function createUser(input: CreateUserInput): Promise<IAuthUser> {
  const hashPass = await bcrypt.hash(input.password, SALT_ROUNDS);
  try {
    const created = await User.create({
      username: input.username,
      email: input.email,
      hashPass,
      role: 'usuario', // el rol nunca viene del cliente
    });
    return toPublicUser(created);
  } catch (error) {
    rethrowMongoError(error);
  }
}

export async function getUsers(page = 1, limit = 20) {
  const safeLimit = Math.min(Math.max(limit, 1), 100);
  const safePage = Math.max(page, 1);
  const [users, total] = await Promise.all([
    User.find()
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit),
    User.countDocuments(),
  ]);
  return { users: users.map(toPublicUser), total, page: safePage, limit: safeLimit };
}

export async function getUserById(id: string): Promise<IAuthUser> {
  const user = await User.findById(id);
  if (!user) throw new HttpError(404, 'Usuario no encontrado');
  return toPublicUser(user);
}

// Funcion para conectar Ranking en frontend: ejecuta la logica y consulta a mongoDB
export async function getRanking() {
  // Obtener los usuarios que tienen al menos una partida 1 vs 1 registrada.
  const playerIds = await History.distinct('playerId', {
    'games.0': { $exists: true },
  });

  // Obtener sus datos y ordenarlos por Elo, score e ID.
  const users = await User.find({
    _id: { $in: playerIds },
  })
    .select('_id username elo league stats.highest_score_rank')
    .sort({
      elo: -1,
      'stats.highest_score_rank': -1,
      _id: 1,
    })
    .lean();

  return users.map((user) => ({
    id: String(user._id),
    username: user.username,
    elo: user.elo,
    league: user.league,
    bestScore: user.stats?.highest_score_rank ?? 0,
  }));
}


export async function updateUser(id: string, data: UpdateUserInput): Promise<IAuthUser> {
  // El nombre no puede cambiar mientras el usuario busca rival o juega una partida.
  if (data.username !== undefined && isUserInMatchOrQueue(id)) {
    throw new HttpError(409, 'No puedes cambiar tu nombre mientras estás en una partida.');
  }

  // Un fondo personalizado solo puede seleccionarse si pertenece al usuario.
  if (data.background?.startsWith(CUSTOM_BACKGROUND_PREFIX)) {
    const backgroundId = data.background.slice(CUSTOM_BACKGROUND_PREFIX.length);
    const owns = await User.exists({ _id: id, 'customBackgrounds._id': backgroundId });
    if (!owns) throw new HttpError(400, 'El fondo seleccionado no existe');
  }

  try {
    const user = await User.findByIdAndUpdate(
      id,
      { $set: data },
      { new: true, runValidators: true },
    );
    if (!user) throw new HttpError(404, 'Usuario no encontrado');
    return toPublicUser(user);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    rethrowMongoError(error);
  }
}

export async function changePassword(id: string, currentPassword: string, newPassword: string) {
  const user = await User.findById(id).select('+hashPass');
  if (!user) throw new HttpError(404, 'Usuario no encontrado');

  // 400 y no 401: un 401 haría que el front cierre la sesión.
  const matches = await bcrypt.compare(currentPassword, user.hashPass);
  if (!matches) throw new HttpError(400, 'La contraseña actual es incorrecta');

  user.hashPass = await bcrypt.hash(newPassword, SALT_ROUNDS);
  await user.save();
}

export async function deleteUser(id: string, requesterId: string): Promise<void> {
  if (id === requesterId) {
    throw new HttpError(400, 'No puedes eliminar tu propia cuenta');
  }
  const user = await User.findByIdAndDelete(id);
  if (!user) throw new HttpError(404, 'Usuario no encontrado');

  // También se eliminan sus archivos de S3 (foto de perfil y fondos personalizados)
  // y su historial de partidas. Sus partidas siguen en el historial de sus rivales.
  await deleteAllUserFiles(user);
  await History.deleteOne({ playerId: id });
}
