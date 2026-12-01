import type { DiceRoll } from '@shared/types/realtime.types';
import type { PowerId } from '@shared/types/user.types';

/** Debe coincidir con shared/constants/power.constants.ts. */
export const POINTS_REQUIRED_FOR_POWER = 1500;

/**
 * Poder de cada cara del dado (cara 1 = índice 0). Mismo orden que ALL_POWERS
 * en frontend/src/app/features/player/data/player-powers.ts.
 */
export const POWER_BY_FACE: readonly PowerId[] = [
  'push',
  'shuffle',
  'block',
  'gravity-minus',
  'gravity-plus',
  'chaos',
];

/**
 * Dado cargado: probabilidad (en %) de cada cara. La 1 es la más probable y la
 * 6 (Chaos, el poder más fuerte) la menos probable. Suman 100.
 */
export const DICE_FACE_WEIGHTS: readonly number[] = [30, 25, 18, 13, 9, 5];

/** Lanza el dado cargado. `random` devuelve un número en [0, 1). */
export function rollDice(random: () => number = Math.random): DiceRoll {
  const total = DICE_FACE_WEIGHTS.reduce((sum, weight) => sum + weight, 0);
  let target = random() * total;
  let face = DICE_FACE_WEIGHTS.length;
  for (let i = 0; i < DICE_FACE_WEIGHTS.length; i++) {
    target -= DICE_FACE_WEIGHTS[i]!;
    if (target < 0) {
      face = i + 1;
      break;
    }
  }
  return { face, powerId: POWER_BY_FACE[face - 1]! };
}

/** Puntos que le faltan al jugador para lanzar el dado. */
export function pointsToNextPower(score: number, powerBase: number): number {
  return Math.max(0, POINTS_REQUIRED_FOR_POWER - (score - powerBase));
}
