import { inject } from '@angular/core';
import type { CanDeactivateFn } from '@angular/router';
import { MatchActivityService } from './match-activity.service';

export const matchActivityGuard: CanDeactivateFn<unknown> = async () =>
  (await inject(MatchActivityService).requestLeave()) === 'continue';
