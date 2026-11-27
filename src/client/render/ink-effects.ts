// An impression in two inks. Both renderers supply the contact point in their own SVG coordinates.
import { animate, done, svg } from './fx.ts';
import { PARTY_CARD_ENGRAVING, TILE_ENGRAVING } from './skins.ts';
import { THEME } from './theme.ts';
import { TIMING } from '../../session.ts';

const soot = THEME.ink;
const paper = '#fff1d2';
const vermilion = '#a33138';
const accents: Record<string, string> = {
  kick: vermilion, spring: vermilion, bomb: '#a1462f', trap: '#78523e',
  portal: '#644463', boost: '#9b6621', ice: '#466c82', shield: '#32586e', gift: '#976127',
  freeze: '#466c82', lasso: '#78523e',
};

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function print(layer: SVGGElement, d: string, fill: string, stroke = soot, width = 1.5) {
  return svg('path', { d, fill, stroke, 'stroke-width': width, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, layer);
}

// Dry-brush wedges with gaps in the ink. Ivory keylines keep them visible against the night sky.
function rays(layer: SVGGElement, count: number, accent: string) {
  for (let i = 0; i < count; i++) {
    const ray = svg('g', { transform: `rotate(${i * 360 / count + (i % 3) * 6})` }, layer);
    const end = 39 + (i * 7) % 19;
    print(ray, `M16 1 L${end} -4 L${end - 9} -.4 L${end + 4} -1 Z`, i % 3 ? soot : accent, paper, .9);
    print(ray, `M${end - 5} 3 l9 -2 -6 3z`, soot, paper, .5);
  }
}

function brokenSeal(half: SVGGElement, side: number) {
  const stamp = svg('g', { transform: `scale(${side} 1)` }, half);
  print(stamp, 'M-18 -21 L1 -22 -3 -7 2 -4 -3 5 0 8 -3 22 -19 21Z', vermilion, paper, 2);
  print(stamp, 'M-15 -17 L-5 -18 M-15 -16 V16 L-6 17 M-11 -10 V9 M-7 -12 V-4 L-12 1 M-6 5 V12', 'none', paper, 1.7);
}

/** Contact flash, split trap seal, blast, or the engraving of the tile just triggered. */
export async function inkEffect(layer: SVGGElement, at: [number, number] | (() => [number, number]), kind: string, rippleOnly = false) {
  const accent = accents[kind] ?? vermilion;
  const root = svg('g', { 'data-ink-effect': kind, 'aria-hidden': 'true', 'pointer-events': 'none' }, layer);
  // The atlas stretches independently in x and y. Keep the printing round and legible on portrait phones.
  const ctm = layer.getScreenCTM();
  const width = layer.ownerSVGElement?.clientWidth ?? 780;
  const factor = Math.min(2.65, Math.max(1, width / 555)) * (rippleOnly ? .8 : 1);
  const size = svg('g', { transform: `scale(${factor / (Math.abs(ctm?.a ?? 1) || 1)} ${factor / (Math.abs(ctm?.d ?? 1) || 1)})` }, root);
  const marks = svg('g', {}, size);
  const stamp = svg('g', {}, size);
  let halves: [SVGGElement, SVGGElement] | undefined;
  const inward = kind === 'spring' || kind === 'trap';
  if (kind === 'kick') {
    rays(marks, 10, accent);
    print(stamp, 'M-40 20 L-7 -6 -13 -1 29 -27 9 -8 35 -21 -4 9 1 2Z', soot, paper, 2);
    print(stamp, 'M-27 22 L8 -3 1 6 22 -5 -13 20 -9 14Z', accent, paper, 1.2);
  } else if (kind === 'spring') {
    rays(marks, 8, soot);
    halves = [svg('g', {}, stamp), svg('g', {}, stamp)];
    brokenSeal(halves[0], 1);
    brokenSeal(halves[1], -1);
  } else if (kind === 'bomb') {
    rays(marks, 14, accent);
    print(stamp, 'M-38 12 L-19 1 -32 -19 -12 -13 -16 -34 0 -16 14 -36 12 -12 37 -22 23 -2 40 5 15 9 20 26 0 15 -20 31 -13 11Z', soot, paper, 2);
    print(stamp, 'M-18 5 L-8 -2 -12 -15 0 -6 9 -19 6 -5 22 -9 11 1 20 6 4 7 -7 15 -5 6Z', accent, paper);
  } else {
    if (kind === 'trap' || kind === 'portal') {
      const swirl = svg('g', { transform: 'scale(1 .54)' }, marks);
      print(swirl, 'M-39 -3 C-34 -28 17 -34 35 -13 C9 -28 -24 -19 -30 -6Z M38 0 C42 21 -6 38 -31 20 C-5 30 25 18 30 5Z M-22 0 C-18 -14 9 -18 19 -5 C1 -13 -9 -8 -13 0Z', accent, paper, 1.4);
    } else {
      for (const radius of [25, 31]) {
        svg('ellipse', { rx: radius, ry: radius * .47, fill: 'none', stroke: paper, 'stroke-width': 3.2 }, marks);
        svg('ellipse', { rx: radius, ry: radius * .47, fill: 'none', stroke: accent, 'stroke-width': 1.8, 'stroke-dasharray': '31 3 6 2' }, marks);
      }
    }
    if (!rippleOnly) {
      print(stamp, 'M-16 -20 L12 -20 18 -15 17 14 12 19 -16 18 -19 13 -19 -15Z', accent, paper, 2);
      print(stamp, 'M-14 -15 L10 -16 M14 -12 V11 L10 15 -12 14', 'none', paper, .85);
      const symbol = TILE_ENGRAVING[kind] ?? PARTY_CARD_ENGRAVING[kind] ?? TILE_ENGRAVING.trap;
      print(stamp, symbol, 'none', paper, 2.2);
    }
  }

  function impress(t: number) {
    const [x, y] = typeof at === 'function' ? at() : at;
    root.setAttribute('transform', `translate(${x} ${y})`);
    const strike = 1 - (1 - Math.min(1, t * 6)) ** 3;
    const release = Math.max(0, (t - .44) / .56);
    const spread = inward ? 1.35 - strike * .45 + release * .12 : .48 + strike * .52 + release * .28;
    marks.setAttribute('transform', `scale(${spread})`);
    marks.setAttribute('opacity', String(1 - release));
    const lift = kind === 'kick' || kind === 'bomb' ? -5 : -15 - 8 * release;
    stamp.setAttribute('transform', `translate(0 ${lift}) rotate(-8) scale(${.68 + strike * .32})`);
    if (halves) {
      const split = 2 + strike * 5 + release * 13;
      halves[0].setAttribute('transform', `translate(${-split} ${-split / 3}) rotate(${-split})`);
      halves[1].setAttribute('transform', `translate(${split} ${split / 3}) rotate(${split})`);
    }
    root.setAttribute('opacity', String(Math.min(1, (1 - t) * 3)));
  }

  try {
    if (reducedMotion()) {
      impress(.44);
      await done(animate(root, { opacity: [1, 0], duration: rippleOnly ? 300 : 500, ease: 'inQuad' }));
    } else {
      const progress = { t: 0 };
      impress(0);
      await done(animate(progress, { t: 1, duration: rippleOnly ? 420 : TIMING.impact, ease: 'linear', onUpdate: () => impress(progress.t) }));
    }
  } finally {
    root.remove();
  }
}
