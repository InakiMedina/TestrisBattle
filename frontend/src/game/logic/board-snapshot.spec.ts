import { boardSnapshotKey, parseBoardCells, toBoardSnapshot } from './board-snapshot';
import { COLS, ROWS, TetrisEngine, type Cell } from './TetrisEngine';

const emptyBoard = (): Cell[][] => Array.from({ length: ROWS }, () => Array<Cell>(COLS).fill(null));

describe('board snapshot', () => {
  it('convierte las piezas fijas en 200 caracteres y la pieza que cae en coordenadas', () => {
    const board = emptyBoard();
    board[ROWS - 1]![0] = 'L';
    const snapshot = toBoardSnapshot(
      board,
      { type: 'O', matrix: [[1, 1], [1, 1]], x: 4, y: 0 },
      ['I', 'T', 'S', 'Z', 'O', 'J'],
    );

    expect(snapshot.cells).toHaveLength(ROWS * COLS);
    expect(snapshot.cells.at(-COLS)).toBe('L');
    expect(snapshot.cells.replaceAll('.', '')).toBe('L');
    expect(snapshot.active).toEqual({ type: 'O', cells: [[4, 0], [5, 0], [4, 1], [5, 1]] });
    expect(snapshot.next).toEqual(['I', 'T', 'S', 'Z', 'O']);
  });

  it('lee de vuelta las piezas fijas', () => {
    const board = emptyBoard();
    board[5]![3] = 'T';
    const parsed = parseBoardCells(toBoardSnapshot(board, null, []).cells);
    expect(parsed).toEqual(board);
  });

  it.each([null, '', 'x'.repeat(ROWS * COLS), '.'.repeat(10)])('rechaza un tablero inválido: %s', (cells) => {
    expect(parseBoardCells(cells)).toBeNull();
  });

  it('la clave cambia cuando se mueve la pieza', () => {
    const piece = { type: 'O' as const, matrix: [[1, 1], [1, 1]], x: 4, y: 0 };
    const a = boardSnapshotKey(toBoardSnapshot(emptyBoard(), piece, ['I']));
    const b = boardSnapshotKey(toBoardSnapshot(emptyBoard(), { ...piece, y: 1 }, ['I']));
    expect(a).not.toBe(b);
  });
});

describe('TetrisEngine', () => {
  it('arranca con las piezas fijas de un tablero guardado', () => {
    const board = emptyBoard();
    board[ROWS - 1]![2] = 'J';
    const engine = new TetrisEngine({ score: 500, lines: 3 }, board);
    expect(engine.board[ROWS - 1]![2]).toBe('J');
    expect(engine.stats).toMatchObject({ score: 500, lines: 3 });
  });

});
