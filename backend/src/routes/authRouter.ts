import { Router } from 'express';
import {
  changeForgottenPassword,
  forgotPassword,
  login,
  me,
  register,
  verifyResetCode,
} from '../controllers/auth.controller';
import verifyJwt from '../middlewares/verifyJwt';
import {
  validateCreateUser,
  validateForgottenPasswordChange,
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
authRouter.post('/forgot-password/change', validateForgottenPasswordChange, changeForgottenPassword);

export default authRouter;
