import type { PieceMatrix, PieceType } from '../logic/piece-data';

export interface ActivePiece {
  type: PieceType;
  matrix: PieceMatrix;
  x: number;
  y: number;
}

function rotateClockwise(matrix: PieceMatrix): PieceMatrix {
  const size = matrix.length;
  return matrix.map((row, y) => row.map((_, x) => matrix[size - 1 - x]![y]!));
}

function rotateCounterClockwise(matrix: PieceMatrix): PieceMatrix {
  const size = matrix.length;
  return matrix.map((row, y) => row.map((_, x) => matrix[x]![size - 1 - y]!));
}

export function rotateActivePiece(
  piece: ActivePiece,
  direction: 1 | -1,
  fits: (matrix: PieceMatrix, x: number, y: number) => boolean,
): boolean {
  if (piece.type === 'O') return false;

  const rotated =
    direction === 1 ? rotateClockwise(piece.matrix) : rotateCounterClockwise(piece.matrix);

  for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1]] as const) {
    if (!fits(rotated, piece.x + dx, piece.y + dy)) continue;
    piece.matrix = rotated;
    piece.x += dx;
    piece.y += dy;
    return true;
  }

  return false;
}
