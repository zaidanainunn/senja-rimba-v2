// Senja Rimba v2 — entry point game.
//  - ?shot=<menu|day|dusk|dawn>&seed=N : staging deterministik satu frame
//    untuk screenshot (tanpa wall clock, tanpa loop).
//  - tanpa param: game live (title -> main -> menang/kalah).
import { createWorld, stepWorld } from './world.js';
import { createRenderer, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER, SCREEN_WIN } from './render.js';
import { stepFrame, stageShot } from './shots.js';
import { createInput } from './input.js';
import { ensureAudio, setMuted, isMuted, playPickup, playChop, playCraft, playBite, playWin, playLose, startFireSound } from './audio.js';
import { STEP, phaseAt } from './config.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = params.get('seed');
const seed = seedParam ? parseInt(seedParam, 10) || 11 : 11;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
let world = createWorld(seed);
const renderer = createRenderer(canvas);

let screen = SCREEN_TITLE;
let last = performance.now();
let acc = 0;

export function readBest() {
  try {
    return Number(window.localStorage.getItem('senja-rimba-best-v2') || 0) || 0;
  } catch {
    return 0;
  }
}

export function saveBest(score) {
  try {
    if (score > readBest()) window.localStorage.setItem('senja-rimba-best-v2', String(score));
  } catch {
    // localStorage tidak tersedia — skor tetap jalan.
  }
}

world.best = readBest();

export function announce(msg) {
  if (status) status.textContent = msg;
}

function paint() {
  renderer.draw(world, screen);
}

function playEventSounds(events) {
  for (const e of events) {
    if (e.kind === 'gather-wood' || e.kind === 'gather-stone') playChop();
    else if (e.kind === 'gather-berry' || e.kind === 'gather-rabbit') playPickup();
    else if (e.kind && e.kind.startsWith('craft-')) { playCraft(); startFireSound(); }
    else if (e.kind === 'wolf-bite') playBite();
    else if (e.kind === 'win') playWin();
    else if (e.kind === 'game-over') playLose();
  }
}

export function runShot(name) {
  const staged = stageShot(world, name);
  screen = staged.screen;
  world.best = readBest();
  paint();
  announce(`shot ${name} · seed ${seed}`);
  window.__shotReady = true;
}

function startGame() {
  world = createWorld(seed);
  world.best = readBest();
  screen = SCREEN_PLAY;
  acc = 0;
  announce('Hari 1 — kumpulkan kayu dan batu, craft sebelum malam');
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  const input = keyboard;
  const pressed = input.takePressed();
  const mv = input.move();

  if (pressed.has('mute')) {
    setMuted(!isMuted());
    announce(isMuted() ? 'Suara mati' : 'Suara hidup');
  }

  if (screen === SCREEN_TITLE) {
    world.t += dt * 0.4;
    world.phase = phaseAt(world.t);
    if (pressed.has('confirm')) {
      ensureAudio();
      startGame();
    }
  } else if (screen === SCREEN_PLAY) {
    if (pressed.has('pause')) {
      screen = SCREEN_PAUSED;
    } else {
      if (pressed.has('craft-panel')) world.craftOpen = !world.craftOpen;
      let craftId = null;
      if (pressed.has('craft-1')) craftId = 'axe';
      else if (pressed.has('craft-2')) craftId = 'fire';
      else if (pressed.has('craft-3')) craftId = 'fence';
      else if (pressed.has('craft-4')) craftId = 'torch';
      const act = {
        mx: mv.mx, my: mv.my,
        interact: input.interactHeld(),
        craftId,
        cook: pressed.has('cook'),
        eatBerry: pressed.has('eat-berry'),
        eatCooked: pressed.has('eat-cooked'),
      };
      acc += dt;
      while (acc >= STEP) {
        const events = stepFrame(world, STEP, act);
        playEventSounds(events);
        acc -= STEP;
        if (world.won) {
          screen = SCREEN_WIN;
          saveBest(world.score);
          world.best = readBest();
          break;
        }
        if (world.over) {
          screen = SCREEN_OVER;
          saveBest(world.score);
          world.best = readBest();
          break;
        }
      }
    }
  } else if (screen === SCREEN_PAUSED) {
    if (pressed.has('pause') || pressed.has('confirm')) screen = SCREEN_PLAY;
  } else if (screen === SCREEN_OVER || screen === SCREEN_WIN) {
    world.t += dt * 0.25;
    if (pressed.has('confirm')) startGame();
  }
  paint();
}

const keyboard = createInput();

if (shot) {
  runShot(shot);
} else {
  announce('Senja Rimba — tekan Enter untuk mulai');
  requestAnimationFrame(frame);
}
