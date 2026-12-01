import { HEADER_ROWS, headerRowsFor } from './constants';

describe('headerRowsFor', () => {
  it('práctica conserva el encabezado con Score, Level y Lines', () => {
    expect(headerRowsFor('practice')).toBe(HEADER_ROWS);
  });

  it.each(['versus', 'spectator'] as const)('en 1 vs 1 (%s) no hay encabezado', (mode) => {
    expect(headerRowsFor(mode)).toBe(0);
  });
});
