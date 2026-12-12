// Lantern Labyrinth — all of the art is drawn in code on one canvas:
// indigo stone, moss, amber lantern-light, a hooded keeper, drifting wisps
// and a swirling exit portal. The right-hand panel holds the explored map
// that fills in as you walk, plus the timed, counted run.

import { cellHash } from './random.js';

export const W = 1280, H = 720;
export const MAZE = { x: 28, y: 98, w: 892, h: 588 };
export const PANEL = { x: 940, y: 98, w: 312, h: 588 };

export function mazeGeometry(chamber) {
  const cs = Math.min(MAZE.w / chamber.cols, MAZE.h / chamber.rows);
  const w = cs * chamber.cols, h = cs * chamber.rows;
  return { cs, ox: MAZE.x + (MAZE.w - w) / 2, oy: MAZE.y + (MAZE.h - h) / 2, w, h };
}
export function cellCenter(geo, x, y) {
  return { x: geo.ox + (x + 0.5) * geo.cs, y: geo.oy + (y + 0.5) * geo.cs };
}
export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(ctx, str, x, y, size, color, align = 'left', weight = 'bold', font = 'Georgia, serif') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function chip(ctx, x, label, value, accent) {
  rr(ctx, x, 18, 128, 54, 12);
  ctx.fillStyle = 'rgba(16,22,52,0.92)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,96,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, label, x + 64, 34, 11, '#9fb4e8', 'center', 'bold', 'Verdana, sans-serif');
  text(ctx, value, x + 64, 57, 23, accent, 'center', 'bold', 'Verdana, sans-serif');
}

function drawBackdrop(ctx, t) {
  const g = ctx.createRadialGradient(470, 360, 80, 470, 360, 900);
  g.addColorStop(0, '#232c5e'); g.addColorStop(0.55, '#121938'); g.addColorStop(1, '#060818');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    const x = cellHash(i, 3, 11) * W, y = cellHash(i, 9, 12) * H;
    const tw = 0.25 + 0.55 * Math.abs(Math.sin(t * 0.001 + i * 1.7));
    ctx.fillStyle = `rgba(190,210,255,${0.16 * tw})`;
    ctx.beginPath(); ctx.arc(x, y, 1.4, 0, Math.PI * 2); ctx.fill();
  }
  // Crescent moon, top-right, watching over the labyrinth.
  ctx.save();
  ctx.fillStyle = '#f6e7bd';
  ctx.beginPath(); ctx.arc(1258, 34, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#101736';
  ctx.beginPath(); ctx.arc(1267, 28, 15, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawHeader(ctx, s) {
  text(ctx, '✦ LANTERN LABYRINTH', 30, 38, 27, '#ffd98a');
  text(ctx, `${s.chamber.spec.name}  ·  Chamber ${s.level + 1} of 5`, 32, 66, 14, '#a9bde9', 'left', 'normal');
  chip(ctx, 392, '⏱ TIME', formatTime(s.time), '#ffe9b0');
  chip(ctx, 532, '👣 STEPS', String(s.steps), '#bfe9ff');
  chip(ctx, 672, '🔥 EMBERS', `${s.embersGot}/${s.chamber.embers.length}`, '#ffb36b');
  chip(ctx, 812, s.hasKey ? '🗝 KEY FOUND' : '🗝 BRASS KEY', s.hasKey ? 'OPEN!' : 'HIDDEN', s.hasKey ? '#9dffc4' : '#c9d4ff');
  chip(ctx, 952, '✦ EXPLORED', `${s.exploredPct}%`, '#9fe8d8');
  // Lantern oil bar, under the chips.
  rr(ctx, 1092, 18, 128, 54, 12);
  ctx.fillStyle = 'rgba(16,22,52,0.92)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,96,0.35)'; ctx.stroke();
  text(ctx, '🏮 LANTERN OIL', 1156, 34, 11, '#9fb4e8', 'center', 'bold', 'Verdana, sans-serif');
  rr(ctx, 1104, 48, 104, 12, 6); ctx.fillStyle = '#232a52'; ctx.fill();
  rr(ctx, 1104, 48, Math.max(6, 104 * s.oil), 12, 6);
  ctx.fillStyle = s.oil > 0.3 ? '#ffb84d' : '#ff6b5e'; ctx.fill();
}

function drawFloorAndWalls(ctx, s, geo, t) {
  const { chamber } = s;
  ctx.save();
  rr(ctx, geo.ox - 10, geo.oy - 10, geo.w + 20, geo.h + 20, 18);
  ctx.fillStyle = '#0a0e28'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,120,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.clip();
  for (const cell of chamber.cells) {
    const x = geo.ox + cell.x * geo.cs, y = geo.oy + cell.y * geo.cs;
    const seen = s.revealAll || s.explored.has(`${cell.x},${cell.y}`);
    const checker = (cell.x + cell.y) % 2 === 0;
    if (seen) {
      const g = ctx.createLinearGradient(x, y, x + geo.cs, y + geo.cs);
      g.addColorStop(0, checker ? '#394a8a' : '#32427e');
      g.addColorStop(1, checker ? '#2a3768' : '#232f5c');
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = checker ? '#1c2450' : '#171e44';
    }
    ctx.fillRect(x, y, geo.cs + 1, geo.cs + 1);
    if (seen) {
      // Stone speckles + the odd moss tuft, stable per cell.
      for (let i = 0; i < 3; i++) {
        const hx = cellHash(cell.x, cell.y, i * 3 + 1), hy = cellHash(cell.x, cell.y, i * 3 + 2);
        ctx.fillStyle = i === 0 ? 'rgba(94,200,160,0.20)' : 'rgba(200,215,255,0.10)';
        ctx.beginPath();
        ctx.arc(x + hx * geo.cs, y + hy * geo.cs, i === 0 ? 2.6 : 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(8,10,30,0.35)'; ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, geo.cs - 1, geo.cs - 1);
    }
  }
  // Entrance marker.
  const st = cellCenter(geo, chamber.start.x, chamber.start.y);
  text(ctx, 'IN', st.x, st.y + geo.cs * 0.34, Math.max(9, geo.cs * 0.24), 'rgba(180,205,255,0.75)', 'center', 'bold', 'Verdana, sans-serif');
  drawPickups(ctx, s, geo, t);
  drawPortal(ctx, s, geo, t);
  // Walls as raised, bevelled stone.
  const thick = Math.max(5, geo.cs * 0.20);
  ctx.lineCap = 'round';
  const wallSeg = (x1, y1, x2, y2, lit) => {
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = thick + 3;
    ctx.beginPath(); ctx.moveTo(x1, y1 + 3); ctx.lineTo(x2, y2 + 3); ctx.stroke();
    const g = ctx.createLinearGradient(x1, y1, x2, y2);
    g.addColorStop(0, lit ? '#5a6db3' : '#39477e');
    g.addColorStop(0.5, lit ? '#46579c' : '#2c3868');
    g.addColorStop(1, lit ? '#394a8a' : '#232e58');
    ctx.strokeStyle = g; ctx.lineWidth = thick;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = 'rgba(220,232,255,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x1, y1 - thick * 0.28); ctx.lineTo(x2, y2 - thick * 0.28); ctx.stroke();
  };
  for (const cell of chamber.cells) {
    const x = geo.ox + cell.x * geo.cs, y = geo.oy + cell.y * geo.cs;
    const seen = s.revealAll || s.explored.has(`${cell.x},${cell.y}`);
    if (cell.walls[0]) wallSeg(x, y, x + geo.cs, y, seen);
    if (cell.walls[3]) wallSeg(x, y, x, y + geo.cs, seen);
    if (cell.y === chamber.rows - 1 && cell.walls[2]) wallSeg(x, y + geo.cs, x + geo.cs, y + geo.cs, seen);
    if (cell.x === chamber.cols - 1 && cell.walls[1]) wallSeg(x + geo.cs, y, x + geo.cs, y + geo.cs, seen);
  }
  // Click-to-move path, dotted amber.
  if (s.path.length > 1) {
    ctx.fillStyle = 'rgba(255,205,110,0.85)';
    for (const p of s.path) {
      const c = cellCenter(geo, p.x, p.y);
      ctx.beginPath(); ctx.arc(c.x, c.y, 3.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawPickups(ctx, s, geo, t) {
  const { chamber } = s;
  for (const e of chamber.embers) {
    if (e.taken) continue;
    if (!s.revealAll && !s.explored.has(`${e.x},${e.y}`)) continue;
    const c = cellCenter(geo, e.x, e.y);
    const bob = Math.sin(t * 0.004 + e.phase) * 3;
    const glow = ctx.createRadialGradient(c.x, c.y + bob, 1, c.x, c.y + bob, geo.cs * 0.55);
    glow.addColorStop(0, 'rgba(255,190,90,0.85)');
    glow.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(c.x, c.y + bob, geo.cs * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(c.x, c.y + bob, Math.max(3.5, geo.cs * 0.13), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(c.x - 1.5, c.y + bob - 1.5, Math.max(1.6, geo.cs * 0.05), 0, Math.PI * 2); ctx.fill();
  }
  if (!s.hasKey) {
    const k = chamber.keyCell;
    if (s.revealAll || s.explored.has(`${k.x},${k.y}`)) {
      const c = cellCenter(geo, k.x, k.y);
      const bob = Math.sin(t * 0.005) * 3;
      const glow = ctx.createRadialGradient(c.x, c.y + bob, 1, c.x, c.y + bob, geo.cs * 0.8);
      glow.addColorStop(0, 'rgba(255,220,120,0.9)');
      glow.addColorStop(1, 'rgba(255,180,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(c.x, c.y + bob, geo.cs * 0.8, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.translate(c.x, c.y + bob); ctx.rotate(-0.6);
      ctx.strokeStyle = '#ffcf5e'; ctx.lineWidth = Math.max(3, geo.cs * 0.1); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(-geo.cs * 0.16, 0, geo.cs * 0.16, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(geo.cs * 0.34, 0);
      ctx.moveTo(geo.cs * 0.22, 0); ctx.lineTo(geo.cs * 0.22, geo.cs * 0.16);
      ctx.moveTo(geo.cs * 0.34, 0); ctx.lineTo(geo.cs * 0.34, geo.cs * 0.2);
      ctx.stroke();
      ctx.restore();
      text(ctx, 'KEY', c.x, c.y + geo.cs * 0.42, Math.max(9, geo.cs * 0.22), '#ffe29a', 'center', 'bold', 'Verdana, sans-serif');
    }
  }
}

function drawPortal(ctx, s, geo, t) {
  const { chamber } = s;
  const c = cellCenter(geo, chamber.exit.x, chamber.exit.y);
  const seen = s.revealAll || s.explored.has(`${chamber.exit.x},${chamber.exit.y}`);
  const R = geo.cs * 0.46;
  if (seen) {
    const beam = ctx.createLinearGradient(c.x, c.y - geo.cs * 2.4, c.x, c.y);
    beam.addColorStop(0, 'rgba(110,255,220,0)');
    beam.addColorStop(1, s.hasKey ? 'rgba(110,255,220,0.40)' : 'rgba(150,170,255,0.28)');
    ctx.fillStyle = beam;
    ctx.fillRect(c.x - R * 0.55, c.y - geo.cs * 2.4, R * 1.1, geo.cs * 2.4);
    for (let ring = 3; ring >= 1; ring--) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(t * 0.0012 * (ring % 2 ? 1 : -1) + ring);
      ctx.strokeStyle = s.hasKey
        ? `rgba(110,255,214,${0.35 + ring * 0.18})`
        : `rgba(160,180,255,${0.3 + ring * 0.15})`;
      ctx.lineWidth = 3.2;
      ctx.setLineDash([10, 7]);
      ctx.beginPath(); ctx.arc(0, 0, R * ring / 3, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    ctx.setLineDash([]);
    const core = ctx.createRadialGradient(c.x, c.y, 1, c.x, c.y, R);
    core.addColorStop(0, s.hasKey ? 'rgba(225,255,246,0.95)' : 'rgba(205,218,255,0.85)');
    core.addColorStop(0.55, s.hasKey ? 'rgba(80,230,195,0.65)' : 'rgba(110,130,220,0.55)');
    core.addColorStop(1, 'rgba(60,90,200,0)');
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.arc(c.x, c.y, R, 0, Math.PI * 2); ctx.fill();
    if (!s.hasKey) text(ctx, '🔒', c.x, c.y, Math.max(14, geo.cs * 0.4), '#ffffff', 'center');
    const labelY = chamber.exit.y === 0 ? c.y + geo.cs * 0.66 : c.y - geo.cs * 0.62;
    text(ctx, '★ EXIT ★', c.x, labelY, Math.max(11, geo.cs * 0.3), s.hasKey ? '#a9ffe2' : '#cdd9ff', 'center', 'bold', 'Verdana, sans-serif');
  } else {
    // A beacon arrow at the maze edge always points the way out.
    const p = cellCenter(geo, s.player.px, s.player.py);
    const ang = Math.atan2(c.y - p.y, c.x - p.x);
    const bx = Math.min(Math.max(p.x + Math.cos(ang) * geo.cs * 3.4, geo.ox + 26), geo.ox + geo.w - 26);
    const by = Math.min(Math.max(p.y + Math.sin(ang) * geo.cs * 3.4, geo.oy + 26), geo.oy + geo.h - 26);
    ctx.save();
    ctx.translate(bx, by); ctx.rotate(ang);
    ctx.fillStyle = `rgba(140,255,224,${0.65 + 0.3 * Math.sin(t * 0.006)})`;
    ctx.beginPath();
    ctx.moveTo(15, 0); ctx.lineTo(-9, -9); ctx.lineTo(-4, 0); ctx.lineTo(-9, 9);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    text(ctx, 'EXIT', bx, by + 24, 11, '#a9ffe2', 'center', 'bold', 'Verdana, sans-serif');
  }
}

function drawKeeper(ctx, s, geo, t) {
  const c = cellCenter(geo, s.player.px, s.player.py);
  const bob = s.moving ? Math.abs(Math.sin(t * 0.02)) * 3 : Math.sin(t * 0.003) * 1.2;
  const u = geo.cs;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(c.x, c.y + u * 0.34, u * 0.3, u * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak.
  const cloak = ctx.createLinearGradient(c.x, c.y - u * 0.5, c.x, c.y + u * 0.4);
  cloak.addColorStop(0, '#e8873a'); cloak.addColorStop(1, '#9c4a1e');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(c.x, c.y - u * 0.52 - bob);
  ctx.quadraticCurveTo(c.x + u * 0.36, c.y - u * 0.1 - bob, c.x + u * 0.3, c.y + u * 0.36);
  ctx.quadraticCurveTo(c.x, c.y + u * 0.24, c.x - u * 0.3, c.y + u * 0.36);
  ctx.quadraticCurveTo(c.x - u * 0.36, c.y - u * 0.1 - bob, c.x, c.y - u * 0.52 - bob);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,160,0.7)'; ctx.lineWidth = 2; ctx.stroke();
  // Hood + face.
  ctx.fillStyle = '#7a3c16';
  ctx.beginPath(); ctx.arc(c.x, c.y - u * 0.3 - bob, u * 0.24, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd9b0';
  ctx.beginPath(); ctx.arc(c.x + s.player.face * u * 0.04, c.y - u * 0.27 - bob, u * 0.155, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2a1a10';
  ctx.beginPath();
  ctx.arc(c.x + s.player.face * u * 0.09 - u * 0.05, c.y - u * 0.28 - bob, Math.max(1.6, u * 0.028), 0, Math.PI * 2);
  ctx.arc(c.x + s.player.face * u * 0.09 + u * 0.05, c.y - u * 0.28 - bob, Math.max(1.6, u * 0.028), 0, Math.PI * 2);
  ctx.fill();
  // The lantern, held out in the facing direction.
  const lx = c.x + s.player.face * u * 0.42, ly = c.y + u * 0.05 - bob;
  const flicker = 0.9 + 0.1 * Math.sin(t * 0.03);
  const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, u * 1.15 * flicker);
  glow.addColorStop(0, 'rgba(255,205,110,0.75)');
  glow.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lx, ly, u * 1.15 * flicker, 0, Math.PI * 2); ctx.fill();
  rr(ctx, lx - u * 0.11, ly - u * 0.16, u * 0.22, u * 0.32, 4);
  ctx.fillStyle = '#3a2c18'; ctx.fill();
  ctx.strokeStyle = '#ffcf7a'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffe6a8';
  ctx.beginPath(); ctx.arc(lx, ly, u * 0.075, 0, Math.PI * 2); ctx.fill();
}

function drawWisps(ctx, s, geo, t) {
  for (const w of s.wisps) {
    if (!s.revealAll && !s.explored.has(`${Math.round(w.px)},${Math.round(w.py)}`)) continue;
    const c = cellCenter(geo, w.px, w.py);
    const bob = Math.sin(t * 0.006 + w.phase) * 4;
    const u = geo.cs;
    const glow = ctx.createRadialGradient(c.x, c.y + bob, 1, c.x, c.y + bob, u * 0.75);
    glow.addColorStop(0, 'rgba(130,240,255,0.55)');
    glow.addColorStop(1, 'rgba(80,180,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(c.x, c.y + bob, u * 0.75, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(190,245,255,0.92)';
    ctx.beginPath();
    ctx.arc(c.x, c.y - u * 0.08 + bob, u * 0.26, Math.PI, 0);
    ctx.quadraticCurveTo(c.x + u * 0.26, c.y + u * 0.3 + bob, c.x + u * 0.12, c.y + u * 0.18 + bob);
    ctx.quadraticCurveTo(c.x, c.y + u * 0.36 + bob, c.x - u * 0.12, c.y + u * 0.18 + bob);
    ctx.quadraticCurveTo(c.x - u * 0.26, c.y + u * 0.3 + bob, c.x - u * 0.26, c.y - u * 0.08 + bob);
    ctx.fill();
    ctx.fillStyle = '#10304a';
    ctx.beginPath();
    ctx.arc(c.x - u * 0.09, c.y - u * 0.1 + bob, Math.max(2, u * 0.04), 0, Math.PI * 2);
    ctx.arc(c.x + u * 0.09, c.y - u * 0.1 + bob, Math.max(2, u * 0.04), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#10304a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(c.x, c.y + u * 0.06 + bob, u * 0.07, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  }
}

function drawDarkness(ctx, s, geo) {
  if (s.revealAll) return;
  const p = cellCenter(geo, s.player.px, s.player.py);
  ctx.save();
  rr(ctx, geo.ox - 10, geo.oy - 10, geo.w + 20, geo.h + 20, 18);
  ctx.clip();
  // Explored stone stays dimly readable; the unknown stays mysterious.
  for (const cell of s.chamber.cells) {
    const c = cellCenter(geo, cell.x, cell.y);
    const d = Math.hypot(c.x - p.x, c.y - p.y) / geo.cs;
    const seen = s.explored.has(`${cell.x},${cell.y}`);
    const radius = 2.6 + s.oil * 3.0;
    let alpha;
    if (d < radius) alpha = Math.max(0, (d / radius) * 0.30);
    else alpha = seen ? 0.30 : 0.55;
    if (alpha <= 0.01) continue;
    ctx.fillStyle = `rgba(4,6,22,${alpha})`;
    ctx.fillRect(geo.ox + cell.x * geo.cs - 1, geo.oy + cell.y * geo.cs - 1, geo.cs + 2, geo.cs + 2);
  }
  const warm = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, geo.cs * (2.4 + s.oil * 2.4));
  warm.addColorStop(0, 'rgba(255,190,100,0.20)');
  warm.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = warm;
  ctx.fillRect(geo.ox - 10, geo.oy - 10, geo.w + 20, geo.h + 20);
  ctx.restore();
}

function drawPanel(ctx, s, t) {
  rr(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 18);
  const g = ctx.createLinearGradient(PANEL.x, PANEL.y, PANEL.x, PANEL.y + PANEL.h);
  g.addColorStop(0, 'rgba(24,32,72,0.96)'); g.addColorStop(1, 'rgba(13,18,44,0.96)');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,120,0.4)'; ctx.lineWidth = 2; ctx.stroke();

  text(ctx, '✦  EXPLORER’S MAP  ✦', PANEL.x + PANEL.w / 2, PANEL.y + 30, 19, '#ffd98a', 'center');
  text(ctx, 'the map fills in as you walk', PANEL.x + PANEL.w / 2, PANEL.y + 54, 13, '#9fb4e8', 'center', 'italic');

  // Minimap.
  const { chamber } = s;
  const box = { x: PANEL.x + 22, y: PANEL.y + 72, w: PANEL.w - 44, h: 188 };
  const cs = Math.min(box.w / chamber.cols, box.h / chamber.rows);
  const ox = box.x + (box.w - cs * chamber.cols) / 2;
  const oy = box.y + (box.h - cs * chamber.rows) / 2;
  rr(ctx, box.x - 6, box.y - 6, box.w + 12, box.h + 12, 12);
  ctx.fillStyle = '#0a0f2c'; ctx.fill();
  ctx.strokeStyle = 'rgba(150,175,255,0.35)'; ctx.stroke();
  for (const cell of chamber.cells) {
    const seen = s.explored.has(`${cell.x},${cell.y}`);
    ctx.fillStyle = seen ? '#46579c' : '#161d42';
    ctx.fillRect(ox + cell.x * cs, oy + cell.y * cs, cs + 0.5, cs + 0.5);
  }
  ctx.strokeStyle = 'rgba(10,14,38,0.9)'; ctx.lineWidth = Math.max(1.4, cs * 0.22); ctx.lineCap = 'round';
  for (const cell of chamber.cells) {
    const x = ox + cell.x * cs, y = oy + cell.y * cs;
    ctx.beginPath();
    if (cell.walls[0]) { ctx.moveTo(x, y); ctx.lineTo(x + cs, y); }
    if (cell.walls[3]) { ctx.moveTo(x, y); ctx.lineTo(x, y + cs); }
    if (cell.y === chamber.rows - 1 && cell.walls[2]) { ctx.moveTo(x, y + cs); ctx.lineTo(x + cs, y + cs); }
    if (cell.x === chamber.cols - 1 && cell.walls[1]) { ctx.moveTo(x + cs, y); ctx.lineTo(x + cs, y + cs); }
    ctx.stroke();
  }
  const dot = (cx, cy, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ox + (cx + 0.5) * cs, oy + (cy + 0.5) * cs, r, 0, Math.PI * 2); ctx.fill();
  };
  for (const e of chamber.embers) {
    if (!e.taken && s.explored.has(`${e.x},${e.y}`)) dot(e.x, e.y, 2, '#ffb36b');
  }
  if (!s.hasKey && s.explored.has(`${chamber.keyCell.x},${chamber.keyCell.y}`)) {
    dot(chamber.keyCell.x, chamber.keyCell.y, 4, '#ffcf5e');
  }
  // The exit is always marked on the map — the way out is worth finding.
  const ex = ox + (chamber.exit.x + 0.5) * cs, ey = oy + (chamber.exit.y + 0.5) * cs;
  ctx.fillStyle = '#6effdc';
  ctx.save(); ctx.translate(ex, ey); ctx.rotate(t * 0.002);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 4 : 8.5, a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath(); ctx.fill(); ctx.restore();
  text(ctx, 'EXIT', ex, ey - 16, 10, '#a9ffe2', 'center', 'bold', 'Verdana, sans-serif');
  const pulse = 5 + Math.sin(t * 0.008) * 1.6;
  dot(s.player.px, s.player.py, pulse + 3, 'rgba(255,180,80,0.35)');
  dot(s.player.px, s.player.py, 4.5, '#ffd166');
  ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(ox + (s.player.px + 0.5) * cs, oy + (s.player.py + 0.5) * cs, 4.5, 0, Math.PI * 2); ctx.stroke();

  // Explored bar.
  const barY = box.y + box.h + 26;
  text(ctx, `Explored ${s.exploredPct}%`, PANEL.x + 22, barY, 14, '#cfe0ff', 'left', 'bold', 'Verdana, sans-serif');
  text(ctx, `Score ${s.score}`, PANEL.x + PANEL.w - 22, barY, 14, '#ffd98a', 'right', 'bold', 'Verdana, sans-serif');
  rr(ctx, PANEL.x + 22, barY + 14, PANEL.w - 44, 10, 5);
  ctx.fillStyle = '#232a52'; ctx.fill();
  rr(ctx, PANEL.x + 22, barY + 14, Math.max(8, (PANEL.w - 44) * s.exploredPct / 100), 10, 5);
  ctx.fillStyle = '#4fd8b8'; ctx.fill();

  // Objective + legend.
  let y = barY + 52;
  rr(ctx, PANEL.x + 18, y - 18, PANEL.w - 36, 56, 12);
  ctx.fillStyle = 'rgba(255,196,96,0.10)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,96,0.35)'; ctx.stroke();
  text(ctx, 'OBJECTIVE', PANEL.x + 34, y, 11, '#ffb36b', 'left', 'bold', 'Verdana, sans-serif');
  text(ctx, s.hasKey ? 'Portal open — reach the ★ EXIT!' : 'Find the brass key, then the ★ EXIT.', PANEL.x + 34, y + 22, 14.5, '#f2e9d0', 'left', 'bold');
  y += 62;
  const legend = [
    ['#ffd166', 'You, the lantern keeper'],
    ['#6effdc', '★ Exit portal (locked until key)'],
    ['#ffcf5e', 'Brass key — down a side passage'],
    ['#ffb36b', 'Embers — +score, refills lantern oil'],
    ['#aee9ff', 'Wisps — they steal your oil!'],
  ];
  for (const [color, label] of legend) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(PANEL.x + 36, y, 5, 0, Math.PI * 2); ctx.fill();
    text(ctx, label, PANEL.x + 52, y, 13.5, '#c9d6f8', 'left', 'normal');
    y += 21;
  }
  text(ctx, 'WASD / arrows move · click a tile to walk there', PANEL.x + PANEL.w / 2, y + 4, 12, '#8fa5dd', 'center', 'normal', 'Verdana, sans-serif');
  text(ctx, 'Shift hurry · P pause · M mute · R restart', PANEL.x + PANEL.w / 2, y + 23, 12, '#8fa5dd', 'center', 'normal', 'Verdana, sans-serif');
}

function drawButtons(ctx, s) {
  for (const b of s.buttons) {
    const hover = s.mouse.x >= b.x && s.mouse.x <= b.x + b.w && s.mouse.y >= b.y && s.mouse.y <= b.y + b.h;
    rr(ctx, b.x, b.y, b.w, b.h, 14);
    const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    if (b.primary) { g.addColorStop(0, hover ? '#ffc46b' : '#f5a83d'); g.addColorStop(1, '#d97c22'); }
    else { g.addColorStop(0, hover ? '#3a4a8f' : '#2a376e'); g.addColorStop(1, '#1c2652'); }
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = b.primary ? '#ffe2ae' : 'rgba(170,195,255,0.55)';
    ctx.lineWidth = 2; ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 - (b.sub ? 10 : 0), b.big ? 24 : 16,
      b.primary ? '#3a2005' : '#eaf0ff', 'center', 'bold', 'Verdana, sans-serif');
    if (b.sub) text(ctx, b.sub, b.x + b.w / 2, b.y + b.h / 2 + 16, 12.5, b.primary ? '#6b3d10' : '#a9bde9', 'center', 'normal', 'Verdana, sans-serif');
  }
}

function drawTitle(ctx, s, t) {
  ctx.fillStyle = 'rgba(5,7,24,0.42)';
  ctx.fillRect(MAZE.x - 6, MAZE.y - 6, MAZE.w + 12, MAZE.h + 12);
  const cx = MAZE.x + MAZE.w / 2;
  text(ctx, '🏮', cx, 196 + Math.sin(t * 0.004) * 5, 54, '#ffd166', 'center');
  ctx.save();
  ctx.shadowColor = 'rgba(255,170,60,0.8)'; ctx.shadowBlur = 26;
  text(ctx, 'LANTERN', cx, 262, 76, '#ffe2a0', 'center');
  text(ctx, 'LABYRINTH', cx, 338, 76, '#a9ffe2', 'center');
  ctx.restore();
  text(ctx, 'Five moss-lit chambers. One brass key. A map that fills as you go —', cx, 392, 19, '#e8eeff', 'center', 'italic');
  text(ctx, 'and a run that is timed and counted to the very last step.', cx, 420, 19, '#e8eeff', 'center', 'italic');
  text(ctx, 'Find the key · gather embers · dodge the wisps · reach the ★ EXIT portal', cx, 458, 16, '#ffd98a', 'center', 'bold', 'Verdana, sans-serif');
}

function drawWon(ctx, s) {
  ctx.fillStyle = 'rgba(5,7,24,0.55)';
  ctx.fillRect(MAZE.x - 6, MAZE.y - 6, MAZE.w + 12, MAZE.h + 12);
  const cx = MAZE.x + MAZE.w / 2, cy = 392;
  rr(ctx, cx - 300, cy - 196, 600, 392, 24);
  const g = ctx.createLinearGradient(cx, cy - 196, cx, cy + 196);
  g.addColorStop(0, 'rgba(34,46,102,0.97)'); g.addColorStop(1, 'rgba(16,22,54,0.97)');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#ffcf7a'; ctx.lineWidth = 2.5; ctx.stroke();
  text(ctx, s.level >= 4 ? '🏆 THE LAST LANTERN IS LIT!' : '✦ CHAMBER CLEARED! ✦', cx, cy - 148, 34, '#ffe2a0', 'center');
  text(ctx, '★'.repeat(s.stars) + '☆'.repeat(3 - s.stars), cx, cy - 104, 44, '#ffd166', 'center');
  const rows = [
    ['⏱  Time', formatTime(s.time)],
    ['👣  Steps counted', String(s.steps)],
    ['🔥  Embers gathered', `${s.embersGot} / ${s.chamber.embers.length}`],
    ['✦  Map explored', `${s.exploredPct}%`],
    ['✦  Chamber score', String(s.score)],
  ];
  rows.forEach(([label, value], i) => {
    const y = cy - 52 + i * 36;
    text(ctx, label, cx - 210, y, 19, '#c9d6f8', 'left', 'normal');
    text(ctx, value, cx + 210, y, 21, '#ffe9b0', 'right', 'bold', 'Verdana, sans-serif');
  });
}

function drawMessage(ctx, s) {
  if (!s.message || s.messageT <= 0) return;
  const cx = MAZE.x + MAZE.w / 2;
  ctx.save();
  ctx.globalAlpha = Math.min(1, s.messageT);
  rr(ctx, cx - 310, MAZE.y + MAZE.h - 62, 620, 46, 23);
  ctx.fillStyle = 'rgba(10,14,40,0.88)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,120,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, s.message, cx, MAZE.y + MAZE.h - 39, 17, '#ffe9b0', 'center', 'bold', 'Verdana, sans-serif');
  ctx.restore();
}

export function draw(ctx, s, t) {
  drawBackdrop(ctx, t);
  drawHeader(ctx, s);
  const geo = mazeGeometry(s.chamber);
  drawFloorAndWalls(ctx, s, geo, t);
  drawWisps(ctx, s, geo, t);
  drawKeeper(ctx, s, geo, t);
  drawDarkness(ctx, s, geo);
  // Particles (ember sparks, portal motes) float above the darkness.
  for (const p of s.particles) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (s.flash > 0) {
    ctx.fillStyle = `rgba(140,225,255,${s.flash * 0.35})`;
    ctx.fillRect(MAZE.x, MAZE.y, MAZE.w, MAZE.h);
  }
  drawPanel(ctx, s, t);
  if (s.mode === 'title') drawTitle(ctx, s, t);
  if (s.mode === 'won') drawWon(ctx, s);
  if (s.mode === 'paused') {
    ctx.fillStyle = 'rgba(5,7,24,0.6)';
    ctx.fillRect(MAZE.x - 6, MAZE.y - 6, MAZE.w + 12, MAZE.h + 12);
    text(ctx, '⏸  PAUSED', MAZE.x + MAZE.w / 2, 360, 54, '#ffe2a0', 'center');
    text(ctx, 'Press P or click Resume — the clock is stopped too.', MAZE.x + MAZE.w / 2, 412, 18, '#c9d6f8', 'center', 'italic');
  }
  drawMessage(ctx, s);
  drawButtons(ctx, s);
}
