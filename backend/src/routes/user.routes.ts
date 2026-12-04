import { Router } from 'express';
import * as controller from '../controllers/user.controller';
import { requireRole, requireSelf, requireSelfOrAdmin } from '../middlewares/authorize';
import {
  validateChangePassword,
  validateObjectId,
  validateUpdateUser,
} from '../middlewares/userValidation';
import matchHistoryRoutes from './matchHistory.routes';
import userFilesRoutes from './userFiles.routes';

const router = Router();

// validateObjectId va después de la autorización: sin permiso responde 403 antes que 400.
router.get('/', requireRole('admin'), controller.getUsers);
router.get('/ranking', controller.getRanking); // define la url y el metodo http para ranking
router.get('/ranking/search', controller.getUserMatch);
router.get('/:id', requireSelfOrAdmin, validateObjectId, controller.getUserById);
router.get('/:id/practiceTopScore', requireSelf, validateObjectId, controller.getPracticeHighscore);
router.patch('/:id', requireSelfOrAdmin, validateObjectId, validateUpdateUser, controller.updateUser);
router.patch('/:id/password', requireSelf, validateObjectId, validateChangePassword, controller.changePassword);
router.patch('/:id/practiceTopScore', requireSelf, validateObjectId, controller.newPracticeHighscore);
router.delete('/:id', requireRole('admin'), validateObjectId, controller.deleteUser);

// Archivos del usuario en S3 (foto de perfil y fondos personalizados)
router.use(userFilesRoutes);

// Historial de partidas 1 vs 1
router.use(matchHistoryRoutes);

export default router;
