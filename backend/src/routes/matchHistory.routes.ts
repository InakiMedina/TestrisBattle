import { Router } from 'express';
import * as controller from '../controllers/matchHistory.controller';
import { requireSelfOrAdmin } from '../middlewares/authorize';
import { validateObjectId } from '../middlewares/userValidation';

// Se monta en /api/users, que ya exige verifyJwt.
// Lo puede consultar el propio usuario o un admin.
const router = Router();

router.get('/:id/matches', requireSelfOrAdmin, validateObjectId, controller.getMatches);

export default router;
