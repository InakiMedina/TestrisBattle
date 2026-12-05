import type { Power } from '../../../shared/interfaces/power-interface';

export const LEFT_POWERS: Power[] = [
  {
    id: 'push',
    name: 'Push',
    image: '/power/push.png',
    description: 'La siguiente pieza del oponente, se moverá al borde izquierdo o derecho.',
  },
  {
    id: 'shuffle',
    name: 'Shuffle',
    image: '/power/shuffle.png',
    description: 'Mezclará aleatoriamente las piezas del tablero Next del oponente.',
  },
  {
    id: 'block',
    name: 'Block',
    image: '/power/block.png',
    description: 'Generará una pieza aleatoria gris sobre la pila del tablero del oponente.',
  },
];

export const RIGHT_POWERS: Power[] = [
  {
    id: 'gravity-minus',
    name: 'Gravity -',
    image: '/power/gravity-.png',
    description: 'Disminuirá la velocidad de la siguiente pieza del oponente, deshabilita el soft y hard drops.',
  },
  {
    id: 'gravity-plus',
    name: 'Gravity +',
    image: '/power/gravity+.png',
    description: 'Aumentará la velocidad de la siguiente pieza del oponente.',
  },
  {
    id: 'chaos',
    name: 'Chaos',
    image: '/power/chaos.png',
    description: 'Agregará un número de líneas con huecos sobre la pila del oponente.',
  },
];

export const ALL_POWERS: Power[] = [...LEFT_POWERS, ...RIGHT_POWERS];
