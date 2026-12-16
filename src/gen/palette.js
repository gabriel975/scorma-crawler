// Shared palette for every hand-drawn sprite. Each character in a sprite row maps to a color.
// '.' is transparent.
export const PALETTE = {
  '0': '#0e0c10', // outline
  '1': '#1f1d26', // near black
  '2': '#3b3a46', // dark grey
  '3': '#6b6a78', // grey
  '4': '#a4a3ae', // light grey
  '5': '#e6e4dc', // off white
  '6': '#f6b78d', // skin
  '7': '#c9875f', // skin shadow
  '8': '#3e2a4a', // dark plum (cloth)
  '9': '#6b4a7a', // plum
  a: '#5a3a24', // brown
  b: '#8c6239', // light brown
  c: '#c9a26a', // tan
  d: '#2b3f5c', // dark blue
  e: '#3f6fa8', // blue
  f: '#7fd0ff', // light blue / ice
  g: '#2c6b3a', // green
  h: '#58c45e', // light green
  i: '#b8ff7a', // acid green
  j: '#8c1f2e', // dark red
  k: '#e03b3b', // red
  l: '#ff8c5a', // orange
  m: '#ffd35a', // yellow / gold
  n: '#fff2b0', // pale yellow
  o: '#8f3fb0', // purple
  p: '#c98cff', // light purple
  q: '#ff6ad5', // pink
  r: '#4a3b2a', // dark wood
  s: '#2a2622', // dark rust/iron
  t: '#7c5a3c', // rust
  u: '#9fa7b3', // steel
  v: '#5c6470', // dark steel
  w: '#d8e0e8', // bright steel
  x: '#1a2b2b', // deep teal
  y: '#2f7f7a', // teal
  z: '#7fe3d8', // light teal
  '#': '#ffffff', // pure white (flashes)
  '@': '#0e0c10',
};

export function hex(c) {
  return parseInt(c.replace('#', ''), 16);
}
