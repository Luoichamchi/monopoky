import { drawAtlas, ENAMEL, horsePoint, trackPoint } from './atlas.ts';

export const atlasArt = {
  viewBox: '0 0 777 506',
  draw: drawAtlas,
  horse: horsePoint,
  square: trackPoint,
  color: (seat: number) => ENAMEL[seat],
  sprite: (seat: number) => ({
    href: `/art/hac-an/horse-${seat}.webp`, x: -23, y: -43, width: 46, height: 48,
  }),
};
export type BoardArt = typeof atlasArt;
