import {
  CHAOS_MAX_HOLES,
  CHAOS_MIN_HOLES,
  COLS,
  GRAVITY_PLUS_FACTOR,
  PREVIEW_SIZE,
  ROWS,
  TetrisEngine,
  chaosRowsForHeight,
  gravityInterval,
  type Cell,
} from './TetrisEngine';

describe('TetrisEngine', () => {
  it('reduce el intervalo de caída usando la fórmula por nivel', () => {
    expect(gravityInterval(0)).toBe(725);
    expect(gravityInterval(1)).toBe(617.25);
    expect(gravityInterval(2)).toBeCloseTo(525.8125);
  });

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
    engine.advance(2000); // nivel 0: una fila cada 725 ms
    expect(engine.current!.y).toBe(start + 2);
  });
});

/** Motor con una pieza O en el centro y un azar fijo. */
function engineWithO(random = 0.5): TetrisEngine {
  const engine = new TetrisEngine();
  engine.random = () => random;
  engine.current = { type: 'O', matrix: [[1, 1], [1, 1]], x: 4, y: 0 };
  return engine;
}

/** Llena las filas inferiores del tablero (sin completar líneas: deja la columna 9 vacía). */
function fillRows(engine: TetrisEngine, rows: number): void {
  for (let y = ROWS - rows; y < ROWS; y++) {
    for (let x = 0; x < COLS - 1; x++) engine.board[y]![x] = 'L';
  }
}

const filledCells = (row: Cell[]) => row.filter((cell) => cell !== null).length;

describe('TetrisEngine: poderes', () => {
  it('distinguishes immediate powers from powers resolved after locking', () => {
    const engine = engineWithO();

    expect(engine.applyPower('push')).toBe(false);
    expect(engine.applyPower('gravity-plus')).toBe(true);
    expect(engine.takeResolvedPowers()).toEqual([]);

    engine.hardDrop();

    expect(engine.takeResolvedPowers()).toEqual(['gravity-plus']);
    expect(engine.takeResolvedPowers()).toEqual([]);
  });

  it('Push mueve la pieza que cae hasta el borde izquierdo o derecho', () => {
    const left = engineWithO(0.1);
    left.applyPower('push');
    expect(left.current!.x).toBe(0);

    const right = engineWithO(0.9);
    right.applyPower('push');
    expect(right.current!.x).toBe(COLS - 2);
  });

  it('Shuffle revuelve las 5 próximas piezas sin cambiar cuáles son', () => {
    const engine = new TetrisEngine();
    let call = 0;
    engine.random = () => [0.1, 0.9, 0.3, 0.7, 0.5][call++ % 5]!;
    const before = engine.nextPieces;

    engine.applyPower('shuffle');

    const after = engine.nextPieces;
    expect([...after].sort()).toEqual([...before].sort());
    expect(after).toHaveLength(PREVIEW_SIZE);
  });

  it('los poderes de después de fijar esperan a que se fije la pieza, uno por pieza', () => {
    const engine = engineWithO();
    engine.applyPower('gravity-plus');
    engine.applyPower('gravity-minus');
    expect(engine.pendingPowerCount).toBe(2);
    expect(engine.speedFactor).toBe(1);

    engine.hardDrop(); // fija la pieza actual → se aplica Gravity +
    expect(engine.pendingPowerCount).toBe(1);
    expect(engine.speedFactor).toBe(GRAVITY_PLUS_FACTOR);
    expect(engine.dropsBlocked).toBe(false);

    // La pieza rápida cae y se fija → se aplica Gravity - a la siguiente.
    while (engine.pendingPowerCount > 0) engine.advance(50);
    expect(engine.pendingPowerCount).toBe(0);
    expect(engine.dropsBlocked).toBe(true);
    expect(engine.speedFactor).toBe(1);
  });

  it('Gravity - desactiva el soft drop y el hard drop de la siguiente pieza', () => {
    const engine = engineWithO();
    engine.applyPower('gravity-minus');
    engine.hardDrop();

    const y = engine.current!.y;
    engine.softDrop();
    engine.hardDrop();
    expect(engine.current!.y).toBe(y);
  });

  it('Gravity + hace caer la siguiente pieza 5 veces más rápido', () => {
    const engine = engineWithO();
    engine.applyPower('gravity-plus');
    engine.hardDrop();

    const y = engine.current!.y;
    engine.advance(800); // nivel 0: normalmente 1 fila cada 725 ms
    expect(engine.current!.y - y).toBe(5);
  });

  it('Block pone una pieza al azar directo sobre la pila al fijar la pieza actual', () => {
    const engine = engineWithO(0);
    fillRows(engine, 2);
    const before = engine.board.flat().filter((cell) => cell !== null).length;

    engine.applyPower('block');
    engine.hardDrop(); // la O (4) + la pieza del Block (4)

    const after = engine.board.flat().filter((cell) => cell !== null).length;
    expect(after - before).toBe(8);
    expect(engine.isOver).toBe(false);
  });

  it('Block no elimina la línea que completa: se elimina cuando el jugador completa otra', () => {
    const engine = new TetrisEngine();
    // Fila inferior llena salvo las columnas 0-3, que llenará la I horizontal del Block.
    for (let x = 4; x < COLS; x++) engine.board[ROWS - 1]![x] = 'L';
    // El Block saca una I (primer tipo), sin rotar, en la primera columna posible.
    engine.random = () => 0;
    engine.current = { type: 'O', matrix: [[1, 1], [1, 1]], x: 8, y: 0 };
    engine.applyPower('block');
    engine.hardDrop();
    expect(engine.board[ROWS - 1]!.every((cell) => cell !== null)).toBe(true);
    expect(engine.stats.lines).toBe(0);

    // El jugador completa otra línea: se eliminan las dos.
    const second = ROWS - 4; // fila libre sobre la O
    for (let x = 0; x < COLS - 2; x++) engine.board[second]![x] = 'T';
    engine.current = { type: 'O', matrix: [[1, 1], [1, 1]], x: 8, y: second - 1 };
    engine.hardDrop();
    expect(engine.stats.lines).toBe(2);
  });

  it('Block hace perder si la pieza no cabe', () => {
    const engine = engineWithO();
    fillRows(engine, ROWS - 2);
    engine.applyPower('block');
    engine.hardDrop();
    expect(engine.isOver).toBe(true);
  });

  it.each([
    [0, 3],
    [5, 3],
    [6, 2],
    [10, 2],
    [11, 1],
    [18, 1],
  ])('Chaos: con la pila de %i filas agrega %i', (height, rows) => {
    expect(chaosRowsForHeight(height)).toBe(rows);
  });

  it('Chaos agrega filas con 2 a 4 huecos encima de la pila', () => {
    const engine = new TetrisEngine();
    let call = 0;
    engine.random = () => [0.2, 0.6, 0.95][call++ % 3]!;
    fillRows(engine, 6); // altura 6 → 2 filas
    engine.current = { type: 'O', matrix: [[1, 1], [1, 1]], x: 0, y: 0 };
    engine.applyPower('chaos');
    engine.pushToWall(1);
    engine.hardDrop(); // la O cae a la columna 9-10? (borde derecho) sobre la pila

    const height = engine.stackHeight();
    expect(height).toBeGreaterThanOrEqual(8);
    const chaosRows = engine.board.slice(ROWS - height, ROWS - height + 2);
    for (const row of chaosRows) {
      const holes = COLS - filledCells(row);
      expect(holes).toBeGreaterThanOrEqual(CHAOS_MIN_HOLES);
      expect(holes).toBeLessThanOrEqual(CHAOS_MAX_HOLES);
    }
  });

  it('Chaos hace perder si las filas se salen del tablero', () => {
    const engine = engineWithO();
    fillRows(engine, ROWS - 3); // altura 17 → 1 fila, pero la O llena las de arriba
    engine.current = { type: 'O', matrix: [[1, 1], [1, 1]], x: 0, y: 0 };
    engine.applyPower('chaos');
    engine.hardDrop();
    expect(engine.isOver).toBe(true);
  });
});

