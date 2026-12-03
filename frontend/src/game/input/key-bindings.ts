// Teclas del juego. Se usa `KeyboardEvent.code` (tecla física), así WASD funciona
// igual con cualquier distribución de teclado.

export type GameAction = 'left' | 'right' | 'softDrop' | 'rotate' | 'hardDrop' | 'power';

const KEY_ACTIONS: Readonly<Record<string, GameAction>> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowDown: 'softDrop',
  KeyS: 'softDrop',
  ArrowUp: 'rotate',
  KeyW: 'rotate',
  Space: 'hardDrop',
  // Lanzar el dado de poderes (solo en 1 vs 1).
  KeyQ: 'power',
};

/** Acción de una tecla, o null si la tecla no se usa en el juego. */
export function actionForKey(code: string): GameAction | null {
  return KEY_ACTIONS[code] ?? null;
}

/**
 * Teclas cuyo comportamiento normal del navegador se bloquea (desplazar la página).
 * Las letras no se bloquean para no impedir escribir en otros campos de la página.
 */
export const CAPTURED_KEYS = 'UP,DOWN,LEFT,RIGHT,SPACE';
