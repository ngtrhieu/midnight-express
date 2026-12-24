// The carriage's drawing-board: every shared dimension, in metres.
// x: right, y: up, z: towards the rear. The train travels towards -z.
export const HALF_W = 1.6, HALF_L = 6.5, BAY = 2.2, BAYS = [-4.4, -2.2, 0, 2.2, 4.4];
export const WALL_TOP = 2.32, SPRING = 2.42, RISE = 0.53, CEIL_A = 1.5;
export const WIN = { half: 0.7, sill: 0.88, transom: 1.72, spring: 1.78, rise: 0.26 };
export const arch = (x) => WIN.spring + WIN.rise * Math.sqrt(Math.max(0, 1 - (x / WIN.half) ** 2));
export const ceilY = (x) => SPRING + RISE * Math.sqrt(Math.max(0, 1 - (x / CEIL_A) ** 2));
export const TABLE = { y: 0.752, x0: -0.46, x1: 0.5, z: 0.36 };
export const chunkOf = (z) => Math.max(0, Math.min(6, Math.floor((z + 7.7) / 2.2)));

// Regions of the painted paper, in widths of the sheet (x, y, w, h), y down. The sheet is twice as tall as it is wide.
export const PAPER = {
  page0: [0, 0, 0.25, 0.375], page1: [0.25, 0, 0.25, 0.375], ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => ['page' + (i + 2), [(i % 4) * 0.25, 1 + Math.floor(i / 4) * 0.375, 0.25, 0.375]])), letterA: [0.5, 0, 0.25, 0.375], letterB: [0.75, 0, 0.25, 0.375],
  chart: [0, 0.375, 0.5, 0.375], watch: [0.5, 0.375, 0.1875, 0.1875], clock: [0.6875, 0.375, 0.1875, 0.1875],
  envelope: [0.5, 0.5625, 0.25, 0.1875], menu: [0.75, 0.5625, 0.25, 0.1875],
  ticket: [0, 0.75, 0.25, 0.125], blank: [0.26, 0.76, 0.05, 0.05], spine: [0.375, 0.75, 0.125, 0.125],
  cards: [0, 1.75, 1, 0.25], sheet: [0, 0.875, 0.25, 0.125], compass: [0.25, 0.875, 0.125, 0.125], label: [0.375, 0.875, 0.125, 0.125],
};
export const paperUV = (cell) => { const [x, y, w, h] = PAPER[cell]; return (u, v) => [x + w * (0.004 + u * 0.992), (y + h * (0.004 + v * 0.992)) / 2]; };
/** Card faces, eighteen to a row, suit by suit; after them comes the back that they all share. */
export const cardUV = (i) => { const [x, y, w, h] = PAPER.cards, c = i % 18, r = Math.floor(i / 18); return (u, v) => [x + (w * (c + 0.02 + u * 0.96)) / 18, (y + (h * (r + 0.02 + v * 0.96)) / 3) / 2]; };
/** The patience table, measured from the middle of its mat: columns, rows, and the size of a card. */
export const MAT = { x: -0.16, z: 0.02, turn: 0.04, w: 0.4, d: 0.44, top: 0.0024, pitch: 0.05, row: -0.155, col: -0.08, end: 0.17, card: [0.043, 0.062] };
