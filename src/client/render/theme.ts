// Visual theme. Swap this file (or add another theme) to restyle the whole game.
export const THEME = {
  ink: '#211e1b', // anime cel outline
  paper: '#fffaf3',
  seats: [
    { name: 'Sakura', main: '#b53843', light: '#efc6ba', dark: '#812735' },
    { name: 'Sora', main: '#326493', light: '#d7e5ec', dark: '#23476d' },
    { name: 'Midori', main: '#37745d', light: '#d1e4d5', dark: '#27543e' },
    { name: 'Hikari', main: '#ad7522', light: '#f1dfae', dark: '#77501e' },
  ],
  horseGlyph: '♞',
};
export const seatColor = (seat: number) => THEME.seats[seat];
