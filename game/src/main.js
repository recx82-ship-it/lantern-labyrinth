// Lantern Labyrinth — game state, input and the main loop.
// You are the lantern keeper: find the brass key down a side passage,
// gather embers to keep your lantern fed, dodge the oil-stealing wisps,
// and reach the exit portal. Every run is timed and every step counted;
// the explorer's map fills in cell by cell as you walk.

import { CHAMBERS, DIRS, findPath, generateChamber, key } from './maze.js';
import { LanternAudio } from './audio.js';
import { MAZE, PANEL, cellCenter, draw, mazeGeometry } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 12) || 12;
const audio = new LanternAudio();

const state = {
  mode: 'title', level: 0, seed,
  chamber: null, player: null, wisps: [],
  explored: new Set(), exploredPct: 0,
  time: 0, steps: 0, embersGot: 0, hasKey: false, oil: 1, score: 0, stars: 0,
  path: [], particles: [], buttons: [], message: '', messageT: 0,
  mouse: { x: -99, y: -99 }, moving: false, revealAll: true, flash: 0,
  invuln: 0, bumpT: 0, lockedT: 0, totalTime: 0, totalSteps: 0, muted: false,
};
const held = [];
let shiftHeld = false;

function refreshButtons() {
  const cx = MAZE.x + MAZE.w / 2;
  if (state.mode === 'title') {
    state.buttons = [
      { id: 'begin', x: cx - 170, y: 492, w: 340, h: 64, label: '▶  BEGIN THE LABYRINTH', sub: 'Enter — Chamber 1: The Ember Gate', primary: true, big: true },
      ...CHAMBERS.map((c, i) => ({
        id: `level-${i}`, x: cx - 260 + i * 108, y: 578, w: 96, h: 44,
        label: `Ch. ${i + 1}`, sub: `${c.cols}×${c.rows}`,
      })),
    ];
  } else if (state.mode === 'won') {
    state.buttons = [
      { id: 'next', x: cx - 170, y: 560, w: 340, h: 60, label: state.level >= 4 ? '↻  PLAY AGAIN' : `▶  CHAMBER ${state.level + 2}: ${CHAMBERS[state.level + 1].name.toUpperCase()}`, sub: 'Enter', primary: true },
      { id: 'replay', x: cx - 110, y: 632, w: 220, h: 42, label: '↻  Replay chamber', sub: 'R' },
    ];
  } else if (state.mode === 'paused') {
    state.buttons = [
      { id: 'resume', x: cx - 140, y: 446, w: 280, h: 58, label: '▶  RESUME', sub: 'P', primary: true, big: true },
      { id: 'restart', x: cx - 110, y: 520, w: 220, h: 44, label: '↻  Restart chamber', sub: 'R' },
    ];
  } else {
    const y = PANEL.y + PANEL.h - 44;
    state.buttons = [
      { id: 'pause', x: PANEL.x + 18, y, w: 88, h: 34, label: '⏸ Pause' },
      { id: 'mute', x: PANEL.x + 114, y, w: 88, h: 34, label: state.muted ? '🔇 Muted' : '🔊 Sound' },
      { id: 'restart', x: PANEL.x + 210, y, w: 84, h: 34, label: '↻ Restart' },
    ];
  }
}

function say(message, seconds = 3.2) {
  state.message = message;
  state.messageT = seconds;
}

function revealAround(cx, cy) {
  const { cols, rows } = state.chamber;
  for (let y = Math.max(0, cy - 2); y <= Math.min(rows - 1, cy + 2); y++) {
    for (let x = Math.max(0, cx - 2); x <= Math.min(cols - 1, cx + 2); x++) {
      if (Math.hypot(x - cx, y - cy) <= 2.45) state.explored.add(key(x, y));
    }
  }
  state.exploredPct = Math.round((state.explored.size / (cols * rows)) * 100);
  state.score = state.embersGot * 150 + state.explored.size * 2 + (state.hasKey ? 250 : 0);
}

function burst(cx, cy, color, n = 16) {
  const geo = mazeGeometry(state.chamber);
  const c = cellCenter(geo, cx, cy);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const sp = 28 + Math.random() * 70;
    state.particles.push({
      x: c.x, y: c.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 24,
      r: 2 + Math.random() * 2.6, life: 1, color,
    });
  }
}

function loadChamber(level, mode = 'playing') {
  state.level = Math.max(0, Math.min(CHAMBERS.length - 1, level));
  state.chamber = generateChamber(seed, state.level);
  const s = state.chamber.start;
  state.player = { cx: s.x, cy: s.y, px: s.x, py: s.y, tx: s.x, ty: s.y, face: 1 };
  state.wisps = state.chamber.wispStarts.map((w, i) => ({
    cx: w.x, cy: w.y, px: w.x, py: w.y, tx: w.x, ty: w.y,
    phase: i * 2.1, home: { ...w }, path: [],
  }));
  state.explored = new Set();
  state.time = 0; state.steps = 0; state.embersGot = 0;
  state.hasKey = false; state.oil = 1; state.score = 0; state.stars = 0;
  state.path = []; state.particles = []; state.flash = 0; state.invuln = 0;
  state.mode = mode;
  state.revealAll = mode === 'title';
  revealAround(s.x, s.y);
  refreshButtons();
}

function enterCell(x, y, { instant = false } = {}) {
  const { chamber } = state;
  revealAround(x, y);
  for (const e of chamber.embers) {
    if (!e.taken && e.x === x && e.y === y) {
      e.taken = true;
      state.embersGot += 1;
      state.oil = Math.min(1, state.oil + 0.2);
      if (!instant) { audio.ember(state.embersGot); burst(x, y, '#ffb36b', 14); }
      if (!instant) say(`🔥 Ember gathered! Lantern oil refilled (${state.embersGot}/${chamber.embers.length})`);
    }
  }
  if (!state.hasKey && chamber.keyCell.x === x && chamber.keyCell.y === y) {
    state.hasKey = true;
    if (!instant) {
      audio.key(); audio.unlockPortal();
      burst(x, y, '#ffcf5e', 26);
      say('🗝 Brass key found! The ★ EXIT portal is open — follow the beacon!');
    }
  }
  revealAround(x, y); // score picks up key/ember bonuses
  if (chamber.exit.x === x && chamber.exit.y === y) {
    if (state.hasKey) winChamber(instant);
    else if (!instant && state.lockedT <= 0) {
      state.lockedT = 2.5;
      audio.locked();
      say('🔒 The exit portal is locked — find the 🗝 brass key first!');
    }
  }
}

function winChamber(instant = false) {
  const { chamber } = state;
  const toKey = findPath(chamber, chamber.start.x, chamber.start.y, chamber.keyCell.x, chamber.keyCell.y).length - 1;
  const toExit = findPath(chamber, chamber.keyCell.x, chamber.keyCell.y, chamber.exit.x, chamber.exit.y).length - 1;
  const optimal = Math.max(1, toKey + toExit);
  const ratio = state.steps / optimal;
  state.stars = ratio <= 1.45 ? 3 : ratio <= 2.3 ? 2 : 1;
  state.score += 500 + state.stars * 200 + Math.max(0, Math.round(600 - state.time * 2));
  state.mode = 'won';
  state.path = [];
  if (!instant) {
    audio.win();
    burst(chamber.exit.x, chamber.exit.y, '#6effdc', 42);
    burst(chamber.exit.x, chamber.exit.y, '#ffd166', 30);
  }
  refreshButtons();
}

function canGo(x, y, dir) {
  return !state.chamber.cells[y * state.chamber.cols + x].walls[dir.wall];
}

function stepPlayer(dt) {
  const p = state.player;
  const speed = (shiftHeld ? 7.2 : 4.7) * (state.oil <= 0.02 ? 0.72 : 1);
  if (p.px === p.tx && p.py === p.ty) {
    // At a cell centre: choose the next step.
    let dir = null;
    if (held.length) {
      dir = DIRS.find((d) => d.name === held[held.length - 1]);
      state.path = [];
      if (dir && !canGo(p.cx, p.cy, dir)) {
        if (state.bumpT <= 0) { audio.bump(); state.bumpT = 0.35; }
        dir = null;
      }
    } else if (state.path.length) {
      const next = state.path[0];
      dir = DIRS.find((d) => p.cx + d.dx === next.x && p.cy + d.dy === next.y);
      if (dir && canGo(p.cx, p.cy, dir)) state.path.shift();
      else { state.path = []; dir = null; }
    }
    if (!dir) { state.moving = false; return; }
    p.tx = p.cx + dir.dx; p.ty = p.cy + dir.dy;
    if (dir.dx) p.face = dir.dx;
  }
  state.moving = true;
  const dx = p.tx - p.px, dy = p.ty - p.py;
  const dist = Math.hypot(dx, dy);
  const move = speed * dt;
  if (move >= dist) {
    p.px = p.tx; p.py = p.ty;
    p.cx = p.tx; p.cy = p.ty;
    state.steps += 1;
    audio.step(state.steps % 2 === 0);
    enterCell(p.cx, p.cy);
  } else {
    p.px += (dx / dist) * move;
    p.py += (dy / dist) * move;
  }
}

function stepWisps(dt) {
  const p = state.player;
  for (const w of state.wisps) {
    if (w.px === w.tx && w.py === w.ty) {
      w.cx = w.tx; w.cy = w.ty;
      // Wisps drift toward the keeper, but slowly — a fair chase.
      const hunt = findPath(state.chamber, w.cx, w.cy, p.cx, p.cy);
      let next = null;
      if (hunt.length > 1 && Math.random() < 0.82) next = hunt[1];
      else {
        const open = DIRS.filter((d) => canGo(w.cx, w.cy, d));
        if (open.length) {
          const d = open[Math.floor(Math.random() * open.length)];
          next = { x: w.cx + d.dx, y: w.cy + d.dy };
        }
      }
      if (next) { w.tx = next.x; w.ty = next.y; }
    }
    const dx = w.tx - w.px, dy = w.ty - w.py;
    const dist = Math.hypot(dx, dy);
    const move = 1.85 * dt;
    if (dist > 0) {
      if (move >= dist) { w.px = w.tx; w.py = w.ty; }
      else { w.px += (dx / dist) * move; w.py += (dy / dist) * move; }
    }
    if (state.invuln <= 0 && Math.hypot(w.px - p.px, w.py - p.py) < 0.45) {
      state.invuln = 2.5;
      state.flash = 1;
      state.oil = Math.max(0.04, state.oil - 0.28);
      state.time += 5;
      audio.wisp();
      burst(p.cx, p.cy, '#aee9ff', 20);
      say('👻 A wisp stole your lantern oil! +5s on the clock — embers refill it.');
      w.cx = w.home.x; w.cy = w.home.y; w.px = w.home.x; w.py = w.home.y; w.tx = w.home.x; w.ty = w.home.y;
    }
  }
}

function update(dt) {
  state.messageT = Math.max(0, state.messageT - dt);
  state.flash = Math.max(0, state.flash - dt * 2.2);
  state.bumpT = Math.max(0, state.bumpT - dt);
  state.lockedT = Math.max(0, state.lockedT - dt);
  for (const pt of state.particles) {
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    pt.vy -= 26 * dt; pt.life -= dt * 0.9;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  if (state.mode !== 'playing') return;
  state.time += dt;
  state.invuln = Math.max(0, state.invuln - dt);
  state.oil = Math.max(0, state.oil - dt * 0.0075);
  if (state.oil <= 0.02 && state.messageT <= 0) {
    say('🏮 Your lantern is nearly out — gather 🔥 embers to refill it!');
  }
  stepPlayer(dt);
  if (state.mode === 'playing') stepWisps(dt);
}

// ---- Input ---------------------------------------------------------------
const KEY_DIRS = {
  ArrowUp: 'north', KeyW: 'north', ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south', ArrowLeft: 'west', KeyA: 'west',
};
window.addEventListener('keydown', (ev) => {
  audio.unlock();
  if (KEY_DIRS[ev.code]) {
    ev.preventDefault();
    const name = KEY_DIRS[ev.code];
    if (!held.includes(name)) held.push(name);
    if (state.mode === 'title') startRun(state.level);
  } else if (ev.code === 'ShiftLeft' || ev.code === 'ShiftRight') shiftHeld = true;
  else if (ev.code === 'Enter' || ev.code === 'Space') {
    ev.preventDefault();
    if (state.mode === 'title') startRun(state.level);
    else if (state.mode === 'won') nextChamber();
  } else if (ev.code === 'KeyP' || ev.code === 'Escape') togglePause();
  else if (ev.code === 'KeyM') toggleMute();
  else if (ev.code === 'KeyR' && state.mode !== 'title') restart();
});
window.addEventListener('keyup', (ev) => {
  if (KEY_DIRS[ev.code]) {
    const i = held.indexOf(KEY_DIRS[ev.code]);
    if (i >= 0) held.splice(i, 1);
  }
  if (ev.code === 'ShiftLeft' || ev.code === 'ShiftRight') shiftHeld = false;
});

function canvasPos(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * (1280 / r.width), y: (ev.clientY - r.top) * (720 / r.height) };
}
canvas.addEventListener('mousemove', (ev) => { state.mouse = canvasPos(ev); });
canvas.addEventListener('click', (ev) => {
  audio.unlock();
  const pos = canvasPos(ev);
  const button = state.buttons.find((b) => pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h);
  if (button) { pressButton(button.id); return; }
  if (state.mode !== 'playing') return;
  const geo = mazeGeometry(state.chamber);
  const cx = Math.floor((pos.x - geo.ox) / geo.cs);
  const cy = Math.floor((pos.y - geo.oy) / geo.cs);
  if (cx < 0 || cy < 0 || cx >= state.chamber.cols || cy >= state.chamber.rows) return;
  const path = findPath(state.chamber, state.player.cx, state.player.cy, cx, cy);
  if (path.length > 1) {
    state.path = path.slice(1);
    audio.click();
    say(`🧭 Walking to (${cx + 1}, ${cy + 1}) — ${path.length - 1} steps. WASD takes over.`, 2.2);
  }
});

function pressButton(id) {
  audio.click();
  if (id === 'begin') startRun(0);
  else if (id.startsWith('level-')) startRun(Number(id.slice(6)));
  else if (id === 'next') nextChamber();
  else if (id === 'replay' || id === 'restart') restart();
  else if (id === 'resume' || id === 'pause') togglePause();
  else if (id === 'mute') toggleMute();
}
function startRun(level) {
  loadChamber(level, 'playing');
  say(`🏮 ${state.chamber.spec.name} — find the 🗝 brass key, then the ★ EXIT!`, 4);
}
function restart() { startRun(state.level); }
function nextChamber() {
  state.totalTime += state.time;
  state.totalSteps += state.steps;
  startRun(state.level >= CHAMBERS.length - 1 ? 0 : state.level + 1);
}
function togglePause() {
  if (state.mode === 'playing') state.mode = 'paused';
  else if (state.mode === 'paused') state.mode = 'playing';
  else return;
  refreshButtons();
}
function toggleMute() {
  state.muted = audio.toggleMute();
  refreshButtons();
}

// ---- Screenshot staging (?shot=…) ----------------------------------------
// Each scene is reached by really walking the maze: steps are counted, the
// map fills, embers are gathered and the clock is set from the walk, so a
// screenshot shows exactly what a player would see at that moment.
function walkInstantly(path, { winAtEnd = false } = {}) {
  for (const cell of path.slice(1)) {
    state.player.cx = cell.x; state.player.cy = cell.y;
    state.player.px = cell.x; state.player.py = cell.y;
    state.player.tx = cell.x; state.player.ty = cell.y;
    state.steps += 1;
    enterCell(cell.x, cell.y, { instant: !winAtEnd || cell !== path[path.length - 1] });
    if (state.mode === 'won') break;
  }
  state.time = state.steps / 3.4 + state.embersGot * 1.5;
  state.oil = Math.max(0.45, Math.min(0.92, 1 - state.steps * 0.004 + state.embersGot * 0.12));
}

function stageShot(name) {
  if (name === 'title') {
    loadChamber(0, 'title');
    const path = findPath(state.chamber, state.chamber.start.x, state.chamber.start.y,
      state.chamber.keyCell.x, state.chamber.keyCell.y);
    walkInstantly(path.slice(0, Math.floor(path.length * 0.4)));
    state.mode = 'title'; state.revealAll = true; state.time = 0;
    refreshButtons();
  } else if (name === 'explore') {
    loadChamber(2, 'playing');
    const path = findPath(state.chamber, state.chamber.start.x, state.chamber.start.y,
      state.chamber.keyCell.x, state.chamber.keyCell.y);
    walkInstantly(path.slice(0, Math.floor(path.length * 0.62)));
    state.invuln = 999;
    say('✦ The map fills in as you explore — the ★ EXIT waits beyond the key…', 30);
  } else if (name === 'portal') {
    loadChamber(2, 'playing');
    const toKey = findPath(state.chamber, state.chamber.start.x, state.chamber.start.y,
      state.chamber.keyCell.x, state.chamber.keyCell.y);
    walkInstantly(toKey);
    const toExit = findPath(state.chamber, state.chamber.keyCell.x, state.chamber.keyCell.y,
      state.chamber.exit.x, state.chamber.exit.y);
    walkInstantly(toExit.slice(0, Math.max(2, toExit.length - 6)));
    state.invuln = 999;
    // Light the last stretch so the open portal is in view.
    revealAround(state.chamber.exit.x, state.chamber.exit.y);
    say('🗝 Brass key found! The ★ EXIT portal is open — almost there!', 30);
  } else if (name === 'win') {
    loadChamber(0, 'playing');
    const toKey = findPath(state.chamber, state.chamber.start.x, state.chamber.start.y,
      state.chamber.keyCell.x, state.chamber.keyCell.y);
    walkInstantly(toKey);
    const toExit = findPath(state.chamber, state.chamber.keyCell.x, state.chamber.keyCell.y,
      state.chamber.exit.x, state.chamber.exit.y);
    walkInstantly(toExit, { winAtEnd: true });
    burst(state.chamber.exit.x, state.chamber.exit.y, '#6effdc', 36);
    burst(state.chamber.exit.x, state.chamber.exit.y, '#ffd166', 24);
  }
}

loadChamber(0, 'title');
const shot = params.get('shot');
if (shot) stageShot(shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for automated play-testing; harmless in normal play.
window.__lantern = { state, startRun, restart, togglePause, toggleMute, findPath };
