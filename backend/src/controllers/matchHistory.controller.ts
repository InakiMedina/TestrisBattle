import type { NextFunction, Request, Response } from 'express';
import { MAX_HISTORY_GAMES } from '../models/history.model';
import * as matchHistoryService from '../services/matchHistory.service';

export async function getMatches(req: Request, res: Response, next: NextFunction) {
  try {
    const matches = await matchHistoryService.getMatchHistory(String(req.params.id));
    res.json({ matches, max: MAX_HISTORY_GAMES });
  } catch (error) {
    next(error);
  }
}
