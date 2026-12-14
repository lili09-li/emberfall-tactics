// Emberfall Tactics — rules engine: state, movement ranges, combat, enemy AI.
// Pure logic, no DOM: the renderer reads state, the input layer calls actions,
// and the balance harness can simulate whole battles headlessly.

import { CLASSES, COLS, HEROES, ROWS, STAGES, TERRAIN, inBounds, key, manhattan } from './config.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeUnit(spec, side, levelBonus = 0) {
  const c = CLASSES[spec.cls];
  return {
    id: spec.id, name: spec.name, cls: spec.cls, side,
    x: spec.x, y: spec.y,
    maxHp: c.hp + levelBonus * 3, hp: c.hp + levelBonus * 3,
    atk: c.atk + levelBonus, def: c.def, move: c.move,
    minRange: c.minRange, maxRange: c.maxRange,
    heal: c.heal || 0, woodsman: !!c.woodsman,
    acted: false, alive: true,
  };
}

export function newGame(seed = 7) {
  return {
    seed, rng: makeRng(seed), stage: 0, round: 1,
    phase: 'title', // title | player | enemy | stageclear | victory | defeat
    units: [], map: [], log: [], casualties: 0, kills: 0,
    selectedId: null, cursor: { x: 1, y: 3 }, banner: '', bannerSub: '',
  };
}

export function startStage(state, stageIndex, carried = null) {
  const stage = STAGES[stageIndex];
  state.stage = stageIndex;
  state.map = stage.map.map((row) => row.split(''));
  state.round = 1;
  state.phase = 'player';
  const heroes = HEROES.map((h) => {
    const u = makeUnit(h, 'player', stageIndex);
    if (carried && carried[h.id]) {
      // Survivors keep most of their wounds between battles; the fallen return at half.
      u.hp = carried[h.id].alive ? Math.min(u.maxHp, carried[h.id].hp + 8) : Math.ceil(u.maxHp / 2);
    }
    return u;
  });
  state.units = [...heroes, ...stage.foes.map((f) => makeUnit(f, 'enemy'))];
  state.selectedId = null;
  state.log = [`${stage.name}. ${stage.intro}`];
  state.banner = stage.name;
  state.bannerSub = stage.intro;
  return state;
}

export const terrainAt = (state, x, y) => TERRAIN[state.map[y][x]];
export const unitAt = (state, x, y) => state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const byId = (state, id) => state.units.find((u) => u.id === id) || null;
export const living = (state, side) => state.units.filter((u) => u.alive && u.side === side);

function moveCost(state, unit, x, y) {
  const t = terrainAt(state, x, y);
  if (!t.passable) return Infinity;
  if (unit.woodsman && state.map[y][x] === 'f') return 1;
  return t.cost;
}

// Dijkstra over terrain costs. Enemy-occupied tiles block; friendly tiles can be
// passed through but not stopped on. Returns Map key -> {x, y, cost, path}.
export function reachable(state, unit) {
  const dist = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, path: [] }]]);
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    const curNode = dist.get(key(cur.x, cur.y));
    if (cur.cost > curNode.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx; const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const step = moveCost(state, unit, nx, ny);
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const k = key(nx, ny);
      if (!dist.has(k) || cost < dist.get(k).cost) {
        dist.set(k, { x: nx, y: ny, cost, path: [...curNode.path, { x: nx, y: ny }] });
        queue.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Cannot stop on a friendly unit (own tile stays: staying put is legal).
  for (const [k, node] of dist) {
    const occupant = unitAt(state, node.x, node.y);
    if (occupant && occupant.id !== unit.id) dist.delete(k);
  }
  return dist;
}

export function rangeBand(state, unit, from = unit) {
  // Hills extend a ranged unit's reach by one — the high-ground rule.
  const bonus = terrainAt(state, from.x, from.y).highGround && unit.maxRange > 1 ? 1 : 0;
  return { min: unit.minRange, max: unit.maxRange + bonus };
}

export function targetsFrom(state, unit, from = unit) {
  const band = rangeBand(state, unit, from);
  return state.units.filter((u) => u.alive && u.side !== unit.side
    && manhattan(from, u) >= band.min && manhattan(from, u) <= band.max);
}

export function healTargetsFrom(state, unit, from = unit) {
  if (!unit.heal) return [];
  return state.units.filter((u) => u.alive && u.side === unit.side && u.id !== unit.id
    && u.hp < u.maxHp && manhattan(from, u) >= 1 && manhattan(from, u) <= 2);
}

// Every tile the unit could attack after moving — the red threat overlay.
export function threatTiles(state, unit) {
  const tiles = new Set();
  for (const node of reachable(state, unit).values()) {
    const band = rangeBand(state, unit, node);
    for (let x = 0; x < COLS; x += 1) {
      for (let y = 0; y < ROWS; y += 1) {
        const d = Math.abs(x - node.x) + Math.abs(y - node.y);
        if (d >= band.min && d <= band.max) tiles.add(key(x, y));
      }
    }
  }
  return tiles;
}

export function forecast(state, attacker, defender, from = attacker) {
  const defTerrain = terrainAt(state, defender.x, defender.y);
  const atkTerrain = terrainAt(state, from.x, from.y);
  const damage = Math.max(1, attacker.atk - defender.def - defTerrain.def);
  const hit = Math.max(35, Math.min(100, 92 - defTerrain.evade));
  let counter = null;
  const band = rangeBand(state, defender);
  const d = manhattan(defender, from);
  if (d >= band.min && d <= band.max) {
    counter = {
      damage: Math.max(1, defender.atk - attacker.def - atkTerrain.def),
      hit: Math.max(35, Math.min(100, 92 - atkTerrain.evade)),
    };
  }
  return { damage, hit, counter, kills: damage >= defender.hp };
}

function strike(state, attacker, defender, from) {
  const f = forecast(state, attacker, defender, from);
  const roll = Math.floor(state.rng() * 100);
  if (roll >= f.hit) {
    state.log.unshift(`${attacker.name} attacks ${defender.name} — miss! (${f.hit}% to hit)`);
    return { hit: false, damage: 0, killed: false };
  }
  defender.hp -= f.damage;
  const killed = defender.hp <= 0;
  if (killed) {
    defender.hp = 0; defender.alive = false;
    if (defender.side === 'enemy') state.kills += 1; else state.casualties += 1;
    state.log.unshift(`${attacker.name} strikes ${defender.name} for ${f.damage} — ${defender.name} falls!`);
  } else {
    state.log.unshift(`${attacker.name} strikes ${defender.name} for ${f.damage} (${defender.hp} HP left).`);
  }
  return { hit: true, damage: f.damage, killed };
}

// Resolve an attack including the defender's counterattack. Caller animates.
export function resolveAttack(state, attacker, defender) {
  const first = strike(state, attacker, defender, attacker);
  let counter = null;
  if (defender.alive) {
    const band = rangeBand(state, defender);
    const d = manhattan(defender, attacker);
    if (d >= band.min && d <= band.max) counter = strike(state, defender, attacker, defender);
  }
  return { first, counter };
}

export function resolveHeal(state, healer, target) {
  const amount = Math.min(healer.heal, target.maxHp - target.hp);
  target.hp += amount;
  state.log.unshift(`${healer.name} mends ${target.name} for ${amount} HP.`);
  return amount;
}

export function checkEnd(state) {
  if (living(state, 'enemy').length === 0) {
    state.phase = state.stage >= STAGES.length - 1 ? 'victory' : 'stageclear';
    return state.phase;
  }
  if (living(state, 'player').length === 0) {
    state.phase = 'defeat';
    return state.phase;
  }
  return null;
}

export function score(state) {
  const survivors = living(state, 'player').length;
  const base = state.kills * 100 + survivors * 150 - state.casualties * 120;
  return Math.max(0, base + (state.phase === 'victory' ? 500 : 0));
}

export function stars(state) {
  if (state.phase !== 'victory') return 0;
  if (state.casualties === 0) return 3;
  if (state.casualties <= 2) return 2;
  return 1;
}

// --- Enemy AI ---------------------------------------------------------------
// Each foe scores every (reachable tile, target) pair: expected damage and
// kills count for it, expected counter damage and standing in the open count
// against it. With no target in reach it advances on the nearest hero,
// preferring cover. Deterministic given the state — no hidden dice here.
export function planEnemy(state, unit) {
  const nodes = [...reachable(state, unit).values()];
  let best = null;
  for (const node of nodes) {
    const cover = terrainAt(state, node.x, node.y).def * 1.5 + terrainAt(state, node.x, node.y).evade / 12;
    for (const target of targetsFrom(state, unit, node)) {
      const f = forecast(state, unit, target, node);
      let value = (f.damage * f.hit) / 100 * 2 + cover;
      if (f.kills) value += 14;
      if (target.cls === 'cleric') value += 3; // hunt the healer
      if (target.cls === 'mage') value += 2;
      if (f.counter && !f.kills) value -= (f.counter.damage * f.counter.hit) / 100 * 1.4;
      if (!best || value > best.value) best = { value, node, targetId: target.id };
    }
  }
  if (best) return best;
  const heroes = living(state, 'player');
  let bestAdvance = null;
  for (const node of nodes) {
    const nearest = Math.min(...heroes.map((h) => manhattan(node, h)));
    const cover = terrainAt(state, node.x, node.y).def * 1.5 + terrainAt(state, node.x, node.y).evade / 12;
    // Ranged foes keep their distance; melee foes close in.
    const ideal = unit.minRange > 1 ? 3 : 1;
    const value = -Math.abs(nearest - ideal) * 2 - nearest * 0.4 + cover;
    if (!bestAdvance || value > bestAdvance.value) bestAdvance = { value, node, targetId: null };
  }
  return bestAdvance;
}

// Headless balance harness: greedy player vs the real enemy AI, many seeds.
// Used by the polish pass to check the game is winnable but not trivial.
export function simulateBattle(seed, stageIndex = 0) {
  const state = newGame(seed);
  startStage(state, stageIndex);
  let guard = 0;
  while (!checkEnd(state) && guard < 60) {
    guard += 1;
    for (const hero of living(state, 'player')) {
      if (!hero.alive || checkEnd(state)) break;
      const plan = planEnemy(state, hero); // same brain, mirrored sides
      hero.x = plan.node.x; hero.y = plan.node.y;
      if (hero.heal) {
        const hurt = healTargetsFrom(state, hero).sort((a, b) => a.hp - b.hp)[0];
        if (hurt && hurt.hp < hurt.maxHp * 0.55) { resolveHeal(state, hero, hurt); continue; }
      }
      const target = plan.targetId ? byId(state, plan.targetId) : null;
      if (target && target.alive) resolveAttack(state, hero, target);
    }
    if (checkEnd(state)) break;
    for (const foe of living(state, 'enemy')) {
      if (!foe.alive || checkEnd(state)) break;
      const plan = planEnemy(state, foe);
      foe.x = plan.node.x; foe.y = plan.node.y;
      const target = plan.targetId ? byId(state, plan.targetId) : null;
      if (target && target.alive) resolveAttack(state, foe, target);
    }
    state.round += 1;
  }
  return {
    phase: state.phase, rounds: state.round,
    heroesLeft: living(state, 'player').length,
    foesLeft: living(state, 'enemy').length,
    casualties: state.casualties,
  };
}
