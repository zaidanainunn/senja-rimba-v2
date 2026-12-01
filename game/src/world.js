// Senja Rimba v2 — dunia: state + satu langkah simulasi (STEP = 1/60 dtk).
// Mengorkestrasi pemain, ancaman, craft, dan meter. Tidak ada DOM di sini:
// modul ini bisa diuji headless dari Node.
import {
  WIN_AT, HUNGER_DRAIN, WARMTH_NIGHT_DRAIN,
  WARMTH_FIRE_GAIN, WARMTH_DAY_GAIN, FIRE_WARM_RADIUS, phaseAt,
  dayNumber, nightNumber, dist2,
} from './config.js';
import { createRandom } from './random.js';
import { createInventory } from './inventory.js';
import { createPlayer, movePlayer, holdInteract } from './player.js';
import { spawnWolves, growThorns, burnThorns, stepWolves, stepRabbits } from './threat.js';
import { applyCraft, cookNearFire, eatBerry, eatCooked } from './craft.js';
import { generateDecor } from './decor.js';

export { phaseAt, dayNumber };

export function createWorld(seed) {
  const rng = createRandom(seed);
  const decor = generateDecor(rng);
  const state = {
    seed, t: 0, rng,
    player: createPlayer(640, 420),
    inv: createInventory(),
    trees: decor.trees, rocks: decor.rocks, bushes: decor.bushes,
    flowers: decor.flowers, mushrooms: decor.mushrooms, grass: decor.grass,
    logs: decor.logs, farTrees: decor.farTrees, clouds: decor.clouds,
    birds: decor.birds, butterflies: decor.butterflies,
    fireflies: decor.fireflies, fish: decor.fish, rabbits: decor.rabbits,
    stumps: [], thorns: [], fires: [], fences: [], wolves: [],
    footprints: [], events: [],
    score: 0, best: 0, won: false, over: false, craftOpen: false,
    woodGathered: 0, stoneGathered: 0,
    nightSpawned: 0, dawnBurned: false, phase: 'day',
    stepAcc: 0, wolvesTonight: 0, thornsGrown: 0,
  };
  return state;
}

export function resetWorld(state) {
  const fresh = createWorld(state.seed);
  fresh.best = state.best;
  Object.keys(fresh).forEach((k) => { state[k] = fresh[k]; });
}

// Satu langkah fixed. input: {mx, my, interact, craftId, cook, eatBerry,
// eatCooked}. Mengembalikan event-event baru langkah ini.
export function stepWorld(state, dt, input) {
  if (state.won || state.over) return [];
  const before = state.events.length;
  state.t += dt;
  const phase = phaseAt(state.t);
  const prevPhase = state.phase;
  state.phase = phase;

  // Pergantian fase: malam -> tumbuh duri + spawn serigala; fajar -> bakar duri.
  if (phase !== prevPhase) {
    if (phase === 'night') {
      state.nightSpawned = nightNumber(state.t);
      state.thornsGrown = growThorns(state);
      state.wolvesTonight = spawnWolves(state, state.nightSpawned);
      state.dawnBurned = false;
      state.events.push({ kind: 'night-falls', t: state.t, n: state.wolvesTonight });
    }
    if (phase === 'dawn') {
      const burned = burnThorns(state);
      state.dawnBurned = true;
      state.wolvesClearAt = state.t + 4;
      state.events.push({ kind: 'dawn-burn', t: state.t, n: burned });
    }
  }

  // Aksi pemain.
  movePlayer(state, dt, input.mx || 0, input.my || 0);
  if (input.interact) {
    const ev = holdInteract(state, dt);
    if (ev) state.events.push({ kind: ev, t: state.t });
  } else {
    state.player.chopTarget = null;
    state.player.chopProgress = 0;
  }
  if (input.craftId) {
    const ev = applyCraft(state, input.craftId);
    if (ev) state.events.push({ kind: ev, t: state.t });
  }
  if (input.cook) {
    const ev = cookNearFire(state);
    if (ev) state.events.push({ kind: ev, t: state.t });
  }
  if (input.eatBerry && eatBerry(state)) state.events.push({ kind: 'eat-berry', t: state.t });
  if (input.eatCooked && eatCooked(state)) state.events.push({ kind: 'eat-cooked', t: state.t });

  // Ancaman.
  if (phase === 'night' || state.wolves.length > 0) stepWolves(state, dt);
  if (phase === 'dawn' && state.wolvesClearAt && state.t >= state.wolvesClearAt) {
    state.wolves = [];
  }
  stepRabbits(state, dt);

  // Meter: lapar selalu turun; hangat turun di malam, pulih dekat api.
  const p = state.player;
  p.hunger = Math.max(0, p.hunger - HUNGER_DRAIN * dt);
  let nearFire = false;
  for (const f of state.fires) {
    if (dist2(p.x, p.y, f.x, f.y) < FIRE_WARM_RADIUS * FIRE_WARM_RADIUS) { nearFire = true; break; }
  }
  if (phase === 'night') {
    p.warmth = nearFire
      ? Math.min(100, p.warmth + WARMTH_FIRE_GAIN * dt)
      : Math.max(0, p.warmth - WARMTH_NIGHT_DRAIN * dt);
  } else {
    p.warmth = Math.min(100, p.warmth + WARMTH_DAY_GAIN * dt);
  }
  if (p.warmth <= 0) p.hp -= 1 * dt;
  if (p.hunger <= 0) p.hp -= 2 * dt;

  // Menang / kalah — kalah dulu: mati di tick yang sama dengan fajar
  // ketiga tetap kalah (sebelumnya menang dan kalah bisa aktif bersamaan).
  if (p.hp <= 0) {
    p.hp = 0;
    state.over = true;
    state.events.push({ kind: 'game-over', t: state.t });
  } else if (state.t >= WIN_AT) {
    state.won = true;
    state.score += 300;
    state.events.push({ kind: 'win', t: state.t });
  }
  return state.events.slice(before);
}

// Ringkasan akhir untuk panel menang/kalah.
export function finalStats(state) {
  return {
    score: Math.round(state.score),
    nights: nightNumber(WIN_AT),
    wood: state.woodGathered,
    stone: state.stoneGathered,
    wolves: state.wolvesTonight,
    thorns: state.thorns.filter((t) => !t.dead).length,
    fires: state.fires.length,
    fences: state.fences.filter((f) => f.hp > 0).length,
  };
}
