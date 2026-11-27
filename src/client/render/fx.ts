// Anime-style effects built on anime.js. All functions return promises so the event player can sequence them.
import { animate, createTimeline, stagger, utils } from 'animejs';
import { THEME } from './theme.ts';

const NS = 'http://www.w3.org/2000/svg';
export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K, attrs: Record<string, string | number> = {}, parent?: Element, text?: string,
): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  if (text !== undefined) e.textContent = text;
  parent?.appendChild(e);
  return e;
}

const done = (a: { then: (cb: () => void) => unknown }) => new Promise<void>(r => a.then(() => r()));
const remove = (e: Element) => () => e.remove();

/** Icon pops above a square (tiles, cards). */
export function iconPop(layer: SVGGElement, x: number, y: number, icon: string, glow: string) {
  const g = svg('g', { transform: `translate(${x} ${y})` }, layer);
  const halo = svg('circle', { r: 22, fill: glow, opacity: 0.85, stroke: THEME.ink, 'stroke-width': 3 }, g);
  const t = svg('text', { 'font-size': 26, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, g, icon);
  utils.set([halo, t], { scale: 0 });
  return done(
    createTimeline({ onComplete: remove(g) })
      .add([halo, t], { scale: 1.3, translateY: -34, duration: 300, ease: 'outBack(2.5)' })
      .add([halo, t], { scale: 0, opacity: 0, duration: 220, ease: 'inBack' }, '+=180'),
  );
}

/** Full-screen confetti (HTML layer). */
export function confetti(host: HTMLElement, colors: string[]) {
  const pieces = Array.from({ length: 90 }, (_, i) => {
    const d = document.createElement('i');
    d.className = 'confetti';
    d.style.background = colors[i % colors.length];
    d.style.left = `${utils.random(0, 100)}%`;
    host.appendChild(d);
    return d;
  });
  utils.set(pieces, { y: () => utils.random(-260, -40) });
  return done(
    animate(pieces, {
      y: window.innerHeight + 60,
      x: () => utils.random(-120, 120),
      rotate: () => utils.random(-720, 720),
      duration: () => utils.random(1800, 3200),
      delay: stagger(15),
      ease: 'inQuad',
      onComplete: () => pieces.forEach(p => p.remove()),
    }),
  );
}

/** Anime "cut-in" banner sliding across the screen. */
export { animate, createTimeline, done, stagger, utils };
