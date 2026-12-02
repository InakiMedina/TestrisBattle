import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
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
// el código es el mismo para todos los usuarios y la respuesta lo incluye para que
// la vista lo muestre como aviso de demostración. No es un mecanismo seguro.

export const PASSWORD_RESET_CODE = '12345x';
const RESET_TOKEN_EXPIRES_IN = '10m';
const RESET_TOKEN_PURPOSE = 'password-reset';
const EMAIL_NOT_REGISTERED = 'Ese correo no está registrado';
const RESET_TOKEN_INVALID =
  'El permiso para cambiar la contraseña expiró o ya se usó. Empieza de nuevo.';

export interface PasswordResetRequestResult {
  message: string;
  demoCode: string;
}

export interface PasswordResetCodeResult {
  resetToken: string;
}

// El permiso se firma con la contraseña actual: al cambiarla deja de ser válido,
// así solo se puede usar una vez.
function resetSecret(hashPass: string): string {
  return `${config.jwtSecret}:${hashPass}`;
}

async function findUserByEmailWithHash(email: string) {
  const stored = await User.findOne({ email: email.trim().toLowerCase() }).select('+hashPass');
  if (!stored) throw new HttpError(404, EMAIL_NOT_REGISTERED);
  return stored;
}

export async function requestPasswordReset(email: string): Promise<PasswordResetRequestResult> {
  await findUserByEmailWithHash(email);
  return { message: 'Te enviamos un código a tu correo', demoCode: PASSWORD_RESET_CODE };
}

export async function verifyPasswordResetCode(
  email: string,
  code: string,
): Promise<PasswordResetCodeResult> {
  const stored = await findUserByEmailWithHash(email);
  if (code.trim() !== PASSWORD_RESET_CODE) throw new HttpError(400, 'El código es incorrecto');

  const resetToken = jwt.sign(
    { id: String(stored._id), purpose: RESET_TOKEN_PURPOSE },
    resetSecret(stored.hashPass),
    { expiresIn: RESET_TOKEN_EXPIRES_IN },
  );
  return { resetToken };
}

// Cambia la contraseña e inicia sesión con la nueva.
export async function resetPassword(resetToken: string, password: string): Promise<AuthResult> {
  const decoded = jwt.decode(resetToken);
  const id = typeof decoded === 'object' && decoded !== null ? decoded.id : undefined;
  if (typeof id !== 'string' || !Types.ObjectId.isValid(id)) {
    throw new HttpError(400, RESET_TOKEN_INVALID);
  }

  const stored = await User.findById(id).select('+hashPass');
  if (!stored) throw new HttpError(400, RESET_TOKEN_INVALID);

  try {
    const payload = jwt.verify(resetToken, resetSecret(stored.hashPass));
    if (typeof payload === 'string' || payload.purpose !== RESET_TOKEN_PURPOSE) {
      throw new Error('propósito inválido');
    }
  } catch {
    throw new HttpError(400, RESET_TOKEN_INVALID);
  }

  stored.hashPass = await bcrypt.hash(password, userService.SALT_ROUNDS);
  await stored.save();

  const user = toPublicUser(stored);
  return { token: signToken(user), user };
}
