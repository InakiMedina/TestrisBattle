import type { NextFunction, Request, Response } from 'express';
import * as userService from '../services/user.services';
import type { UpdateUserInput } from '../services/user.services';
import { normalizeUsername } from '../utils/username';
import { updatePlayer } from '../services/playerUpdate.service';
import { getPlayerData } from '../services/playerData.service';
import { HttpError } from '../types/httpError';

function readQueryNumber(value: unknown, fallback: number): number {
  if (typeof value !== 'string' || value.trim() === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export async function getUsers(req: Request, res: Response, next: NextFunction) {
  try {
    const offset = readQueryNumber(req.query.offset, 0);
    const limit = readQueryNumber(req.query.limit, 10);
    res.json(await userService.getUsers(offset, limit));
  } catch (error) {
    next(error);
  }
}

// funcion intermediaria entre la peticion http frontend y la logica del backend en user.services
export async function getRanking(req: Request, res: Response, next: NextFunction) {
  try {
    const offset = readQueryNumber(req.query.offset, 0);
    const limit = readQueryNumber(req.query.limit, 10);
    res.json(await userService.getRanking(offset, limit, req.user!.id));
  } catch (error) {
    next(error);
  }
}

export async function getUserMatch(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.query.q;

    if (typeof query !== 'string' || query.trim() === '') {
      throw new HttpError(400, 'Query parameter "q" is required and must be a non-empty string');
    }
    res.json(await userService.getUserMatch(query.trim()));
  } catch (error) {
    next(error);
  }
}

export async function getUserById(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await userService.getUserById(String(req.params.id)));
  } catch (error) {
    next(error);
  }
}

export async function getPracticeHighscore(req: Request, res: Response, next: NextFunction) {
  try {
    const playerData = await getPlayerData(String(req.params.id));
    if (!playerData) throw new HttpError(404, 'Usuario no encontrado');
    res.json({ practiceHighScore: playerData.practiceHighScore });
  } catch (error) {
    next(error);
  }
}

export async function updateUser(req: Request, res: Response, next: NextFunction) {
  try {
    // Lista blanca: elo, league, stats y hashPass nunca se aceptan desde el cliente.
    // profilePicture y customBackgrounds se gestionan con las rutas de archivos (S3).
    const { username, email, background } = req.body;
    const data: UpdateUserInput = {};
    if (username !== undefined) data.username = normalizeUsername(username);
    if (email !== undefined) data.email = email.trim();
    if (background !== undefined) data.background = background;

    res.json(await userService.updateUser(String(req.params.id), data));
  } catch (error) {
    next(error);
  }
}

export async function changePassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { currentPassword, newPassword } = req.body;
    await userService.changePassword(String(req.params.id), currentPassword, newPassword);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

export async function deleteUser(req: Request, res: Response, next: NextFunction) {
  try {
    await userService.deleteUser(String(req.params.id), req.user!.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

export async function newPracticeHighscore(req: Request, res: Response, next: NextFunction) {
  try {
    const score = req.body?.score;
    if (typeof score !== 'number' || !Number.isSafeInteger(score) || score < 0) {
      throw new HttpError(400, 'Practice score must be a non-negative integer');
    }

    const userId = String(req.params.id);
    const playerData = await getPlayerData(userId);
    if (!playerData) throw new HttpError(404, 'Usuario no encontrado');

    const practiceHighScore = score > playerData.practiceHighScore
      ? await updatePlayer(userId, { practiceHighScore: score })
      : playerData.practiceHighScore;

    res.json({ practiceHighScore });
  } catch (error) {
    next(error);
  }
}
