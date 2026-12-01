// Senja Rimba v2 — staging screenshot + autopilot.
// Setiap shot memainkan aturan beneran maju dari dunia baru dengan seed
// tetap, jadi frame-nya adalah yang dimainkan game sungguhan — bukan
// komposisi. Autopilot: kumpul di siang, craft di senja, bertahan di
// dekat api saat malam, makan saat lapar.
import { STEP, VIEW_W, VIEW_H, LAKE, phaseAt } from './config.js';
import { createWorld, resetWorld, stepWorld } from './world.js';
import { canCraft } from './craft.js';
import { SCREEN_TITLE, SCREEN_PLAY, SCREEN_WIN } from './render.js';

function runSteps(state, seconds, pilot) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i += 1) {
    if (state.won || state.over) break;
    stepWorld(state, STEP, pilot(state));
  }
}

function moveToward(state, tx, ty) {
  const p = state.player;
  let dx = tx - p.x;
  let dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 8) return { mx: 0, my: 0, interact: false };
  dx /= d;
  dy /= d;
  // Hindari duri hidup di koridor lurus ke target: belok tegak lurus.
  for (const t of state.thorns) {
    if (t.dead) continue;
    const rx = t.x - p.x;
    const ry = t.y - p.y;
    const along = rx * dx + ry * dy;
    if (along < 0 || along > d) continue;
    const perp = Math.abs(rx * dy - ry * dx);
    if (perp < 36) {
      const side = (rx * dy - ry * dx) > 0 ? -1 : 1;
      return { mx: -dy * side, my: dx * side, interact: false };
    }
  }
  return { mx: dx, my: dy, interact: false };
}

// Autopilot gather: ke target terdekat dari jenis yang dibutuhkan
// (pohon dulu sampai kayu cukup, lalu batu, lalu semak beri), tahan E.
// Kelinci dan duri TIDAK dikejar pilot (daging tidak wajib; duri butuh kapak).
function nearestIn(list, state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const it of list) {
    const dx = it.x - p.x;
    const dy = it.y - p.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = it;
    }
  }
  return best;
}

function gatherPilot(state) {
  let target = null;
  let kind = '';
  if (state.inv.wood < 14) {
    target = nearestIn(state.trees.filter((t) => t.alive), state);
    kind = 'tree';
  } else if (state.inv.stone < 6) {
    target = nearestIn(state.rocks.filter((r) => !r.spent), state);
    kind = 'rock';
  } else {
    target = nearestIn(state.bushes.filter((b) => b.berries > 0), state);
    kind = 'bush';
  }
  if (!target) return { mx: 0, my: 0, interact: false };
  const dx = target.x - state.player.x;
  const dy = target.y - state.player.y;
  const d = Math.hypot(dx, dy);
  if (d > 40) return moveToward(state, target.x, target.y);
  return { mx: 0, my: 0, interact: true };
}

// Autopilot bertahan: dekat api, makan saat lapar.
function survivePilot(state) {
  const p = state.player;
  if (p.hunger < 40 && state.inv.berry > 0) return { mx: 0, my: 0, eatBerry: true };
  if (p.hunger < 25 && state.inv.cookedMeat > 0) return { mx: 0, my: 0, eatCooked: true };
  if (state.fires.length > 0) {
    const f = state.fires[0];
    return moveToward(state, f.x - 60, f.y + 30);
  }
  return { mx: 0, my: 0, interact: false };
}

function craftAll(state) {
  for (const id of ['axe', 'fire', 'fence', 'torch']) {
    if (canCraft(state, id)) stepWorld(state, STEP, { craftId: id });
  }
}

function fullGamePilot(state) {
  const phase = phaseAt(state.t);
  if (phase === 'night') return survivePilot(state);
  // Siang/senja/fajar: kumpul sampai bahan cukup, lalu craft.
  const needWood = state.inv.wood < 14;
  const needStone = state.inv.stone < 6;
  if (needWood || needStone) return gatherPilot(state);
  craftAll(state);
  // Istirahat di vista tepi danau sambil menunggu malam.
  return moveToward(state, 560, 520);
}

export function stageShot(world, name) {
  resetWorld(world);
  if (name === 'menu') {
    // Judul di atas dunia senja yang masih perawan.
    world.t = 58;
    world.phase = 'dusk';
    return { screen: SCREEN_TITLE, best: world.best };
  }
  if (name === 'day') {
    // Kumpul 40 detik: hujan sore (inDay 29-58) kelihatan di frame ini,
    // kayu sudah banyak, tunggul + tunas duri tersebar.
    runSteps(world, 40, gatherPilot);
    return { screen: SCREEN_PLAY, best: world.best };
  }
  if (name === 'dusk') {
    // Kumpul 45 detik, pindah ke titik staging tengah (api di tengah frame,
    // jauh dari panel resep), craft semua, lalu maju ke awal malam: api
    // menyala, pagar berdiri, panel resep terbuka, serigala mendekat.
    runSteps(world, 45, gatherPilot);
    runSteps(world, 12, (s) => moveToward(s, 620, 480));
    craftAll(world);
    runSteps(world, 6, gatherPilot);
    craftAll(world);
    world.craftOpen = true;
    const target = 67;
    while (world.t < target && !world.won && !world.over) {
      stepWorld(world, STEP, survivePilot(world));
    }
    return { screen: SCREEN_PLAY, best: world.best };
  }
  // dawn: main penuh sampai menang (fajar ketiga, t = 295).
  runSteps(world, 300, fullGamePilot);
  return { screen: world.won ? SCREEN_WIN : SCREEN_PLAY, best: world.best };
}

// Satu frame live (dipakai loop utama): baca input, majukan dunia.
export function stepFrame(world, dt, act) {
  const input = {
    mx: act.mx || 0, my: act.my || 0,
    interact: !!act.interact,
    craftId: act.craftId || null,
    cook: !!act.cook,
    eatBerry: !!act.eatBerry,
    eatCooked: !!act.eatCooked,
  };
  return stepWorld(world, dt, input);
}
