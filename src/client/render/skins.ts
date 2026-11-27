// Per-variant visuals for special tiles and cards. Names/descriptions live with the rules in core/variants.
export const TILE_SKIN: Record<string, { icon: string; color: string }> = {
  boost: { icon: '⚡', color: '#ffe14d' },
  trap: { icon: '🕳️', color: '#b08968' },
  portal: { icon: '🌀', color: '#b28dff' },
  gift: { icon: '🎁', color: '#ff8fc7' },
  shield: { icon: '🛡️', color: '#7fd8ff' },
  ice: { icon: '❄️', color: '#bdf0ff' },
  bomb: { icon: '💣', color: '#ff7a59' },
};

/** Engraved symbols on the 2D board, centered on a 24-unit tile. */
export const TILE_ENGRAVING: Record<string, string> = {
  boost: 'M2 -10L-7 1h6l-2 9 10-13H1z',
  trap: 'M-9 0q9-6 18 0q-9 7-18 0zm3 5q6 4 12 0 M-1 -8v5m-3-2 3 3 3-3',
  portal: 'M8 2c-1 9-17 9-17-2 0-9 16-11 17-2 1 7-11 9-12 2 0-4 6-5 7-1',
  gift: 'M-7 0h14v8H-7z M-9-4H9v4H-9z M0-4v12 M0-4c-11 0-7-10-3-5zm0 0c11 0 7-10 3-5z',
  shield: 'M0-9l8 3v5q0 6-8 10-8-4-8-10v-5z M-3 0l2 3 5-6',
  ice: 'M0-9V9 M-8-5 8 5 M-8 5 8-5 M-3-7l3 3 3-3 M-3 7l3-3 3 3',
  bomb: 'M3-5a7 7 0 1 1-4-1l1-3 4 1z M4-8q1-5 5-2 M-5 0l2-2',
};

export const PARTY_CARD_ENGRAVING: Record<string, string> = {
  reroll: 'M-8-4 0-9 8-4 8 5 0 10-8 5Z M-8-4 0 1 8-4 M0 1V10 M-4 2h.5m9 0h.5M0-4h.5',
  freeze: TILE_ENGRAVING.ice,
  shield: TILE_ENGRAVING.shield,
  lasso: 'M2-1C-7 2-11-5-5-8S9-6 8 0 0 5-2 2 3-2 6 2 3 9-5 9',
};

export function engraving(path: string) {
  return `<svg aria-hidden="true" class="ui-icon engraving" viewBox="-12 -12 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
}

/** Duel cards: placeholder art = a big emoji (to be replaced by illustrations in the card window). */
export const DUEL_SKIN: Record<string, string> = {
  phakhien: '🔨', tichluc: '🏇', giaitru: '✨', morong: '🔭', ne: '💨',
  hoandoi: '🔄', xichchan: '⛓️', songma: '🐎', dobay: '🔍', phandon: '🪞',
  bangphong: '🧊', daykeo: '🪢', luine: '↩️', dolai: '🎲', hapthu: '🧲',
  cuopbai: '🃏', gioxo: '🌬️', hothuan: '🛡️', giap: '⛑️', batlui: '💫',
  dotkich: '⚡', locxoay: '🌪️', xuatchuong: '🚪', miennhiem: '💠', hoagiai: '☯️',
  doatvi: '👑', phongan: '🔒', dichchuyen: '🌌', xungphong: '🚀', chiemdoat: '🪄',
  bhoandoi: '🔀', blienket: '🔗', bdoathon: '👻', bhoden: '🕳️', bbanggioi: '❄️', bdaochieu: '🔃',
  l1: '⏳', l2: '♾️', l3: '🌩️', l4: '🏵️', l5: '🌠', l6: '☄️',
};

/** Card frame tint per kind (rulebook: Cản / Buff / Phản / Bẫy / Huyền thoại). */
export const KIND_COLOR: Record<string, string> = { hex: '#e0697a', buff: '#5fc9a8', react: '#7fa8ff', trap: '#b58cff', legend: '#f2c14e' };
export const KIND_LABEL: Record<string, string> = { hex: 'Cản', buff: 'Buff', react: 'Phản', trap: 'Bẫy', legend: 'Huyền thoại' };

/** Little status badges over a horse (duel mode). */
export const STATUS_ICON: Record<string, string> = { ice: '❄️', rev: '🔃', chain: '⛓️', guard: '🛡️', armor: '⛑️', immune: '💠' };
