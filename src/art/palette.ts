// The single shared palette. Every sprite and tile is authored as a grid of
// these one-character keys, so nothing can drift off-palette.

/** Name colour per hero look; its length is the number of looks on offer. */
export const HERO_COLORS = ['#5aa2ff', '#ff6a5a', '#6fd36a', '#f2c84b', '#ff7fc0'];

export const PALETTE_HEX: Record<string, string> = {
  // neutrals
  K: '#000000', // true black (void only)
  '0': '#1b1424', // outline
  '1': '#2d2838', // darkest rock
  '2': '#45405a', // dark slate
  '3': '#6e6c84', // grey
  '4': '#a3a6b8', // light grey
  '5': '#e4e9ee', // near white
  w: '#ffffff', // pure white (glints, digits)
  // greens
  g: '#173d2a', // deepest green
  G: '#2c6340', // dark green
  j: '#4a8a3c', // grass shade
  h: '#5a9a42', // grass base
  H: '#86bf4e', // light green
  y: '#c6e066', // yellow-green highlight
  // browns and skin
  b: '#3a2317', // dark brown
  B: '#6a4028', // brown
  e: '#9a6c40', // dirt shade
  d: '#b0804c', // dirt / wood
  D: '#dab274', // light tan
  S: '#c9855f', // skin shadow / terracotta
  s: '#f2bd92', // skin
  // Additional pairs for hero skin and its shadow.
  'À': '#ffdfc6', 'Á': '#e9a582',
  'Â': '#cf8a62', 'Ã': '#9c5542',
  'Ä': '#99583e', 'Å': '#663632',
  'Æ': '#693c34', 'Ç': '#432333',
  'è': '#fff2dc', // warm cream
  'é': '#b76d50', // sunlight on deep skin
  // warm
  r: '#7c1d2e', // dark red
  R: '#cf3438', // red
  o: '#ec7a26', // orange
  a: '#c0862a', // amber (gold shadow)
  O: '#f8cb3a', // gold / yellow
  Y: '#fff3a8', // pale yellow
  // cool
  n: '#1d2a5e', // navy
  u: '#2f5fc0', // blue
  U: '#5fa9ec', // light blue
  c: '#b0e8f6', // ice
  p: '#46285f', // dark purple
  P: '#8a4cb4', // purple
  m: '#b8407e', // pink shade
  k: '#f06fb0', // pink
  q: '#ffc4de', // pale pink
  // Whispering Woods: translucent jelly, from skylight to the cool lower edge
  '+': '#baffec',
  '*': '#56f0e4',
  '~': '#24c4d0',
  '=': '#167fa7',
  '-': '#234871',
  '%': '#c687fc', // lavender
  '&': '#7443bb', // violet
  // Sun on fur, warm leather and the blue-grey shade of a hood or steel
  '!': '#ffdf9a',
  ':': '#c86743',
  ';': '#8c4040',
  '^': '#534973',
  '@': '#302947',
  '#': '#696398',
  '/': '#b0c7df',
  '<': '#6985a6',
  '>': '#3b506e',
  '?': '#ff5b55', // vermilion glaze on hearts, red keys and enemy fletching
  '|': '#ff9781', // coral highlight
  // cave floor
  v: '#413846', // cave floor shade
  V: '#4f4553', // cave floor base
  x: '#5d5261', // cave floor light
  // map 2: swamp
  M: '#3d3a28', // mud
  N: '#2f2c20', // mud shade
  L: '#514c30', // mud light
  W: '#3c5c3e', // shallow mire
  X: '#2e4a34', // mire shade
  Z: '#5c8048', // scum, lily pads, ripples
  Q: '#132528', // deep swamp water
  i: '#1d373a', // deep water ripple
  // map 2: temple
  F: '#56645b', // flagstone
  f: '#465149', // flagstone shade
  I: '#69786c', // flagstone light
  C: '#232e2b', // temple wall top
  A: '#8a9a8a', // dressed stone highlight
  J: '#1c4652', // flood water
  l: '#2e6876', // flood water light
  // map 3: graveyard
  t: '#4d5942', // sod: thin withered grass
  z: '#70744f', // sod light: dry blades
  // map 3: crypt
  '6': '#20283a', // crypt wall top
  '7': '#364258', // paving shade
  '8': '#47556d', // paving
  '9': '#5c6b86', // paving light
  E: '#8c9bb6', // cold stone highlight
  T: '#c3a8f0', // pale violet: curses and soul-fire
  // map 4: the pass
  'È': '#5b5d68', // scree
  'É': '#494b56', // scree shade
  'Ê': '#757781', // scree light
  // map 4: the fortress
  'Ì': '#2b2521', // fortress wall top
  'Í': '#4c4239', // flagstone shade
  'Î': '#605448', // flagstone
  'Ï': '#786a5b', // flagstone light
  'Ð': '#a59279', // warm stone highlight
  // the Sunken Bell: the sea
  'ê': '#4aa3a8', // shallow sea over sand, and the light on the sound
  // map 5: the waste
  'Ò': '#e0cf9c', // grit: pale scoured sand
  'Ó': '#c9b47e', // grit shade
  'Ô': '#f2e7bf', // grit light
  'Õ': '#c69f55', // dune crest: sand fused hard
  'Ö': '#a8833f', // dune crest shade
  'Ù': '#4d6630', // fused glass, dark
  'Ú': '#8ea23e', // fused glass: green-gold
  'Û': '#d2e09a', // fused glass, light
  'Ü': '#8fe3d2', // aqua: the sky in the glass
  // map 5: the mausoleum
  'à': '#23242d', // polished black stone
  'á': '#181920', // black stone shade
  'â': '#353846', // black stone light: the polish
  'ã': '#6b5626', // old gold: inlaid lines
  'ò': '#55708a', // mirror silver, dark
  'ó': '#94b2c6', // mirror silver
  'ô': '#d2e6ef', // mirror silver, light
};

export type Rgba = readonly [number, number, number, number];

export const PALETTE: Record<string, Rgba> = (() => {
  const out: Record<string, Rgba> = { '.': [0, 0, 0, 0] };
  for (const [k, hex] of Object.entries(PALETTE_HEX)) {
    out[k] = [
      parseInt(hex.slice(1, 3), 16),
      parseInt(hex.slice(3, 5), 16),
      parseInt(hex.slice(5, 7), 16),
      255,
    ];
  }
  return out;
})();
