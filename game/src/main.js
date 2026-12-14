// Emberfall Tactics — controller: input, turn flow, enemy phase animation,
// and the staged scenes the screenshots are taken from (?shot=...).

import { STAGES, key } from './config.js';
import {
  byId, checkEnd, forecast, healTargetsFrom, living, newGame, planEnemy,
  reachable, resolveAttack, resolveHeal, score, startStage, stars,
  targetsFrom, threatTiles, unitAt,
} from './world.js';
import { buildBoard, floater, hideBanner, render, showBanner, showForecast, showUnit } from './render.js';
import { isMuted, setMuted, sfx } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const state = newGame(seed);
let cells = [];
let selected = null;      // hero being commanded
let movedFrom = null;     // {x, y} before this activation's move (undo)
let mode = 'idle';        // idle | moved | targeting | healing
let busy = false;         // enemy phase / animations
let activeId = null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (id) => document.getElementById(id);

function view() {
  const v = {
    move: new Set(), threat: new Set(), targets: new Set(), heals: new Set(),
    selectedId: selected ? selected.id : null, activeId, cursor: state.cursor,
  };
  if (selected && state.phase === 'player' && !busy) {
    if (mode === 'idle') {
      v.move = new Set(reachable(state, selected).keys());
      v.threat = threatTiles(state, selected);
      for (const t of v.move) v.threat.delete(t);
    }
    if (mode === 'moved' || mode === 'targeting') {
      for (const t of targetsFrom(state, selected)) v.targets.add(key(t.x, t.y));
    }
    if (mode === 'moved' || mode === 'healing') {
      for (const t of healTargetsFrom(state, selected)) v.heals.add(key(t.x, t.y));
    }
  }
  return v;
}

function draw() { render(state, cells, view()); }

function refreshPanel() {
  showUnit(selected);
  const row = $('action-row');
  const showActions = selected && (mode === 'moved' || mode === 'targeting' || mode === 'healing');
  row.classList.toggle('hidden', !showActions);
  if (showActions) {
    $('btn-attack').disabled = targetsFrom(state, selected).length === 0;
    $('btn-heal').classList.toggle('hidden', !selected.heal);
    $('btn-heal').disabled = healTargetsFrom(state, selected).length === 0;
    $('btn-undo').disabled = !movedFrom;
  }
}

function select(unit) {
  selected = unit; mode = 'idle'; movedFrom = null;
  state.cursor = { x: unit.x, y: unit.y };
  showForecast('');
  sfx.select();
  refreshPanel(); draw();
}

function deselect() {
  selected = null; mode = 'idle'; movedFrom = null;
  showForecast(''); refreshPanel(); draw();
}

async function animatePath(unit, path) {
  for (const step of path) {
    unit.x = step.x; unit.y = step.y;
    draw();
    await sleep(150);
  }
}

async function doAttack(attacker, defender) {
  activeId = attacker.id; draw();
  const before = { a: attacker.hp, d: defender.hp };
  const result = resolveAttack(state, attacker, defender);
  if (result.first.hit) { sfx.hit(); floater(defender.x, defender.y, `-${result.first.damage}`); }
  else { sfx.miss(); floater(defender.x, defender.y, 'MISS', 'miss'); }
  if (result.first.killed) sfx.death();
  draw();
  await sleep(620);
  if (result.counter) {
    if (result.counter.hit) { sfx.hit(); floater(attacker.x, attacker.y, `-${result.counter.damage}`); }
    else { sfx.miss(); floater(attacker.x, attacker.y, 'MISS', 'miss'); }
    if (result.counter.killed) sfx.death();
    draw();
    await sleep(620);
  }
  activeId = null;
  return before;
}

async function finishActivation() {
  if (selected) selected.acted = true;
  const ended = checkEnd(state);
  deselect();
  if (ended) { await onBattleEnd(ended); return; }
  if (living(state, 'player').every((u) => u.acted)) await enemyPhase();
  else draw();
}

async function onBattleEnd(ended) {
  busy = true; draw();
  if (ended === 'stageclear') {
    sfx.victory();
    showBanner('Battle won!', 'Your company levels up. The fort awaits…', 2400);
    await sleep(2500);
    const carried = Object.fromEntries(state.units.filter((u) => u.side === 'player')
      .map((u) => [u.id, { hp: u.hp, alive: u.alive }]));
    startStage(state, state.stage + 1, carried);
    busy = false;
    showBanner(state.banner, state.bannerSub, 2600);
    deselect(); draw();
    return;
  }
  if (ended === 'victory') sfx.victory(); else sfx.defeat();
  await sleep(900);
  const starText = '★★★'.slice(0, stars(state)) + '☆☆☆'.slice(0, 3 - stars(state));
  $('end-eyebrow').textContent = ended === 'victory' ? 'Victory — both battles won' : 'Defeat';
  $('end-title').textContent = ended === 'victory' ? 'Emberfall is free' : 'The company falls';
  $('end-stars').textContent = ended === 'victory' ? starText : '';
  $('end-text').textContent = ended === 'victory'
    ? (state.casualties === 0
      ? 'Not one hero lost. The ford, the fort, and every road between them are yours.'
      : 'Varg is beaten and the raiders scatter. The fallen will be sung of tonight.')
    : 'The raiders hold the ford. Screen Lina, hold the bridge, and try again.';
  $('end-stats').innerHTML = `
    <div class="stat"><b>${score(state)}</b><span>Score</span></div>
    <div class="stat"><b>${state.kills}</b><span>Enemies routed</span></div>
    <div class="stat"><b>${state.casualties}</b><span>Heroes fallen</span></div>
    <div class="stat"><b>${living(state, 'player').length}/5</b><span>Survivors</span></div>`;
  $('endcard').classList.remove('hidden');
  busy = false;
}

async function enemyPhase() {
  if (state.phase !== 'player' || busy) return;
  deselect();
  state.phase = 'enemy'; busy = true;
  showBanner('Enemy turn', 'The raiders move…', 1100);
  sfx.enemyTurn();
  draw();
  await sleep(1150);
  for (const foe of living(state, 'enemy')) {
    if (!foe.alive) continue;
    if (checkEnd(state)) break;
    activeId = foe.id; draw();
    await sleep(320);
    const plan = planEnemy(state, foe);
    if (plan.node.path.length) { sfx.move(); await animatePath(foe, plan.node.path); }
    const target = plan.targetId ? byId(state, plan.targetId) : null;
    if (target && target.alive) await doAttack(foe, target);
    activeId = null; draw();
    await sleep(240);
  }
  const ended = checkEnd(state);
  busy = false;
  if (ended) { await onBattleEnd(ended); return; }
  // New round: fort healing, everyone ready again.
  state.round += 1;
  state.phase = 'player';
  for (const u of state.units) {
    u.acted = false;
    if (u.alive && state.map[u.y][u.x] === 'F' && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + 3);
      floater(u.x, u.y, '+3', 'heal');
      state.log.unshift(`${u.name} rests in the fort and recovers 3 HP.`);
    }
  }
  showBanner(`Round ${state.round}`, 'Your turn — command the company.', 1100);
  sfx.turn();
  draw();
}

function forecastHtml(attacker, defender) {
  const f = forecast(state, attacker, defender);
  const counter = f.counter
    ? `Counter: <b>${f.counter.damage}</b> dmg at ${f.counter.hit}%`
    : 'No counterattack';
  return `<b>${attacker.name}</b> → <b>${defender.name}</b> (${defender.hp} HP)<br>
    Damage <b>${f.damage}</b> · Hit <b>${f.hit}%</b>${f.kills ? ' · <b>lethal!</b>' : ''}<br>${counter}`;
}

async function onCell(x, y, hover = false) {
  state.cursor = { x, y };
  if (busy || state.phase !== 'player') { if (!hover) draw(); return; }
  const unit = unitAt(state, x, y);
  if (hover) {
    if (selected && (mode === 'moved' || mode === 'targeting') && unit && unit.side === 'enemy'
      && targetsFrom(state, selected).includes(unit)) {
      showForecast(forecastHtml(selected, unit));
    }
    draw();
    return;
  }
  // Clicking a highlighted enemy strikes it; a highlighted ally gets mended.
  if (selected && (mode === 'moved' || mode === 'targeting') && unit && unit.side === 'enemy'
    && targetsFrom(state, selected).includes(unit)) {
    busy = true; showForecast('');
    await doAttack(selected, unit);
    busy = false;
    await finishActivation();
    return;
  }
  if (selected && (mode === 'moved' || mode === 'healing') && unit && unit.side === 'player'
    && healTargetsFrom(state, selected).includes(unit)) {
    const amount = resolveHeal(state, selected, unit);
    sfx.heal(); floater(unit.x, unit.y, `+${amount}`, 'heal');
    draw(); await sleep(550);
    await finishActivation();
    return;
  }
  if (unit && unit.side === 'player' && !unit.acted) { select(unit); return; }
  if (unit) { showUnit(unit); selected = null; mode = 'idle'; refreshPanel(); draw(); return; }
  if (selected && mode === 'idle') {
    const node = reachable(state, selected).get(key(x, y));
    if (node) {
      movedFrom = { x: selected.x, y: selected.y };
      busy = true;
      if (node.path.length) { sfx.move(); await animatePath(selected, node.path); }
      busy = false;
      mode = 'moved';
      refreshPanel(); draw();
      return;
    }
  }
  deselect();
}

function wireUi() {
  $('btn-end').addEventListener('click', () => { if (!busy) enemyPhase(); });
  $('btn-attack').addEventListener('click', () => { mode = 'targeting'; refreshPanel(); draw(); });
  $('btn-heal').addEventListener('click', () => { mode = 'healing'; refreshPanel(); draw(); });
  $('btn-wait').addEventListener('click', async () => { state.log.unshift(`${selected.name} holds position.`); await finishActivation(); });
  $('btn-undo').addEventListener('click', () => {
    if (!selected || !movedFrom) return;
    selected.x = movedFrom.x; selected.y = movedFrom.y;
    movedFrom = null; mode = 'idle'; showForecast('');
    refreshPanel(); draw();
  });
  $('btn-mute').addEventListener('click', () => {
    setMuted(!isMuted());
    $('btn-mute').textContent = isMuted() ? 'Sound: off' : 'Sound: on';
  });
  $('btn-help').addEventListener('click', () => $('help').classList.remove('hidden'));
  $('btn-close-help').addEventListener('click', () => $('help').classList.add('hidden'));
  $('btn-restart').addEventListener('click', () => location.search = `?seed=${seed}`);
  $('btn-again').addEventListener('click', () => location.search = `?seed=${seed + 1}`);
  $('btn-start').addEventListener('click', () => {
    $('overlay').classList.add('hidden');
    startStage(state, 0);
    showBanner(state.banner, state.bannerSub, 2600);
    sfx.turn();
    deselect(); draw();
  });
  document.addEventListener('keydown', async (e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowup') state.cursor.y = Math.max(0, state.cursor.y - 1);
    else if (k === 'arrowdown') state.cursor.y = Math.min(7, state.cursor.y + 1);
    else if (k === 'arrowleft') state.cursor.x = Math.max(0, state.cursor.x - 1);
    else if (k === 'arrowright') state.cursor.x = Math.min(10, state.cursor.x + 1);
    else if (k === 'enter' || k === ' ') { e.preventDefault(); await onCell(state.cursor.x, state.cursor.y); return; }
    else if (k === 'escape') { deselect(); return; }
    else if (k === 'tab') {
      e.preventDefault();
      const ready = living(state, 'player').filter((u) => !u.acted);
      if (ready.length) select(ready[(ready.indexOf(selected) + 1) % ready.length]);
      return;
    } else if (k === 'e') { if (!busy) enemyPhase(); return; }
    else if (k === 'm') { $('btn-mute').click(); return; }
    else return;
    e.preventDefault(); draw();
  });
}

// --- Screenshot staging ------------------------------------------------------
// Each ?shot= scene is a real game state reached through the same rules:
// units are placed and damaged, then selected so ranges/forecasts show.
function stageShot(name) {
  $('overlay').classList.add('hidden');
  startStage(state, name === 'victory' ? 1 : 0);
  const hurt = (id, hp) => { const u = byId(state, id); if (u) u.hp = hp; };
  if (name === 'cover') {
    // Aldric mid-advance with move + threat overlay, company behind him.
    const aldric = byId(state, 'aldric'); aldric.x = 3; aldric.y = 3;
    const finn = byId(state, 'finn'); finn.x = 4; finn.y = 5;
    select(aldric);
  } else if (name === 'forecast') {
    const mira = byId(state, 'mira'); mira.x = 5; mira.y = 1; // hill: range 2-4
    hurt('cross1', 13); hurt('brute1', 19);
    selected = mira; mode = 'moved'; movedFrom = { x: 0, y: 2 };
    state.cursor = { x: 9, y: 2 };
    showForecast(forecastHtml(mira, byId(state, 'cross1')));
    refreshPanel(); draw();
  } else if (name === 'enemy') {
    state.round = 3; state.phase = 'enemy';
    const aldric = byId(state, 'aldric'); aldric.x = 6; aldric.y = 3; aldric.acted = true;
    const finn = byId(state, 'finn'); finn.x = 7; finn.y = 4; finn.acted = true;
    const mira = byId(state, 'mira'); mira.x = 4; mira.y = 2; mira.acted = true;
    hurt('aldric', 21); hurt('finn', 15); hurt('brute1', 12); hurt('raid1', 9);
    activeId = 'brute1';
    state.log = ['Ghor strikes Aldric for 5 (21 HP left).', 'Mira strikes Vex for 6 (13 HP left).', ...state.log];
    showBanner('Enemy turn', 'The raiders move…', 0);
    draw();
  } else if (name === 'victory') {
    for (const foe of living(state, 'enemy')) { foe.alive = false; foe.hp = 0; }
    state.kills = 12; state.casualties = 0;
    hurt('aldric', 24); hurt('mira', 17);
    state.phase = 'victory';
    draw();
    onBattleEnd('victory');
  }
  window.__shotReady = true;
}

cells = buildBoard(onCell);
wireUi();
startStage(state, 0);
draw();
const shot = params.get('shot');
if (shot) stageShot(shot);
export { state, STAGES };
