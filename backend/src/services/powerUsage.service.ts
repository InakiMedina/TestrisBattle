import type { PowerId } from '@shared/types/user.types';
import { User } from '../models/user.model';

// Suma un uso del poder en las estadísticas del jugador: el contador de ese
// poder (stats.powers.<poder>) y el total (stats.powers_used).
// Nunca lanza: si falla, la partida sigue y el error queda en el log.
export async function recordPowerUse(userId: string, powerId: PowerId): Promise<void> {
  try {
    await User.updateOne(
      { _id: userId },
      { $inc: { [`stats.powers.${powerId}`]: 1, 'stats.powers_used': 1 } },
    );
  } catch (error) {
    console.error(`[poderes] No se pudo registrar el uso de ${powerId} del jugador ${userId}:`, error);
  }
}
