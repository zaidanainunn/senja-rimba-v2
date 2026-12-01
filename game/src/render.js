// Senja Rimba v2 — renderer: semua gambar di satu canvas 1280x720.
// Langit di-lerp antar fase (siang/senja/malam/fajar), dunia digambar
// berlapis (jauh -> dekat), malam digelapkan dengan lubang cahaya api
// dan obor, HUD tiga meter + jam + objektif + inventory + hotbar craft
// selalu terlihat. Layar: title / play / paused / over / win.
import {
  VIEW_W, VIEW_H, LAKE, PALETTE, phaseAt, dayNumber, clamp,
  RECIPES, THORN_BURN_RADIUS,
} from './config.js';
import { SLOT_DEFS } from './inventory.js';
import { finalStats } from './world.js';
import { hash2 } from './random.js';
import { hashSway, ambientAt } from './decor.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

function hexLerp(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function skyColors(phase, inDay) {
  // Lerp halus di perbatasan fase (5 detik terakhir tiap fase).
  const blend = (from, to, at, span) => {
    const k = clamp((inDay - at) / span, 0, 1);
    return [hexLerp(from[0], to[0], k), hexLerp(from[1], to[1], k)];
  };
  if (phase === 'day') {
    if (inDay > 50) return blend([PALETTE.skyDayTop, PALETTE.skyDayBot], [PALETTE.skyDuskTop, PALETTE.skyDuskBot], 50, 5);
    return [PALETTE.skyDayTop, PALETTE.skyDayBot];
  }
  if (phase === 'dusk') {
    if (inDay > 60) return blend([PALETTE.skyDuskTop, PALETTE.skyDuskBot], [PALETTE.skyNightTop, PALETTE.skyNightBot], 60, 5);
    return [PALETTE.skyDuskTop, PALETTE.skyDuskBot];
  }
  if (phase === 'night') {
    if (inDay > 90) return blend([PALETTE.skyNightTop, PALETTE.skyNightBot], [PALETTE.skyDawnTop, PALETTE.skyDawnBot], 90, 5);
    return [PALETTE.skyNightTop, PALETTE.skyNightBot];
  }
  return [PALETTE.skyDawnTop, PALETTE.skyDawnBot];
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dark = document.createElement('canvas');
  dark.width = VIEW_W;
  dark.height = VIEW_H;
  const dctx = dark.getContext('2d');

  function drawSky(state) {
    const inDay = state.t % 100;
    const [top, bot] = skyColors(state.phase, inDay);
    const g = ctx.createLinearGradient(0, 0, 0, 420);
    g.addColorStop(0, top);
    g.addColorStop(1, bot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, 430);
    // Matahari / bulan mengikuti fase.
    if (state.phase === 'day' || state.phase === 'dusk') {
      const sx = 980 + Math.sin(inDay / 100 * Math.PI) * 60;
      const sy = 150 - Math.sin(inDay / 100 * Math.PI) * 60;
      const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 90);
      glow.addColorStop(0, 'rgba(255, 236, 170, 0.95)');
      glow.addColorStop(1, 'rgba(255, 236, 170, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sx - 90, sy - 90, 180, 180);
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath(); ctx.arc(sx, sy, 26, 0, 6.2832); ctx.fill();
    }
    if (state.phase === 'night' || state.phase === 'dawn') {
      const mx = 950;
      const my = 95;
      ctx.fillStyle = '#f5eeda';
      ctx.beginPath(); ctx.arc(mx, my, 22, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#d9cba6';
      ctx.beginPath(); ctx.arc(mx - 7, my - 4, 5, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(mx + 6, my + 7, 4, 0, 6.2832); ctx.fill();
      if (state.phase === 'night') {
        for (let i = 0; i < 70; i += 1) {
          const sx = hash2(i, 3) * VIEW_W;
          const sy = hash2(i, 11) * 200;
          const tw = 0.4 + 0.6 * Math.abs(Math.sin(state.t * 0.8 + i));
          ctx.fillStyle = `rgba(255,255,255,${(0.5 * tw).toFixed(2)})`;
          ctx.fillRect(sx, sy, 2, 2);
        }
      }
    }
    // Awan bergerak pelan.
    for (const c of state.clouds) {
      const cx = ((c.x + state.t * c.v) % (VIEW_W + 240)) - 120;
      ctx.fillStyle = state.phase === 'night' ? 'rgba(120,140,180,0.35)' : 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.ellipse(cx, c.y, 52 * c.s, 16 * c.s, 0, 0, 6.2832);
      ctx.ellipse(cx + 34 * c.s, c.y + 4, 36 * c.s, 13 * c.s, 0, 0, 6.2832);
      ctx.fill();
    }
  }

  function drawFarTrees(state) {
    ctx.fillStyle = state.phase === 'night' ? '#0e1f2e' : '#3a6b35';
    for (const t of state.farTrees) {
      ctx.beginPath();
      ctx.moveTo(t.x - t.w / 2, 168);
      ctx.lineTo(t.x, 168 - t.h);
      ctx.lineTo(t.x + t.w / 2, 168);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = state.phase === 'night' ? '#12293a' : '#2e5a2c';
    ctx.fillRect(0, 150, VIEW_W, 22);
  }

  function drawGround(state) {
    const g = ctx.createLinearGradient(0, 150, 0, VIEW_H);
    if (state.phase === 'night') {
      g.addColorStop(0, '#16281c'); g.addColorStop(1, '#0e1c12');
    } else if (state.phase === 'dusk') {
      g.addColorStop(0, '#5d7a3a'); g.addColorStop(1, '#4a5a2e');
    } else {
      g.addColorStop(0, PALETTE.grassB); g.addColorStop(1, PALETTE.grassA);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 150, VIEW_W, VIEW_H - 150);
    // Bercak tanah + rumput bergoyang.
    for (let i = 0; i < 24; i += 1) {
      const x = hash2(i, 21) * VIEW_W;
      const y = 200 + hash2(i, 22) * 480;
      ctx.fillStyle = 'rgba(107,74,42,0.25)';
      ctx.beginPath(); ctx.ellipse(x, y, 26 + hash2(i, 23) * 30, 8, 0, 0, 6.2832); ctx.fill();
    }
    for (const gr of state.grass) {
      const sw = hashSway(gr.x, state.t);
      ctx.strokeStyle = state.phase === 'night' ? '#2c4a2e' : '#6da34e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gr.x, gr.y);
      ctx.lineTo(gr.x + sw, gr.y - 9);
      ctx.moveTo(gr.x + 4, gr.y);
      ctx.lineTo(gr.x + 4 + sw, gr.y - 7);
      ctx.stroke();
    }
    for (const f of state.flowers) {
      ctx.fillStyle = f.c;
      ctx.beginPath(); ctx.arc(f.x, f.y, 3, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#f5eeda';
      ctx.beginPath(); ctx.arc(f.x, f.y, 1.2, 0, 6.2832); ctx.fill();
    }
    for (const m of state.mushrooms) {
      ctx.fillStyle = '#e8e0c8';
      ctx.fillRect(m.x - 2, m.y - 6, 4, 7);
      ctx.fillStyle = '#c94f4f';
      ctx.beginPath(); ctx.arc(m.x, m.y - 6, 6, Math.PI, 0); ctx.fill();
    }
    for (const log of state.logs) {
      ctx.save();
      ctx.translate(log.x, log.y);
      ctx.rotate(log.a);
      ctx.fillStyle = '#7a5230';
      ctx.fillRect(-log.len / 2, -7, log.len, 14);
      ctx.fillStyle = '#a9713d';
      ctx.beginPath(); ctx.arc(-log.len / 2, 0, 7, 0, 6.2832); ctx.fill();
      ctx.restore();
    }
  }

  function drawLake(state) {
    const night = state.phase === 'night';
    const g = ctx.createLinearGradient(LAKE.x0, LAKE.y0, LAKE.x0, LAKE.y1);
    g.addColorStop(0, night ? PALETTE.lakeNight : PALETTE.lake);
    g.addColorStop(1, night ? '#0e2438' : '#2a6b6b');
    ctx.fillStyle = g;
    ctx.fillRect(LAKE.x0, LAKE.y0, LAKE.x1 - LAKE.x0, LAKE.y1 - LAKE.y0);
    // Refleksi langit + riak.
    ctx.fillStyle = night ? 'rgba(180,200,230,0.10)' : 'rgba(255,227,163,0.20)';
    ctx.fillRect(LAKE.x0, LAKE.y0, LAKE.x1 - LAKE.x0, 26);
    ctx.strokeStyle = night ? 'rgba(200,220,255,0.25)' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i += 1) {
      const ry = LAKE.y0 + 40 + i * 26;
      const off = Math.sin(state.t * 0.7 + i * 1.7) * 10;
      ctx.beginPath();
      ctx.moveTo(LAKE.x0 + 20 + off, ry);
      ctx.quadraticCurveTo(LAKE.x0 + 150, ry + 4, LAKE.x1 - 20 + off, ry);
      ctx.stroke();
    }
    // Ikan melompat berkala.
    for (const f of state.fish) {
      const cyc = (state.t + f.ph) % 9;
      if (cyc < 1.2) {
        const k = cyc / 1.2;
        const fx = f.x + Math.sin(f.ph) * 20;
        const fy = f.y - Math.sin(k * Math.PI) * 34;
        ctx.fillStyle = '#d9e8e8';
        ctx.beginPath(); ctx.ellipse(fx, fy, 7, 3.5, -0.5, 0, 6.2832); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath(); ctx.arc(f.x, f.y, 10 + k * 14, 0, 6.2832); ctx.stroke();
      }
    }
    // Pantai.
    ctx.fillStyle = '#c9b183';
    ctx.fillRect(LAKE.x1 - 6, LAKE.y0, 10, LAKE.y1 - LAKE.y0);
  }

  function drawTree(state, t) {
    const sway = Math.sin(state.t * 0.9 + t.sway) * 2;
    const trunk = '#6b4a2a';
    const leaf = state.phase === 'night' ? '#1e3a24' : (t.y > 480 ? '#3f6b2f' : '#4d7a3a');
    ctx.fillStyle = trunk;
    ctx.fillRect(t.x - 4 + sway * 0.3, t.y - t.h * 0.45, 8, t.h * 0.45);
    ctx.fillStyle = leaf;
    ctx.beginPath();
    ctx.moveTo(t.x - t.h * 0.32 + sway, t.y - t.h * 0.35);
    ctx.lineTo(t.x + sway, t.y - t.h);
    ctx.lineTo(t.x + t.h * 0.32 + sway, t.y - t.h * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(t.x - t.h * 0.26 + sway, t.y - t.h * 0.55);
    ctx.lineTo(t.x + sway, t.y - t.h * 1.05);
    ctx.lineTo(t.x + t.h * 0.26 + sway, t.y - t.h * 0.55);
    ctx.closePath();
    ctx.fill();
    // Bayangan panjang saat senja.
    if (state.phase === 'dusk') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(t.x + 34, t.y + 4, 30, 5, 0, 0, 6.2832);
      ctx.fill();
    }
  }

  function drawWorld(state) {
    // Urutan gambar: dari belakang ke depan.
    const sorted = [...state.trees].sort((a, b) => a.y - b.y);
    for (const t of sorted) if (t.alive) drawTree(state, t);
    for (const s of state.stumps) {
      ctx.fillStyle = '#8a6a42';
      ctx.beginPath(); ctx.ellipse(s.x, s.y, 10, 5, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#c9a06a';
      ctx.beginPath(); ctx.ellipse(s.x, s.y - 1, 7, 3.5, 0, 0, 6.2832); ctx.fill();
      // Tunas duri — benih twist yang kelihatan di shot siang: 3 duri
      // ungu setinggi 18px + ring samar di pangkal tunggul.
      if (!s.grown) {
        ctx.strokeStyle = PALETTE.thornTip;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(s.x - 5, s.y - 2); ctx.lineTo(s.x - 7, s.y - 18);
        ctx.moveTo(s.x, s.y - 2); ctx.lineTo(s.x + 1, s.y - 20);
        ctx.moveTo(s.x + 5, s.y - 2); ctx.lineTo(s.x + 8, s.y - 17);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(138,74,154,0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(s.x, s.y + 1, 13, 5, 0, 0, 6.2832); ctx.stroke();
      }
    }
    for (const b of state.bushes) {
      const sway = Math.sin(state.t * 0.9 + b.sway) * 2;
      ctx.fillStyle = state.phase === 'night' ? '#1c3620' : '#3c6b2e';
      ctx.beginPath(); ctx.arc(b.x + sway, b.y - 8, 16, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(b.x + 12 + sway, b.y - 4, 11, 0, 6.2832); ctx.fill();
      if (b.berries > 0) {
        ctx.fillStyle = '#c94f6d';
        for (let i = 0; i < b.berries; i += 1) {
          ctx.beginPath(); ctx.arc(b.x - 8 + i * 8 + sway, b.y - 12 - (i % 2) * 5, 3, 0, 6.2832); ctx.fill();
        }
      }
    }
    for (const r of state.rocks) {
      if (r.spent) continue;
      ctx.fillStyle = '#8a8f94';
      ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.7, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#b9bec2';
      ctx.beginPath(); ctx.ellipse(r.x - r.r * 0.25, r.y - r.r * 0.3, r.r * 0.4, r.r * 0.25, 0, 0, 6.2832); ctx.fill();
    }
    // Semak duri: ungu gelap, ujung menyala samar, bergoyang.
    for (const t of state.thorns) {
      if (t.dead) {
        // Duri yang terbakar meninggalkan tunggul hangus + bara kecil —
        // jejak "api bakar duri" yang kelihatan di shot fajar.
        ctx.strokeStyle = '#241a20';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(t.x - 8, t.y + 2); ctx.lineTo(t.x - 10, t.y - 12);
        ctx.moveTo(t.x + 2, t.y + 2); ctx.lineTo(t.x + 3, t.y - 14);
        ctx.moveTo(t.x + 10, t.y + 2); ctx.lineTo(t.x + 12, t.y - 10);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,179,71,0.9)';
        ctx.beginPath(); ctx.arc(t.x + 3, t.y - 14, 3, 0, 6.2832); ctx.fill();
        ctx.fillStyle = 'rgba(255,154,46,0.25)';
        ctx.beginPath(); ctx.arc(t.x + 3, t.y - 14, 7, 0, 6.2832); ctx.fill();
        continue;
      }
      const sw = Math.sin(state.t * 1.3 + t.sway) * 3;
      ctx.strokeStyle = PALETTE.thorn;
      ctx.lineWidth = 4;
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(t.x + i * 6, t.y + 4);
        ctx.quadraticCurveTo(t.x + i * 8 + sw, t.y - 16, t.x + i * 10 + sw, t.y - 30);
        ctx.stroke();
      }
      ctx.fillStyle = PALETTE.thornTip;
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath(); ctx.arc(t.x + i * 10 + sw, t.y - 30, 2.5, 0, 6.2832); ctx.fill();
      }
    }
    // Api unggun + pagar duri + jejak.
    for (const fp of state.footprints) {
      const age = state.t - fp.born;
      if (age > 8) continue;
      ctx.fillStyle = `rgba(60,40,20,${(0.35 * (1 - age / 8)).toFixed(2)})`;
      ctx.beginPath(); ctx.ellipse(fp.x, fp.y, 5, 3, 0, 0, 6.2832); ctx.fill();
    }
    for (const f of state.fences) {
      if (f.hp <= 0) continue;
      ctx.strokeStyle = '#3a2a1a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(f.x - 10, f.y + 8); ctx.lineTo(f.x - 6, f.y - 14);
      ctx.moveTo(f.x + 2, f.y + 8); ctx.lineTo(f.x + 6, f.y - 16);
      ctx.moveTo(f.x + 12, f.y + 8); ctx.lineTo(f.x + 14, f.y - 12);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.thornTip;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(f.x - 10, f.y - 4); ctx.lineTo(f.x + 14, f.y - 6); ctx.stroke();
      if (f.hp < 3) {
        ctx.fillStyle = '#e4572e';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(`x${f.hp}`, f.x - 6, f.y - 20);
      }
    }
    for (const f of state.fires) {
      const fl = 1 + Math.sin(state.t * 9 + f.x) * 0.15;
      // Ring jangkauan bakar duri (samar, garis putus) — batas "api bakar
      // duri" terbaca di screenshot malam.
      ctx.strokeStyle = 'rgba(255,154,46,0.28)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 12]);
      ctx.beginPath(); ctx.arc(f.x, f.y - 6, THORN_BURN_RADIUS, 0, 6.2832); ctx.stroke();
      ctx.setLineDash([]);
      const glow = ctx.createRadialGradient(f.x, f.y - 10, 4, f.x, f.y - 10, 120);
      glow.addColorStop(0, 'rgba(255,154,46,0.55)');
      glow.addColorStop(1, 'rgba(255,154,46,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(f.x - 120, f.y - 130, 240, 240);
      ctx.fillStyle = '#5a3a22';
      ctx.beginPath(); ctx.ellipse(f.x, f.y + 4, 22, 7, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = PALETTE.fire;
      ctx.beginPath();
      ctx.moveTo(f.x - 12, f.y + 2);
      ctx.quadraticCurveTo(f.x - 14, f.y - 22 * fl, f.x, f.y - 30 * fl);
      ctx.quadraticCurveTo(f.x + 14, f.y - 22 * fl, f.x + 12, f.y + 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(f.x - 6, f.y + 2);
      ctx.quadraticCurveTo(f.x - 7, f.y - 12 * fl, f.x, f.y - 18 * fl);
      ctx.quadraticCurveTo(f.x + 7, f.y - 12 * fl, f.x + 6, f.y + 2);
      ctx.closePath(); ctx.fill();
      // Asap naik.
      ctx.fillStyle = 'rgba(200,200,200,0.35)';
      for (let i = 0; i < 3; i += 1) {
        const sy = f.y - 34 - ((state.t * 22 + i * 26) % 70);
        const sx = f.x + Math.sin(state.t + i * 2) * 6 + (sy % 12);
        ctx.beginPath(); ctx.arc(sx, sy, 5 + i * 2, 0, 6.2832); ctx.fill();
      }
      // Bara beterbangan.
      ctx.fillStyle = '#ffb347';
      for (let i = 0; i < 4; i += 1) {
        const ex = f.x + Math.sin(state.t * 3 + i * 1.9) * 26;
        const ey = f.y - 10 - ((state.t * 30 + i * 17) % 60);
        ctx.fillRect(ex, ey, 2, 2);
      }
    }
  }

  function drawCreatures(state) {
    // Kelinci.
    for (const r of state.rabbits) {
      if (r.caught) continue;
      ctx.fillStyle = '#d9c9a8';
      ctx.beginPath(); ctx.ellipse(r.x, r.y, 11, 8, 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(r.x + 9, r.y - 3, 6, 5, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#d9c9a8';
      ctx.fillRect(r.x + 5, r.y - 16, 3, 10);
      ctx.fillRect(r.x + 9, r.y - 16, 3, 10);
      ctx.fillStyle = '#c94f6d';
      ctx.beginPath(); ctx.arc(r.x + 13, r.y - 2, 1.5, 0, 6.2832); ctx.fill();
    }
    // Burung siang / kelelawar senja.
    if (state.phase === 'day' || state.phase === 'dusk') {
      ctx.strokeStyle = '#2c2c34';
      ctx.lineWidth = 2;
      for (const b of state.birds) {
        const bx = ((b.x + state.t * b.v) % (VIEW_W + 80)) - 40;
        const flap = Math.sin(state.t * 6 + b.ph) * 5;
        ctx.beginPath();
        ctx.moveTo(bx - 8, b.y + flap);
        ctx.quadraticCurveTo(bx, b.y - 3, bx + 8, b.y + flap);
        ctx.stroke();
      }
    }
    // Kupu-kupu siang.
    if (state.phase === 'day') {
      for (const b of state.butterflies) {
        const bx = b.x + Math.sin(state.t * 0.8 + b.ph) * 26;
        const by = b.y + Math.cos(state.t * 1.1 + b.ph) * 12;
        const flap = Math.max(0.6, Math.abs(Math.sin(state.t * 8 + b.ph)));
        ctx.fillStyle = b.c;
        ctx.beginPath(); ctx.ellipse(bx - 3 * flap, by, 4, 3, -0.4, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.ellipse(bx + 3 * flap, by, 4, 3, 0.4, 0, 6.2832); ctx.fill();
      }
    }
    // Kunang-kunang malam.
    if (state.phase === 'night' || state.phase === 'dusk') {
      for (const f of state.fireflies) {
        const fx = f.x + Math.sin(state.t * 0.5 + f.ph) * 18;
        const fy = f.y + Math.cos(state.t * 0.7 + f.ph) * 12;
        const a = 0.3 + 0.7 * Math.abs(Math.sin(state.t * 2 + f.ph));
        ctx.fillStyle = `rgba(207,232,107,${a.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(fx, fy, 2.2, 0, 6.2832); ctx.fill();
      }
    }
    // Serigala — badan abu-abu, mata kuning berpendar di malam hari.
    for (const w of state.wolves) {
      const dir = w.x < state.player.x ? 1 : -1;
      ctx.fillStyle = '#6b6f78';
      ctx.beginPath(); ctx.ellipse(w.x, w.y, 20, 11, 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(w.x + dir * 18, w.y - 6, 9, 7, 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.moveTo(w.x + dir * 14, w.y - 12); ctx.lineTo(w.x + dir * 16, w.y - 20); ctx.lineTo(w.x + dir * 20, w.y - 12); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(w.x - dir * 18, w.y - 4); ctx.lineTo(w.x - dir * 34, w.y - 12); ctx.lineTo(w.x - dir * 30, w.y + 2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5a5e66';
      ctx.lineWidth = 3;
      for (const lx of [-10, 0, 10]) {
        ctx.beginPath(); ctx.moveTo(w.x + lx, w.y + 8); ctx.lineTo(w.x + lx + Math.sin(state.t * 8 + w.x) * 4, w.y + 18); ctx.stroke();
      }
      const eyeGlow = state.phase === 'night' || state.phase === 'dusk';
      if (eyeGlow) {
        ctx.fillStyle = 'rgba(255,210,62,0.35)';
        ctx.beginPath(); ctx.arc(w.x + dir * 20, w.y - 7, 6, 0, 6.2832); ctx.fill();
      }
      ctx.fillStyle = PALETTE.wolfEye;
      ctx.beginPath(); ctx.arc(w.x + dir * 20, w.y - 7, 2.4, 0, 6.2832); ctx.fill();
    }
  }

  function drawPlayer(state) {
    const p = state.player;
    const night = state.phase === 'night' || state.phase === 'dusk';
    // Cahaya lentera saat bawa obor.
    if (p.hasTorch) {
      const glow = ctx.createRadialGradient(p.x, p.y, 6, p.x, p.y, 110);
      glow.addColorStop(0, 'rgba(255,190,80,0.4)');
      glow.addColorStop(1, 'rgba(255,190,80,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(p.x - 110, p.y - 110, 220, 220);
    }
    // Bayangan.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 16, 16, 5, 0, 0, 6.2832); ctx.fill();
    const bob = p.moving ? Math.sin(state.t * 10) * 2 : Math.sin(state.t * 2) * 1;
    // Jubah + tudung (sprite lebih besar dari v1: ~36px).
    ctx.fillStyle = '#7a4a8a';
    ctx.beginPath();
    ctx.moveTo(p.x - 13, p.y + 16);
    ctx.quadraticCurveTo(p.x - 15, p.y - 6, p.x, p.y - 12);
    ctx.quadraticCurveTo(p.x + 15, p.y - 6, p.x + 13, p.y + 16);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5d3570';
    ctx.beginPath(); ctx.arc(p.x, p.y - 12, 9, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#f5d7a1';
    ctx.beginPath(); ctx.arc(p.x + p.face * 3, p.y - 11, 5.5, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#2c2c34';
    ctx.beginPath(); ctx.arc(p.x + p.face * 5, p.y - 12, 1.4, 0, 6.2832); ctx.fill();
    // Kapak di tangan saat punya.
    if (p.hasAxe) {
      ctx.strokeStyle = '#8a6a42';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(p.x + p.face * 12, p.y - 2); ctx.lineTo(p.x + p.face * 18, p.y - 16); ctx.stroke();
      ctx.fillStyle = '#b9bec2';
      ctx.beginPath(); ctx.arc(p.x + p.face * 19, p.y - 17, 5, 0, 6.2832); ctx.fill();
    }
    // Progres menebang di atas kepala.
    if (p.chopTarget && p.chopProgress > 0) {
      const need = p.hasAxe ? 2 : 4;
      const k = clamp(p.chopProgress / need, 0, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(p.x - 16, p.y - 30, 32, 6);
      ctx.fillStyle = '#8fc35a';
      ctx.fillRect(p.x - 15, p.y - 29, 30 * k, 4);
    }
    // Hujan di atas pemain saat hujan.
    if (state.raining) {
      ctx.strokeStyle = 'rgba(200,220,255,0.55)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 60; i += 1) {
        const rx = (hash2(i, state.rainSeed) * VIEW_W + state.t * 60) % VIEW_W;
        const ry = (hash2(i, state.rainSeed + 5) * VIEW_H + state.t * 260) % VIEW_H;
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 3, ry + 12); ctx.stroke();
      }
    }
  }

  function drawNightDarkness(state) {
    if (state.phase !== 'night' && state.phase !== 'dusk') return;
    const darkK = state.phase === 'night' ? 0.45 : 0.24;
    dctx.clearRect(0, 0, VIEW_W, VIEW_H);
    dctx.fillStyle = `rgba(8,16,38,${darkK})`;
    dctx.fillRect(0, 0, VIEW_W, VIEW_H);
    dctx.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, a) => {
      const g = dctx.createRadialGradient(x, y, 4, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${a})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = g;
      dctx.beginPath(); dctx.arc(x, y, r, 0, 6.2832); dctx.fill();
    };
    for (const f of state.fires) hole(f.x, f.y - 10, 240, 0.95);
    if (state.player.hasTorch) hole(state.player.x, state.player.y, 120, 0.9);
    hole(950, 95, 130, 0.7); // bulan
    dctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(dark, 0, 0);
  }

  function meter(x, y, w, label, value, color) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x - 2, y - 2, w + 4, 16);
    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(x, y, w, 12);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.max(0, w * clamp(value / 100, 0, 1)), 12);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x, y - 4);
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(value)), x + w, y - 4);
    ctx.textAlign = 'left';
  }

  function drawHUD(state) {
    const p = state.player;
    // Panel atas.
    ctx.fillStyle = 'rgba(74,48,24,0.88)';
    ctx.fillRect(0, 0, VIEW_W, 64);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, 64, VIEW_W, 3);
    meter(16, 26, 150, 'NYAWA', p.hp, PALETTE.hp);
    meter(182, 26, 150, 'LAPAR', p.hunger, PALETTE.hunger);
    meter(348, 26, 150, 'HANGAT', p.warmth, PALETTE.warmth);
    // Jam fase + hari: siklus 100 detik = 06:00 -> 06:00 esok.
    const inDay = state.t % 100;
    const phaseName = { day: 'SIANG', dusk: 'SENJA', night: 'MALAM', dawn: 'FAJAR' }[state.phase];
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`HARI ${dayNumber(state.t)} · ${phaseName}`, 640, 30);
    ctx.font = '13px sans-serif';
    const hh = Math.floor((6 + inDay * 0.24) % 24);
    ctx.fillText(`jam ${String(hh).padStart(2, '0')}:00  ·  Malam ${Math.min(3, dayNumber(state.t))}/3`, 640, 50);
    // Skor + objektif.
    ctx.textAlign = 'right';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`SKOR ${Math.round(state.score)}`, 1264, 30);
    ctx.font = '13px sans-serif';
    ctx.fillText(`Terbaik ${state.best}`, 1264, 50);
    ctx.textAlign = 'left';
    // Baris objektif di bawah panel (ukur dengan font yang dipakai).
    ctx.font = 'bold 13px sans-serif';
    const obj = state.phase === 'night'
      ? `Bertahan! Serigala malam ini: ${state.wolvesTonight} — tetap dekat api`
      : state.won ? 'Kamu bertahan 3 malam!' : 'Kumpulkan kayu & batu — craft sebelum malam';
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(16, 74, ctx.measureText(obj).width + 24, 24);
    ctx.fillStyle = '#ffe3a3';
    ctx.fillText(obj, 28, 90);
    if (state.phase === 'night') {
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(`SERIGALA: ${state.wolves.length}`, 1080, 90);
    }
    // Inventory bawah kiri + badge (panel dilebarkan supaya badge muat).
    const invY = VIEW_H - 64;
    ctx.fillStyle = 'rgba(74,48,24,0.88)';
    ctx.fillRect(16, invY, 336, 48);
    SLOT_DEFS.forEach((s, i) => {
      const x = 28 + i * 56;
      ctx.fillStyle = '#2c1e10';
      ctx.fillRect(x, invY + 8, 44, 32);
      ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(x + 12, invY + 24, 7, 0, 6.2832); ctx.fill();
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(String(state.inv[s.kind] || 0), x + 24, invY + 28);
      ctx.font = '9px sans-serif';
      ctx.fillText(s.label, x + 2, invY + 46);
    });
    // Badge kapak / obor.
    ctx.fillStyle = p.hasAxe ? '#8fc35a' : '#5a4a38';
    ctx.fillRect(318, invY + 8, 26, 14);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('KPK', 320, invY + 19);
    // Hotbar craft bawah kanan.
    const hx = VIEW_W - 16 - RECIPES.length * 128;
    RECIPES.forEach((r, i) => {
      const x = hx + i * 128;
      const afford = (state.inv.wood >= (r.cost.wood || 0)) && (state.inv.stone >= (r.cost.stone || 0));
      const owned = (r.id === 'axe' && p.hasAxe) || (r.id === 'torch' && p.hasTorch);
      ctx.fillStyle = owned ? 'rgba(143,195,90,0.85)' : afford ? 'rgba(74,48,24,0.92)' : 'rgba(40,28,16,0.85)';
      ctx.fillRect(x, invY, 120, 48);
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`[${r.key}] ${r.name}`, x + 8, invY + 16);
      ctx.font = '11px sans-serif';
      ctx.fillText(`${r.cost.wood}K ${r.cost.stone}B`, x + 8, invY + 32);
      ctx.font = '10px sans-serif';
      ctx.fillStyle = '#d9cba6';
      ctx.fillText(owned ? 'DIMILIKI' : r.desc, x + 8, invY + 44);
    });
    // Petunjuk tombol di bawah tengah (ukur dulu supaya tidak menabrak hotbar).
    const help = 'WASD gerak · E kumpul · 1-4 craft · Q masak · F/R makan';
    ctx.font = '12px sans-serif';
    const helpW = ctx.measureText(help).width + 24;
    const helpX = 560 - helpW / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(helpX, invY + 12, helpW, 24);
    ctx.fillStyle = '#f5eeda';
    ctx.textAlign = 'center';
    ctx.fillText(help, 560, invY + 28);
    ctx.textAlign = 'left';
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(20,14,8,0.82)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#a9713d';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
  }

  function drawTitle(state) {
    drawSky(state);
    drawFarTrees(state);
    drawGround(state);
    drawLake(state);
    drawWorld(state);
    drawCreatures(state);
    // Panel judul.
    panel(340, 150, 600, 330);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('SENJA RIMBA', 640, 230);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Hutan yang Membalas', 640, 268);
    ctx.font = '15px sans-serif';
    ctx.fillText('Siang kamu menebang hutan. Malam hutan menebangmu.', 640, 300);
    ctx.fillText('Bangun api unggun — satu-satunya yang membakar duri.', 640, 324);
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = '#ffe3a3';
    ctx.fillText('MISI: Bertahan 3 malam di tepi danau', 640, 356);
    ctx.font = '14px sans-serif';
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText('WASD gerak · E kumpul / tebang · 1-4 craft · Q masak · F/R makan', 640, 392);
    ctx.fillText('Terbaik: ' + state.best + '   ·   Tekan ENTER untuk mulai', 640, 420);
    ctx.fillStyle = '#8fc35a';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('▶  MULAI', 640, 456);
    ctx.textAlign = 'left';
  }

  function drawEnd(state, won) {
    const s = finalStats(state);
    panel(390, 140, 500, 380);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? '#ffb347' : '#e4572e';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(won ? 'BERTAHAN 3 MALAM!' : 'KAMU TIDAK BERTAHAN', 640, 205);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '16px sans-serif';
    ctx.fillText(won ? 'Fajar ketiga terbit — hutan kembali tenang.' : 'Hutan menang kali ini. Coba lagi.', 640, 240);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`SKOR AKHIR: ${s.score}`, 640, 285);
    ctx.font = '15px sans-serif';
    const rows = [
      `Kayu dikumpulkan: ${s.wood} · Batu: ${s.stone}`,
      `Api unggun dibangun: ${s.fires} · Pagar utuh: ${s.fences}`,
      `Serigala malam terakhir: ${s.wolves} · Duri tersisa: ${s.thorns}`,
      `Terbaik: ${state.best}`,
    ];
    rows.forEach((r, i) => ctx.fillText(r, 640, 320 + i * 26));
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = '#ffe3a3';
    ctx.fillText('Tekan ENTER untuk main lagi', 640, 480);
    ctx.textAlign = 'left';
  }

  function drawCraftPanel(state) {
    if (!state.craftOpen) return;
    const p = state.player;
    panel(800, 130, 400, 300);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('CRAFT — tekan 1-4', 824, 164);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '13px sans-serif';
    ctx.fillText('Kayu: ' + state.inv.wood + '   Batu: ' + state.inv.stone, 824, 188);
    RECIPES.forEach((r, i) => {
      const y = 214 + i * 48;
      const afford = state.inv.wood >= (r.cost.wood || 0) && state.inv.stone >= (r.cost.stone || 0);
      const owned = (r.id === 'axe' && p.hasAxe) || (r.id === 'torch' && p.hasTorch);
      ctx.fillStyle = owned ? 'rgba(143,195,90,0.25)' : afford ? 'rgba(255,227,163,0.12)' : 'rgba(0,0,0,0.25)';
      ctx.fillRect(824, y - 18, 352, 40);
      ctx.fillStyle = owned ? '#8fc35a' : afford ? '#ffe3a3' : '#9a8a70';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(`[${r.key}] ${r.name} — ${r.cost.wood}K ${r.cost.stone}B`, 834, y);
      ctx.fillStyle = '#d9cba6';
      ctx.font = '13px sans-serif';
      ctx.fillText(owned ? 'DIMILIKI' : r.desc, 834, y + 18);
    });
    ctx.fillStyle = '#9a8a70';
    ctx.font = '12px sans-serif';
    ctx.fillText('C tutup panel · Q masak daging di dekat api', 824, 414);
    ctx.textAlign = 'left';
  }

  function draw(state, screen) {
    // Hujan ditentukan dari waktu dunia (deterministik) — satu sumber:
    // decor.js ambientAt (dulu ada rumus kedua di sini yang bertentangan).
    const amb = ambientAt(state, state.t);
    state.raining = amb.raining;
    state.rainSeed = amb.rainSeed;
    if (screen === SCREEN_TITLE) {
      drawTitle(state);
      return;
    }
    drawSky(state);
    drawFarTrees(state);
    drawGround(state);
    drawLake(state);
    drawWorld(state);
    drawCreatures(state);
    drawPlayer(state);
    drawNightDarkness(state);
    drawHUD(state);
    drawCraftPanel(state);
    if (screen === SCREEN_PAUSED) {
      panel(490, 280, 300, 110);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('JEDA', 640, 325);
      ctx.font = '14px sans-serif';
      ctx.fillText('Tekan P / Enter untuk lanjut', 640, 355);
      ctx.textAlign = 'left';
    } else if (screen === SCREEN_WIN) {
      drawEnd(state, true);
    } else if (screen === SCREEN_OVER) {
      drawEnd(state, false);
    }
  }

  return { draw };
}
