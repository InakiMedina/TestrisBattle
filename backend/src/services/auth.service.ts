import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { StringValue } from 'ms';
import type { IAuthUser } from '@shared/types/auth.types';
import config from '../config/config';
import { User } from '../models/user.model';
import { HttpError } from '../types/httpError';
import { toPublicUser } from './user.mapper';
import * as userService from './user.services';

export interface AuthResult {
  token: string;
  user: IAuthUser;
}

function signToken(user: IAuthUser): string {
  return jwt.sign(
    { id: user.id, username: user.username, email: user.email, role: user.role },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn as StringValue },
  );
}

export async function login(email: string, password: string): Promise<AuthResult> {
  // hashPass tiene select:false, por eso se pide explícitamente
  const stored = await User.findOne({ email: email.trim().toLowerCase() }).select('+hashPass');
  const valid = stored ? await bcrypt.compare(password, stored.hashPass) : false;
  if (!stored || !valid) throw new HttpError(401, 'Credenciales inválidas');

  const user = toPublicUser(stored);
  return { token: signToken(user), user };
}

export async function register(input: userService.CreateUserInput): Promise<AuthResult> {
  const user = await userService.createUser(input);
  return { token: signToken(user), user };
}

// --- Recuperación de contraseña ---------------------------------------------------
//
// El proyecto no tiene servicio de correo, así que el envío del código es simulado:
// el código es el mismo para todos los usuarios. No es un mecanismo seguro: solo
// sirve para la demostración.

export const PASSWORD_RESET_CODE = '12345x';
const EMAIL_NOT_REGISTERED = 'Ese correo no está registrado';
const WRONG_CODE = 'El código es incorrecto';

export interface PasswordResetRequestResult {
  message: string;
  demoCode: string;
}

export interface MessageResult {
  message: string;
}

async function findUserByEmail(email: string) {
  const stored = await User.findOne({ email: email.trim().toLowerCase() }).select('+hashPass');
  if (!stored) throw new HttpError(404, EMAIL_NOT_REGISTERED);
  return stored;
}

export async function requestPasswordReset(email: string): Promise<PasswordResetRequestResult> {
  await findUserByEmail(email);
  return { message: 'Te enviamos un código a tu correo', demoCode: PASSWORD_RESET_CODE };
}

// Paso 2: solo revisa que el correo exista y que el código sea correcto.
export async function verifyPasswordResetCode(email: string, code: string): Promise<MessageResult> {
  await findUserByEmail(email);
  if (code.trim() !== PASSWORD_RESET_CODE) throw new HttpError(400, WRONG_CODE);
  return { message: 'Código correcto' };
}

// Paso 3: vuelve a revisar el código (no hay sesión entre pasos), guarda la nueva
// contraseña e inicia sesión: responde igual que el login.
export async function changeForgottenPassword(
  email: string,
  code: string,
  newPassword: string,
): Promise<AuthResult> {
  const stored = await findUserByEmail(email);
  if (code.trim() !== PASSWORD_RESET_CODE) throw new HttpError(400, WRONG_CODE);

  stored.hashPass = await bcrypt.hash(newPassword, userService.SALT_ROUNDS);
  await stored.save();

  const user = toPublicUser(stored);
  return { token: signToken(user), user };
}
