// Senja Rimba v2 — ancaman: serigala, semak duri, dan kelinci.
// Twist v2: tunggul tumbuh jadi duri saat malam tiba; tiap duri menambah
// satu serigala malam itu. Api membakar duri saat fajar.
import {
  MAX_WOLVES, WOLF_FIRE_FLEE, WOLF_TORCH_KEEP, WOLF_BITE_DAMAGE,
  WOLF_BITE_COOLDOWN, FENCE_HP, THORN_BURN_RADIUS,
  VIEW_W, VIEW_H, GROUND_TOP, LAKE, clamp, dist2,
} from './config.js';

export function spawnWolves(state, nightNo) {
  const liveThorns = state.thorns.filter((t) => !t.dead);
  const count = Math.min(MAX_WOLVES, nightNo + liveThorns.length);
  for (let i = 0; i < count; i += 1) {
    let x;
    let y;
    if (i < liveThorns.length) {
      // Lahir dari duri: serigala muncul dari semak duri — rantainya
      // kelihatan (tunggul -> duri -> serigala).
      x = liveThorns[i].x + (i % 2 === 0 ? 26 : -26);
      y = liveThorns[i].y - 8;
    } else {
      const side = i % 2 === 0 ? -1 : 1;
      x = side < 0 ? 30 + i * 40 : VIEW_W - 30 - i * 40;
      y = 300 + ((i * 67) % 300);
    }
    state.wolves.push({
      x, y,
      speed: 62 + nightNo * 6 + i * 2,
      biteCooldown: 0, chewCooldown: 0, state: 'hunt',
    });
  }
  return count;
}

// Tunggul -> duri saat malam tiba. Mengembalikan jumlah duri baru.
export function growThorns(state) {
  let grown = 0;
  for (const s of state.stumps) {
    if (s.grown) continue;
    s.grown = true;
    state.thorns.push({ x: s.x, y: s.y, born: state.t, dead: false, sway: s.x * 0.37 });
    grown += 1;
  }
  return grown;
}

// Fajar: api membakar duri di dekatnya. Mengembalikan jumlah yang terbakar.
export function burnThorns(state) {
  let burned = 0;
  for (const t of state.thorns) {
    if (t.dead) continue;
    for (const f of state.fires) {
      if (dist2(t.x, t.y, f.x, f.y) < THORN_BURN_RADIUS * THORN_BURN_RADIUS) {
        t.dead = true;
        burned += 1;
        state.score += 2;
        break;
      }
    }
  }
  return burned;
}

function nearFire(state, x, y, radius) {
  for (const f of state.fires) {
    if (dist2(x, y, f.x, f.y) < radius * radius) return true;
  }
  return false;
}

export function stepWolves(state, dt) {
  const p = state.player;
  for (const w of state.wolves) {
    w.biteCooldown = Math.max(0, w.biteCooldown - dt);
    w.chewCooldown = Math.max(0, w.chewCooldown - dt);
    const dPlayer = Math.sqrt(dist2(w.x, w.y, p.x, p.y));
    const fireNear = nearFire(state, w.x, w.y, WOLF_FIRE_FLEE);
    const torchNear = p.hasTorch && dPlayer < WOLF_TORCH_KEEP;
    // Serigala takut api dan obor: menjauh dari api TERDEKAT (bukan
    // fires[0] — dengan 2+ api, kabur dari api yang jauh bisa lari
    // justru menuju api yang dekat).
    if (fireNear || torchNear) {
      let fx = p.x;
      let fy = p.y;
      if (fireNear) {
        let bestF = null;
        let bestD = Infinity;
        for (const f of state.fires) {
          const d = dist2(w.x, w.y, f.x, f.y);
          if (d < bestD) { bestD = d; bestF = f; }
        }
        fx = bestF.x;
        fy = bestF.y;
      }
      const dx = w.x - fx;
      const dy = w.y - fy;
      const d = Math.hypot(dx, dy) || 1;
      w.x += (dx / d) * w.speed * dt;
      w.y += (dy / d) * w.speed * 0.7 * dt;
      w.state = 'flee';
    } else {
      // Kejar pemain; pagar duri menahan dan dikunyah.
      let blocked = false;
      for (const fence of state.fences) {
        if (fence.hp <= 0) continue;
        if (dist2(w.x, w.y, fence.x, fence.y) < 34 * 34) {
          blocked = true;
          if (w.chewCooldown <= 0) {
            fence.hp -= 1;
            w.chewCooldown = 2.0;
            if (fence.hp <= 0) state.events.push({ kind: 'fence-broken', t: state.t });
          }
          break;
        }
      }
      if (!blocked) {
        const dx = p.x - w.x;
        const dy = p.y - w.y;
        const d = Math.hypot(dx, dy) || 1;
        w.x += (dx / d) * w.speed * dt;
        w.y += (dy / d) * w.speed * dt;
      }
      w.state = 'hunt';
      if (dPlayer < 30 && w.biteCooldown <= 0) {
        p.hp -= WOLF_BITE_DAMAGE;
        w.biteCooldown = WOLF_BITE_COOLDOWN;
        state.events.push({ kind: 'wolf-bite', t: state.t });
      }
    }
    w.x = clamp(w.x, 16, VIEW_W - 16);
    w.y = clamp(w.y, GROUND_TOP + 8, VIEW_H - 16);
    if (w.y > LAKE.y0 - 8 && w.x < LAKE.x1 + 8) w.y = LAKE.y0 - 8;
  }
}

export function stepRabbits(state, dt) {
  const p = state.player;
  for (const r of state.rabbits) {
    if (r.caught) {
      if (state.t >= r.respawnAt) {
        r.caught = false;
        r.x = 500 + ((r.seed * 131) % 600);
        r.y = 260 + ((r.seed * 57) % 300);
      }
      continue;
    }
    const d = Math.sqrt(dist2(r.x, r.y, p.x, p.y));
    if (d < 130) {
      const dx = r.x - p.x;
      const dy = r.y - p.y;
      const len = Math.hypot(dx, dy) || 1;
      r.x += (dx / len) * 95 * dt;
      r.y += (dy / len) * 95 * dt;
      r.x = clamp(r.x, 320, VIEW_W - 20);
      r.y = clamp(r.y, GROUND_TOP + 8, VIEW_H - 20);
      if (r.y > LAKE.y0 - 8 && r.x < LAKE.x1 + 8) r.y = LAKE.y0 - 8;
    } else {
      // Kelinci diam-mengunyah, sesekali melompat kecil (deterministik).
      r.hop = (r.hop || 0) + dt;
      if (r.hop > 2.4) {
        r.hop = 0;
        r.x += Math.sin(r.seed * 7 + state.t) * 14;
        r.y += Math.cos(r.seed * 5 + state.t) * 8;
        r.x = clamp(r.x, 320, VIEW_W - 20);
        r.y = clamp(r.y, GROUND_TOP + 8, VIEW_H - 20);
        if (r.y > LAKE.y0 - 8 && r.x < LAKE.x1 + 8) r.y = LAKE.y0 - 8;
      }
    }
  }
}
