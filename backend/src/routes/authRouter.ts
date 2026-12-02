import { Router } from 'express';
import {
  forgotPassword,
  login,
  me,
  register,
  resetPassword,
  verifyResetCode,
} from '../controllers/auth.controller';
import verifyJwt from '../middlewares/verifyJwt';
import {
  validateCreateUser,
  validatePasswordReset,
  validatePasswordResetCode,
  validatePasswordResetEmail,
} from '../middlewares/userValidation';

const authRouter = Router();

authRouter.post('/login', login);
authRouter.post('/register', validateCreateUser, register);
authRouter.get('/me', verifyJwt, me);

// Recuperación de contraseña (envío de correo simulado, ver auth.service)
authRouter.post('/forgot-password', validatePasswordResetEmail, forgotPassword);
authRouter.post('/forgot-password/verify', validatePasswordResetCode, verifyResetCode);
authRouter.post('/reset-password', validatePasswordReset, resetPassword);

export default authRouter;
