// Emberfall Tactics — static data: terrain, unit classes, and the two battle maps.
// Everything the rules engine and the renderer agree on lives here, so a balance
// tweak is a one-line change in this file and nowhere else.

export const COLS = 11;
export const ROWS = 8;

export const TERRAIN = {
  '.': { name: 'Plain', cost: 1, def: 0, evade: 0, passable: true },
  f: { name: 'Forest', cost: 2, def: 2, evade: 15, passable: true },
  h: { name: 'Hill', cost: 2, def: 1, evade: 10, passable: true, highGround: true },
  '~': { name: 'River', cost: 99, def: 0, evade: 0, passable: false },
  '=': { name: 'Bridge', cost: 1, def: 0, evade: 0, passable: true },
  F: { name: 'Fort', cost: 1, def: 3, evade: 10, passable: true, heal: 3 },
  r: { name: 'Ruins', cost: 1, def: 2, evade: 10, passable: true },
};

// glyph is a compact inline-SVG path drawn inside the unit token.
export const CLASSES = {
  knight: { label: 'Knight', hp: 30, atk: 11, def: 5, move: 4, minRange: 1, maxRange: 1, glyph: 'M12 3 L19 6 V12 C19 17 16 20 12 21 C8 20 5 17 5 12 V6 Z M12 7 V17 M8 11 H16' },
  archer: { label: 'Archer', hp: 20, atk: 9, def: 2, move: 4, minRange: 2, maxRange: 3, glyph: 'M6 4 C14 8 14 16 6 20 M6 4 L18 12 L6 20 M18 12 H9 M15 9 L18 12 L15 15' },
  mage: { label: 'Mage', hp: 20, atk: 12, def: 1, move: 3, minRange: 1, maxRange: 2, glyph: 'M12 3 L14 9 L20 9 L15 13 L17 20 L12 16 L7 20 L9 13 L4 9 L10 9 Z' },
  cleric: { label: 'Cleric', hp: 20, atk: 6, def: 2, move: 4, minRange: 1, maxRange: 2, heal: 12, glyph: 'M10 4 H14 V10 H20 V14 H14 V20 H10 V14 H4 V10 H10 Z' },
  scout: { label: 'Scout', hp: 22, atk: 8, def: 3, move: 6, minRange: 1, maxRange: 1, woodsman: true, glyph: 'M5 19 L17 5 M17 5 L13 5 M17 5 L17 9 M6 13 L11 18' },
  brute: { label: 'Brute', hp: 25, atk: 10, def: 3, move: 3, minRange: 1, maxRange: 1, glyph: 'M5 20 L12 6 L19 20 M8 14 H16 M12 6 V3' },
  crossbow: { label: 'Crossbow', hp: 18, atk: 8, def: 2, move: 3, minRange: 2, maxRange: 3, glyph: 'M4 8 H20 M12 8 V20 M7 8 L12 14 L17 8 M9 17 H15' },
  warlock: { label: 'Warlock', hp: 18, atk: 11, def: 1, move: 3, minRange: 1, maxRange: 2, glyph: 'M12 4 C16 8 18 12 12 20 C6 12 8 8 12 4 M9 13 H10 M14 13 H15' },
  raider: { label: 'Raider', hp: 21, atk: 8, def: 2, move: 5, minRange: 1, maxRange: 1, glyph: 'M4 18 C9 10 15 6 20 5 M20 5 L16 5 M20 5 L20 9 M6 20 L10 14' },
  warlord: { label: 'Warlord', hp: 34, atk: 12, def: 4, move: 3, minRange: 1, maxRange: 1, glyph: 'M4 18 L6 8 L11 13 L12 5 L13 13 L18 8 L20 18 Z M5 21 H19' },
};

export const HEROES = [
  { id: 'aldric', name: 'Aldric', cls: 'knight', x: 1, y: 3 },
  { id: 'mira', name: 'Mira', cls: 'archer', x: 0, y: 2 },
  { id: 'soren', name: 'Soren', cls: 'mage', x: 0, y: 5 },
  { id: 'lina', name: 'Lina', cls: 'cleric', x: 1, y: 4 },
  { id: 'finn', name: 'Finn', cls: 'scout', x: 2, y: 6 },
];

export const STAGES = [
  {
    name: 'Battle I — The Ember Ford',
    intro: 'Raiders hold the far bank. Cross the bridge, use the forest and hills, and rout them all.',
    map: [
      '..f...~~.h.',
      '.ff..h~~.f.',
      '....f.~~...',
      '.h....==..F',
      '....f.==.f.',
      '..f...~~...',
      '.f..h.~~.f.',
      'h....f~~..r',
    ],
    foes: [
      { id: 'brute1', name: 'Ghor', cls: 'brute', x: 8, y: 3 },
      { id: 'raid1', name: 'Sable', cls: 'raider', x: 8, y: 4 },
      { id: 'cross1', name: 'Vex', cls: 'crossbow', x: 9, y: 2 },
      { id: 'war1', name: 'Morvain', cls: 'warlock', x: 9, y: 5 },
      { id: 'brute2', name: 'Ugg', cls: 'brute', x: 10, y: 4 },
      { id: 'raid2', name: 'Pell', cls: 'raider', x: 8, y: 6 },
    ],
  },
  {
    name: 'Battle II — Ashes of the Fort',
    intro: 'Warlord Varg makes his stand in the ruined fort. Your company has levelled up — finish it.',
    map: [
      'f...r..f..h',
      '.ff...ff...',
      '..h.f...r.f',
      '....rr..F..',
      '.f..rr...f.',
      '...f....h..',
      '.h...ff....',
      'f..r....f.F',
    ],
    foes: [
      { id: 'brute3', name: 'Karg', cls: 'brute', x: 7, y: 2 },
      { id: 'cross2', name: 'Ilsa', cls: 'crossbow', x: 9, y: 1 },
      { id: 'war2', name: 'Nyx', cls: 'warlock', x: 8, y: 4 },
      { id: 'raid3', name: 'Rook', cls: 'raider', x: 6, y: 5 },
      { id: 'brute4', name: 'Moss', cls: 'brute', x: 7, y: 6 },
      { id: 'varg', name: 'Varg', cls: 'warlord', x: 9, y: 3 },
    ],
  },
];

export const key = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
