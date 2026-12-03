import { headerRowsFor } from './constants';

describe('headerRowsFor', () => {
  it.each(['practice', 'versus', 'spectator'] as const)('%s no reserva filas para encabezado', (mode) => {
    expect(headerRowsFor(mode)).toBe(0);
  });
});
