// Pure game logic for Hue Grid: board, pieces, clearing rules, scoring.

export const GRID = 8;
/** A connected group of this many same-colored tiles clears... */
export const COLOR_MATCH = 7;
/** ...as long as this many of them were already on the board (a piece can't clear itself). */
export const MIN_EXISTING = 3;
export const MAX_COLORS = 6;

export type Cell = number | null; // color index or empty
export type Board = Cell[]; // row-major GRID*GRID
export type Point = [number, number]; // [row, col]

export interface Piece {
  id: string;
  cells: Point[];
  color: number;
  rows: number;
  cols: number;
}

export type Mode = 'endless' | 'timed' | 'daily';

// ---------- Random ----------

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function todayKey(d = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

// ---------- Shapes ----------

function parse(rows: string[]): Point[] {
  const pts: Point[] = [];
  rows.forEach((line, r) =>
    [...line].forEach((ch, c) => {
      if (ch === '#') pts.push([r, c]);
    }),
  );
  return pts;
}

interface ShapeDef {
  cells: Point[];
  /** 1 = easy/small, 3 = big/awkward */
  tier: 1 | 2 | 3;
}

const SHAPES: ShapeDef[] = [
  { tier: 1, cells: parse(['#']) },
  { tier: 1, cells: parse(['##']) },
  { tier: 1, cells: parse(['#', '#']) },
  { tier: 1, cells: parse(['###']) },
  { tier: 1, cells: parse(['#', '#', '#']) },
  { tier: 1, cells: parse(['##', '#.']) },
  { tier: 1, cells: parse(['##', '.#']) },
  { tier: 1, cells: parse(['#.', '##']) },
  { tier: 1, cells: parse(['.#', '##']) },
  { tier: 1, cells: parse(['##', '##']) },
  { tier: 2, cells: parse(['####']) },
  { tier: 2, cells: parse(['#', '#', '#', '#']) },
  { tier: 2, cells: parse(['###', '.#.']) },
  { tier: 2, cells: parse(['.#.', '###']) },
  { tier: 2, cells: parse(['#.', '##', '#.']) },
  { tier: 2, cells: parse(['.#', '##', '.#']) },
  { tier: 2, cells: parse(['##.', '.##']) },
  { tier: 2, cells: parse(['.##', '##.']) },
  { tier: 2, cells: parse(['#.', '##', '.#']) },
  { tier: 2, cells: parse(['.#', '##', '#.']) },
  { tier: 2, cells: parse(['#..', '###']) },
  { tier: 2, cells: parse(['###', '#..']) },
  { tier: 2, cells: parse(['#.', '#.', '##']) },
  { tier: 2, cells: parse(['##', '.#', '.#']) },
  { tier: 3, cells: parse(['#####']) },
  { tier: 3, cells: parse(['#', '#', '#', '#', '#']) },
  { tier: 3, cells: parse(['###', '#..', '#..']) },
  { tier: 3, cells: parse(['###', '..#', '..#']) },
  { tier: 3, cells: parse(['#..', '#..', '###']) },
  { tier: 3, cells: parse(['..#', '..#', '###']) },
  { tier: 3, cells: parse(['###', '###']) },
  { tier: 3, cells: parse(['##', '##', '##']) },
  { tier: 3, cells: parse(['###', '###', '###']) },
  { tier: 3, cells: parse(['#.#', '###']) },
];

// ---------- Difficulty ----------

export interface Difficulty {
  level: number;
  colors: number;
  tierWeights: [number, number, number];
}

export function difficultyFor(mode: Mode, score: number, elapsedSec = 0): Difficulty {
  let level: number;
  if (mode === 'timed') level = 1 + Math.floor(elapsedSec / 15);
  else if (mode === 'daily') level = 3;
  else level = 1 + Math.floor(score / 600);
  level = Math.min(level, 12);
  const colors = Math.min(MAX_COLORS, 3 + Math.ceil(level / 2)); // 4 → 6
  const t3 = Math.min(0.35, 0.04 * (level - 1));
  const t2 = Math.min(0.45, 0.25 + 0.03 * level);
  return { level, colors, tierWeights: [1 - t2 - t3, t2, t3] };
}

let pieceCounter = 0;

export function makePiece(rng: Rng, diff: Difficulty): Piece {
  const roll = rng();
  const [w1, w2] = diff.tierWeights;
  const tier = roll < w1 ? 1 : roll < w1 + w2 ? 2 : 3;
  const pool = SHAPES.filter((s) => s.tier === tier);
  const shape = pool[Math.floor(rng() * pool.length)];
  const color = Math.floor(rng() * diff.colors);
  const rows = Math.max(...shape.cells.map((p) => p[0])) + 1;
  const cols = Math.max(...shape.cells.map((p) => p[1])) + 1;
  return { id: `p${++pieceCounter}`, cells: shape.cells, color, rows, cols };
}

/** Three new pieces. If `fair`, retry a few times so at least one fits. */
export function makeTray(rng: Rng, diff: Difficulty, board: Board, fair: boolean): Piece[] {
  let tray: Piece[] = [];
  for (let attempt = 0; attempt < 12; attempt++) {
    tray = [makePiece(rng, diff), makePiece(rng, diff), makePiece(rng, diff)];
    if (!fair || tray.some((p) => fitsAnywhere(board, p))) break;
  }
  return tray;
}

// ---------- Board ----------

export const emptyBoard = (): Board => Array(GRID * GRID).fill(null);
export const idx = (r: number, c: number) => r * GRID + c;

export function canPlace(board: Board, piece: Piece, row: number, col: number): boolean {
  for (const [dr, dc] of piece.cells) {
    const r = row + dr;
    const c = col + dc;
    if (r < 0 || c < 0 || r >= GRID || c >= GRID) return false;
    if (board[idx(r, c)] !== null) return false;
  }
  return true;
}

export function fitsAnywhere(board: Board, piece: Piece): boolean {
  for (let r = 0; r <= GRID - piece.rows; r++)
    for (let c = 0; c <= GRID - piece.cols; c++) if (canPlace(board, piece, r, c)) return true;
  return false;
}

/** Daily puzzle: a scattered starting board that is the same for everyone. */
export function dailyBoard(rng: Rng, colors: number): Board {
  const b = emptyBoard();
  let placed = 0;
  while (placed < 14) {
    const i = Math.floor(rng() * GRID * GRID);
    if (b[i] !== null) continue;
    b[i] = Math.floor(rng() * colors);
    placed++;
  }
  // Avoid pre-cleared groups: reroll any cell that already forms a match.
  for (let i = 0; i < b.length; i++) {
    if (b[i] !== null && groupAt(b, i).length >= COLOR_MATCH) b[i] = (b[i]! + 1) % colors;
  }
  return b;
}

function groupAt(board: Board, start: number): number[] {
  const color = board[start];
  if (color === null) return [];
  const seen = new Set<number>([start]);
  const stack = [start];
  while (stack.length) {
    const i = stack.pop()!;
    const r = Math.floor(i / GRID);
    const c = i % GRID;
    const next: number[] = [];
    if (r > 0) next.push(i - GRID);
    if (r < GRID - 1) next.push(i + GRID);
    if (c > 0) next.push(i - 1);
    if (c < GRID - 1) next.push(i + 1);
    for (const n of next) {
      if (!seen.has(n) && board[n] === color) {
        seen.add(n);
        stack.push(n);
      }
    }
  }
  return [...seen];
}

export interface PlaceResult {
  board: Board;
  cleared: number[]; // cell indices that were cleared
  clearedColors: Record<number, number>; // index -> color it had (for the flash)
  lines: number;
  monoLines: number;
  colorGroups: number;
  points: number;
  combo: number;
  comboGrace: number;
}

/**
 * Place a piece, resolve clears, and score.
 * Combo: each placement that clears raises the combo by 1; the combo survives
 * up to 2 placements without a clear (grace), then resets.
 */
export function placePiece(
  board: Board,
  piece: Piece,
  row: number,
  col: number,
  combo: number,
  comboGrace: number,
): PlaceResult {
  const b = board.slice();
  for (const [dr, dc] of piece.cells) b[idx(row + dr, col + dc)] = piece.color;

  const marked = new Set<number>();
  let lines = 0;
  let monoLines = 0;

  for (let r = 0; r < GRID; r++) {
    const cells = Array.from({ length: GRID }, (_, c) => idx(r, c));
    if (cells.every((i) => b[i] !== null)) {
      lines++;
      if (cells.every((i) => b[i] === b[cells[0]])) monoLines++;
      cells.forEach((i) => marked.add(i));
    }
  }
  for (let c = 0; c < GRID; c++) {
    const cells = Array.from({ length: GRID }, (_, r) => idx(r, c));
    if (cells.every((i) => b[i] !== null)) {
      lines++;
      if (cells.every((i) => b[i] === b[cells[0]])) monoLines++;
      cells.forEach((i) => marked.add(i));
    }
  }

  // Color matches: only groups touching the placed piece, so old clusters
  // don't spontaneously pop.
  let colorGroups = 0;
  const own = new Set(piece.cells.map(([dr, dc]) => idx(row + dr, col + dc)));
  const checked = new Set<number>();
  for (const [dr, dc] of piece.cells) {
    const start = idx(row + dr, col + dc);
    if (checked.has(start)) continue;
    const group = groupAt(b, start);
    group.forEach((i) => checked.add(i));
    if (group.length >= COLOR_MATCH && group.filter((i) => !own.has(i)).length >= MIN_EXISTING) {
      colorGroups++;
      group.forEach((i) => marked.add(i));
    }
  }

  const cleared = [...marked];
  const clearedColors: Record<number, number> = {};
  for (const i of cleared) {
    clearedColors[i] = b[i]!;
    b[i] = null;
  }

  let points = piece.cells.length;
  let newCombo = combo;
  let newGrace = comboGrace;
  if (cleared.length > 0) {
    newCombo = combo + 1;
    newGrace = 2;
    const events = lines + colorGroups;
    let clearPts = cleared.length * 10 + (events > 1 ? (events - 1) * 40 : 0) + monoLines * 100;
    clearPts *= Math.min(newCombo, 10);
    points += clearPts;
  } else if (comboGrace > 0) {
    newGrace = comboGrace - 1;
  } else {
    newCombo = 0;
  }

  return {
    board: b,
    cleared,
    clearedColors,
    lines,
    monoLines,
    colorGroups,
    points,
    combo: newCombo,
    comboGrace: newGrace,
  };
}
