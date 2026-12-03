import type { NextFunction, Request, Response } from 'express';
import * as authService from '../services/auth.service';
import { HttpError } from '../types/httpError';
import { normalizeUsername } from '../utils/username';

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      throw new HttpError(400, 'Debes enviar correo y contraseña');
    }
    res.status(200).json(await authService.login(email, password));
  } catch (error) {
    next(error);
  }
}

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const { username, email, password } = req.body;
    const result = await authService.register({
      username: normalizeUsername(username),
      email: email.trim(),
      password,
    });
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

export function me(req: Request, res: Response) {
  res.status(200).json({ user: req.user });
}

export async function forgotPassword(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(200).json(await authService.requestPasswordReset(req.body.email));
  } catch (error) {
    next(error);
  }
}

export async function verifyResetCode(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, code } = req.body;
    res.status(200).json(await authService.verifyPasswordResetCode(email, code));
  } catch (error) {
    next(error);
  }
}

export async function changeForgottenPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, code, newPassword } = req.body;
    res.status(200).json(await authService.changeForgottenPassword(email, code, newPassword));
  } catch (error) {
    next(error);
  }
}
