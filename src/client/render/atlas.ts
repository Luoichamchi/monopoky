// Display coordinates in the illustrated Hắc Ấn plate (1554 × 1012 pixels).
// The board is foreshortened. Each arm is calibrated independently to its printed tiles.
import { GATE, STABLE, absOf, startOf } from '../../core/board.ts';
import { HOME_CELLS, TRACK_CELLS } from './layout.ts';
import { svg } from './fx.ts';
import { TILE_ENGRAVING, TILE_SKIN } from './skins.ts';

type Point = [number, number];
const point = (x: number, y: number): Point => [x / 2, y / 2];
export const ENAMEL = ['#be4249', '#458ed1', '#50ad7a', '#e9a444'];
const horizontal = [180, 260, 339, 416, 494, 572, 648, 724, 801, 877, 954, 1031, 1109, 1187, 1267];
const upperLane = [249, 287, 326, 365, 405, 446, 487];
const lowerLane = [581, 629, 677, 729, 782, 835, 891];

function tilePoint([col, row]: Point): Point {
  // Rotate the logical board so Sakura enters from below, Sora from the left.
  const x = row, y = 14 - col;
  if (y === 7) return point(horizontal[x], 536);
  if (x === 7) {
    return y < 7 ? point(710 + 1.7 * y, upperLane[y]) : point(724 + 2.7 * (y - 8), lowerLane[y - 8]);
  }
  if (y === 6 || y === 8) {
    const shift = (x < 7 ? -1 : 1) * (y === 8 ? 7 : -3);
    return point(horizontal[x] + shift, y === 6 ? 502 : 584);
  }
  if (y < 6) return point(x === 6 ? 640 + .6 * y : 781 + 2.5 * y, [251, 292, 332, 373, 416, 459][y]);
  return point(x === 6 ? 642 + .8 * (y - 9) : 808 + 4.8 * (y - 9), [636, 687, 739, 791, 844, 896][y - 9]);
}

export const trackPoint = (abs: number): Point => tilePoint(TRACK_CELLS[abs]);
const yards = [
  { cx: 354, cy: 742, dx: 87, dy: 55 },
  { cx: 395, cy: 343, dx: 73, dy: 43 },
  { cx: 1036, cy: 343, dx: 74, dy: 43 },
  { cx: 1114, cy: 742, dx: 87, dy: 55 },
];

export function horsePoint(seat: number, pos: number, slot: number): Point {
  if (pos !== STABLE) return pos > GATE ? tilePoint(HOME_CELLS[seat][pos - GATE - 1]) : trackPoint(absOf(seat, pos));
  const { cx, cy, dx, dy } = yards[seat];
  return point(cx + (slot % 2 ? dx : -dx), cy + (slot >= 2 ? dy : -dy));
}

export function drawAtlas(root: SVGSVGElement, seats: number[], tiles: Record<number, string>) {
  svg('image', { href: '/art/hac-an/board.webp', x: 0, y: 0, width: 777, height: 506 }, root);
  const stables = yards.map(({ cx, cy, dx, dy }, seat) => {
    const g = svg('g', { class: seats.includes(seat) ? 'stable' : 'stable unused' }, root);
    svg('ellipse', { cx: cx / 2, cy: cy / 2, rx: dx, ry: dy, fill: 'transparent' }, g);
    return g;
  });
  const cells = TRACK_CELLS.map((_, abs) => {
    const [x, y] = trackPoint(abs);
    const cell = svg('rect', { x: x - 16, y: y - 8, width: 32, height: 16, rx: 2, class: 'track-tint' }, root);
    const kind = tiles[abs];
    const seat = ENAMEL.findIndex((_, i) => startOf(i) === abs);
    if (kind) {
      const g = svg('g', { transform: `translate(${x} ${y}) scale(.82)` }, root);
      svg('ellipse', { rx: 13, ry: 10, fill: '#29272a', stroke: TILE_SKIN[kind].color }, g);
      svg('path', { d: TILE_ENGRAVING[kind], fill: 'none', stroke: TILE_SKIN[kind].color, 'stroke-width': 2, 'stroke-linecap': 'round' }, g);
    } else if (seat !== -1) {
      svg('path', { d: 'M0-6 2-2 7-2 3 1 4 6 0 3-4 6-3 1-7-2-2-2Z', fill: ENAMEL[seat], transform: `translate(${x} ${y})` }, root);
    }
    return cell;
  });
  return { cells, stables };
}
