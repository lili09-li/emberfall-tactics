// Emberfall Tactics — renderer: turns engine state into the board, panels,
// turn order, and log. It owns no rules; every highlight set is passed in.

import { CLASSES, COLS, ROWS, STAGES, TERRAIN, key } from './config.js';
import { living } from './world.js';

const $ = (id) => document.getElementById(id);

// Tiny inline-SVG scenery per terrain, drawn once per cell.
const ART = {
  f: '<svg class="terrain-art" viewBox="0 0 100 100"><path d="M28 78 L42 34 L56 78 Z" fill="#1d3d1c"/><path d="M48 84 L64 42 L80 84 Z" fill="#26501f"/><rect x="40" y="76" width="5" height="10" fill="#4a2f1a"/><rect x="62" y="82" width="5" height="9" fill="#4a2f1a"/></svg>',
  h: '<svg class="terrain-art" viewBox="0 0 100 100"><path d="M6 84 L44 30 L66 60 L80 44 L96 84 Z" fill="#8a6f3c"/><path d="M44 30 L54 44 L44 50 L36 42 Z" fill="#e8dcc0"/></svg>',
  '~': '<svg class="terrain-art" viewBox="0 0 100 100"><path d="M4 30 Q24 20 44 30 T84 30" stroke="#bfe6ff" stroke-width="5" fill="none" opacity="0.75"/><path d="M14 58 Q34 48 54 58 T94 58" stroke="#8fd0ff" stroke-width="5" fill="none" opacity="0.6"/><path d="M4 84 Q24 74 44 84 T84 84" stroke="#bfe6ff" stroke-width="4" fill="none" opacity="0.45"/></svg>',
  F: '<svg class="terrain-art" viewBox="0 0 100 100"><rect x="22" y="38" width="56" height="46" fill="#6d6f82"/><rect x="22" y="28" width="12" height="16" fill="#7d7f93"/><rect x="44" y="28" width="12" height="16" fill="#7d7f93"/><rect x="66" y="28" width="12" height="16" fill="#7d7f93"/><rect x="43" y="60" width="14" height="24" fill="#3a2c20"/><path d="M50 28 V12 L64 17 L50 22" fill="#e2483d"/></svg>',
  r: '<svg class="terrain-art" viewBox="0 0 100 100"><rect x="18" y="46" width="12" height="38" fill="#7d7060"/><rect x="42" y="34" width="12" height="50" fill="#8d7f6c"/><rect x="66" y="52" width="12" height="32" fill="#756855"/><rect x="14" y="40" width="66" height="8" fill="#655845" transform="rotate(-4 50 44)"/></svg>',
  '=': '<svg class="terrain-art" viewBox="0 0 100 100"><rect x="0" y="14" width="100" height="7" fill="#6b4423"/><rect x="0" y="79" width="100" height="7" fill="#6b4423"/></svg>',
  '.': '',
};

const CELL_CLASS = { '.': 'plain', f: 'forest', h: 'hill', '~': 'river', '=': 'bridge', F: 'fort', r: 'ruins' };

export function buildBoard(onCell) {
  const board = $('board');
  board.innerHTML = '';
  const cells = [];
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const cell = document.createElement('div');
      cell.className = 'cell plain';
      cell.dataset.x = x; cell.dataset.y = y;
      cell.setAttribute('role', 'gridcell');
      cell.addEventListener('click', () => onCell(x, y));
      cell.addEventListener('mouseenter', () => onCell(x, y, true));
      board.appendChild(cell);
      cells.push(cell);
    }
  }
  return cells;
}

function unitHtml(unit, activeId) {
  const pct = Math.max(0, Math.round((unit.hp / unit.maxHp) * 100));
  const classes = ['unit', unit.side];
  if (unit.cls === 'warlord') classes.push('boss');
  if (unit.acted && unit.side === 'player') classes.push('acted');
  if (unit.id === activeId) classes.push('active');
  return `<div class="${classes.join(' ')}" title="${unit.name} — ${CLASSES[unit.cls].label}">
    <svg viewBox="0 0 24 24"><path d="${CLASSES[unit.cls].glyph}"/></svg>
    <span class="hpnum">${unit.hp}</span>
    <span class="hpbar"><i style="width:${pct}%"></i></span>
    <span class="uname">${unit.name}</span>
  </div>`;
}

// view = { move:Set, threat:Set, targets:Set, heals:Set, selectedId, activeId, cursor }
export function render(state, cells, view) {
  $('stage-name').textContent = STAGES[state.stage].name;
  $('round-label').textContent = `Round ${state.round}`;
  const phase = $('phase-label');
  phase.textContent = state.phase === 'enemy' ? 'Enemy turn'
    : state.phase === 'player' ? 'Your turn'
      : state.phase === 'victory' ? 'Victory'
        : state.phase === 'defeat' ? 'Defeat' : 'Battle won';
  phase.classList.toggle('enemy', state.phase === 'enemy');

  const byKey = new Map(state.units.filter((u) => u.alive).map((u) => [key(u.x, u.y), u]));
  for (const cell of cells) {
    const x = Number(cell.dataset.x); const y = Number(cell.dataset.y);
    const t = state.map[y][x];
    const k = key(x, y);
    cell.className = `cell ${CELL_CLASS[t]}${(x + y) % 2 ? ' alt' : ''}`;
    if (view.move.has(k)) cell.classList.add('move-ok');
    else if (view.threat.has(k)) cell.classList.add('threat');
    if (view.targets.has(k)) cell.classList.add('target-ok');
    if (view.heals.has(k)) cell.classList.add('heal-ok');
    if (view.cursor.x === x && view.cursor.y === y) cell.classList.add('cursor');
    const unit = byKey.get(k);
    if (unit && unit.id === view.selectedId) cell.classList.add('selected');
    cell.innerHTML = ART[t] + (unit ? unitHtml(unit, view.activeId) : '');
    cell.title = `${TERRAIN[t].name}${unit ? ` — ${unit.name}, ${CLASSES[unit.cls].label}, ${unit.hp}/${unit.maxHp} HP` : ''}`;
  }

  const heroes = living(state, 'player'); const foes = living(state, 'enemy');
  $('count-player').textContent = heroes.length;
  $('count-enemy').textContent = foes.length;
  $('bar-player').style.width = `${(heroes.length / 5) * 100}%`;
  $('bar-enemy').style.width = `${(foes.length / 6) * 100}%`;
  $('objective').textContent = state.stage === 0
    ? 'Rout every raider. If your whole company falls, the ford is lost.'
    : 'Bring down Warlord Varg and his guard. The fort heals whoever holds it.';

  renderOrder(state, view);
  $('log').innerHTML = state.log.slice(0, 9).map((line) => `<li>${line}</li>`).join('');
  $('btn-end').disabled = state.phase !== 'player';
}

function renderOrder(state, view) {
  const order = [...state.units].sort((a, b) => (a.side === b.side ? 0 : a.side === 'player' ? -1 : 1));
  $('turn-order').innerHTML = order.map((u) => {
    const cls = [u.side];
    if (!u.alive) cls.push('dead');
    else if (u.acted && u.side === 'player') cls.push('acted');
    if (u.id === view.activeId || u.id === view.selectedId) cls.push('current');
    const mark = !u.alive ? 'fallen' : u.side === 'player' ? (u.acted ? 'done' : 'ready') : 'waiting';
    return `<li class="${cls.join(' ')}"><span class="dot"></span>${u.name}
      <span class="hp">${CLASSES[u.cls].label} · ${u.alive ? `${u.hp}/${u.maxHp}` : mark}</span></li>`;
  }).join('');
}

export function showUnit(unit, note = '') {
  if (!unit) {
    $('unit-title').textContent = 'Select a hero';
    $('unit-body').innerHTML = `<p class="hint">Click a blue hero to see where they can move (blue) and strike (red).
      Forest and ruins give cover, hills extend a bow's reach, the fort mends its holder.</p>`;
    return;
  }
  const c = CLASSES[unit.cls];
  const range = unit.minRange === unit.maxRange ? `${unit.maxRange}` : `${unit.minRange}–${unit.maxRange}`;
  $('unit-title').textContent = `${unit.name} — ${c.label}`;
  $('unit-body').innerHTML = `
    <p class="unit-sub">${unit.side === 'player' ? 'Your company' : 'Raider'}${note ? ` · ${note}` : ''}</p>
    <div class="stat-grid">
      <div class="stat"><b>${unit.hp}/${unit.maxHp}</b><span>Health</span></div>
      <div class="stat"><b>${unit.atk}</b><span>Attack</span></div>
      <div class="stat"><b>${unit.def}</b><span>Defence</span></div>
      <div class="stat"><b>${unit.move}</b><span>Move</span></div>
      <div class="stat"><b>${range}</b><span>Range</span></div>
      <div class="stat"><b>${unit.heal || '—'}</b><span>Mend</span></div>
      <div class="stat"><b>${unit.acted && unit.side === 'player' ? 'Done' : 'Ready'}</b><span>Status</span></div>
      <div class="stat"><b>${unit.side === 'player' ? 'Blue' : 'Red'}</b><span>Side</span></div>
    </div>`;
}

export function showForecast(html) {
  const el = $('forecast');
  if (!html) { el.classList.add('hidden'); el.innerHTML = ''; return; }
  el.innerHTML = html;
  el.classList.remove('hidden');
}

export function showBanner(title, sub = '', ms = 1600) {
  const banner = $('banner');
  $('banner-title').textContent = title;
  $('banner-sub').textContent = sub;
  banner.classList.remove('hidden');
  if (ms > 0) setTimeout(() => banner.classList.add('hidden'), ms);
}
export function hideBanner() { $('banner').classList.add('hidden'); }

// Floating damage/heal numbers over a board tile.
export function floater(x, y, text, kind = '') {
  const wrap = $('board-wrap');
  const el = document.createElement('div');
  el.className = `floater ${kind}`;
  el.textContent = text;
  el.style.left = `${((x + 0.5) / COLS) * 100}%`;
  el.style.top = `${((y + 0.5) / ROWS) * 100}%`;
  $('floaters').appendChild(el);
  setTimeout(() => el.remove(), 1050);
  return wrap;
}
