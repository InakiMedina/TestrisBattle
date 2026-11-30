import { COLS, PREVIEW_SIZE, ROWS, TetrisEngine } from './TetrisEngine';

describe('TetrisEngine', () => {
  it('muestra 5 próximas piezas', () => {
    expect(PREVIEW_SIZE).toBe(5);
    expect(new TetrisEngine().nextPieces).toHaveLength(5);
  });

  it('cuenta las líneas eliminadas en sus estadísticas', () => {
    const engine = new TetrisEngine();
    for (let x = 0; x < COLS; x++) engine.board[ROWS - 1]![x] = x >= 3 && x <= 6 ? null : 'O';
    engine.current = { type: 'I', matrix: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]], x: 3, y: -1 };

    engine.hardDrop();

    expect(engine.stats.lines).toBe(1);
    expect(engine.stats.score).toBeGreaterThan(100);
  });

  it('advance() simula mucho tiempo de golpe: las piezas caen y se fijan solas', () => {
    const engine = new TetrisEngine();
    engine.advance(60_000);
    const fixed = engine.board.flat().filter((cell) => cell !== null).length;
    expect(fixed).toBeGreaterThan(4);
  });

  it('advance() avanza igual que muchos pasos cortos', () => {
    const engine = new TetrisEngine();
    const start = engine.current!.y;
    engine.advance(2000); // nivel 0: una fila cada 800 ms
    expect(engine.current!.y).toBe(start + 2);
  });
});
