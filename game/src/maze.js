// Lantern Labyrinth — chamber generation and pathfinding.
// A chamber is a grid of cells; each cell knows its four walls. Generation
// carves a spanning tree (recursive backtracker), then braids in a few
// loops so a wrong turn is a detour, not a dead end every time. The exit
// portal sits in the cell farthest from the entrance by walking distance,
// the brass key hides down a long side-branch, and embers reward exploring.

import { mulberry32, shuffled } from './random.js';

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 0, opposite: 2 },
  { name: 'east', dx: 1, dy: 0, wall: 1, opposite: 3 },
  { name: 'south', dx: 0, dy: 1, wall: 2, opposite: 0 },
  { name: 'west', dx: -1, dy: 0, wall: 3, opposite: 1 },
];

export const CHAMBERS = [
  { name: 'The Ember Gate', cols: 15, rows: 11, wisps: 1, embers: 10, braid: 0.10 },
  { name: 'Mosslight Halls', cols: 19, rows: 13, wisps: 2, embers: 14, braid: 0.12 },
  { name: 'The Drowned Stair', cols: 23, rows: 15, wisps: 2, embers: 18, braid: 0.13 },
  { name: 'Wispwood Deep', cols: 27, rows: 17, wisps: 3, embers: 22, braid: 0.14 },
  { name: 'The Last Lantern', cols: 31, rows: 19, wisps: 4, embers: 26, braid: 0.15 },
];

export function key(x, y) { return `${x},${y}`; }

function carve(cells, cols, x, y, dir) {
  const nx = x + dir.dx, ny = y + dir.dy;
  cells[y * cols + x].walls[dir.wall] = false;
  cells[ny * cols + nx].walls[dir.opposite] = false;
}

/** Breadth-first distances (and parents) from a cell through open walls. */
export function bfs(chamber, sx, sy) {
  const { cols, rows, cells } = chamber;
  const dist = new Int32Array(cols * rows).fill(-1);
  const parent = new Int32Array(cols * rows).fill(-1);
  const queue = [sy * cols + sx];
  dist[sy * cols + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % cols, cy = Math.floor(cur / cols);
    for (const dir of DIRS) {
      if (cells[cur].walls[dir.wall]) continue;
      const nx = cx + dir.dx, ny = cy + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const ni = ny * cols + nx;
      if (dist[ni] !== -1) continue;
      dist[ni] = dist[cur] + 1;
      parent[ni] = cur;
      queue.push(ni);
    }
  }
  return { dist, parent };
}

/** The shortest walking path between two cells, as a list of {x, y}. */
export function findPath(chamber, sx, sy, tx, ty) {
  const { cols } = chamber;
  const { dist, parent } = bfs(chamber, sx, sy);
  const target = ty * cols + tx;
  if (dist[target] < 0) return [];
  const path = [];
  for (let cur = target; cur !== -1; cur = parent[cur]) {
    path.push({ x: cur % cols, y: Math.floor(cur / cols) });
  }
  return path.reverse();
}

/** Generate one chamber. Same seed + level always gives the same maze. */
export function generateChamber(seed, levelIndex) {
  const spec = CHAMBERS[Math.min(levelIndex, CHAMBERS.length - 1)];
  const rng = mulberry32(seed * 7919 + levelIndex * 104729 + 17);
  const { cols, rows } = spec;
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: [true, true, true, true], visited: false });
    }
  }
  // Recursive backtracker, iterative so big chambers cannot blow the stack.
  const stack = [{ x: 0, y: rows - 1 }];
  cells[(rows - 1) * cols].visited = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = cur.x + dir.dx, ny = cur.y + dir.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !cells[ny * cols + nx].visited;
    });
    if (!options.length) { stack.pop(); continue; }
    const dir = options[Math.floor(rng() * options.length)];
    carve(cells, cols, cur.x, cur.y, dir);
    const next = { x: cur.x + dir.dx, y: cur.y + dir.dy };
    cells[next.y * cols + next.x].visited = true;
    stack.push(next);
  }
  // Braid: knock through a few extra walls to make loops worth exploring.
  for (const cell of cells) {
    if (rng() > spec.braid) continue;
    const closed = DIRS.filter((dir) => {
      const nx = cell.x + dir.dx, ny = cell.y + dir.dy;
      return cell.walls[dir.wall] && nx >= 0 && ny >= 0 && nx < cols && ny < rows;
    });
    if (closed.length) carve(cells, cols, cell.x, cell.y, closed[Math.floor(rng() * closed.length)]);
  }

  const chamber = { spec, cols, rows, cells, levelIndex };
  const start = { x: 0, y: rows - 1 };
  const fromStart = bfs(chamber, start.x, start.y);

  // Exit: the farthest cell from the entrance by walking distance.
  let exit = start, best = -1;
  for (let i = 0; i < cells.length; i++) {
    if (fromStart.dist[i] > best) { best = fromStart.dist[i]; exit = cells[i]; }
  }
  chamber.start = start;
  chamber.exit = { x: exit.x, y: exit.y };
  chamber.solution = findPath(chamber, start.x, start.y, exit.x, exit.y);

  // Key: far from the start, but not on the solution path — a real detour.
  const onSolution = new Set(chamber.solution.map((p) => key(p.x, p.y)));
  const keyCandidates = cells
    .filter((c) => !onSolution.has(key(c.x, c.y)) && fromStart.dist[c.y * cols + c.x] > best * 0.45)
    .sort((a, b) => fromStart.dist[b.y * cols + b.x] - fromStart.dist[a.y * cols + a.x]);
  const keyCell = keyCandidates[Math.floor(rng() * Math.min(6, keyCandidates.length))] || exit;
  chamber.keyCell = { x: keyCell.x, y: keyCell.y };

  // Embers: scattered off the beaten path, never on start/key/exit.
  const taken = new Set([key(start.x, start.y), key(exit.x, exit.y), key(keyCell.x, keyCell.y)]);
  const emberSpots = shuffled(rng, cells.filter((c) => !taken.has(key(c.x, c.y))
    && fromStart.dist[c.y * cols + c.x] > 3));
  chamber.embers = emberSpots.slice(0, spec.embers)
    .map((c) => ({ x: c.x, y: c.y, taken: false, phase: rng() * Math.PI * 2 }));

  // Wisps start far from the entrance, spread apart.
  const wispSpots = shuffled(rng, cells.filter((c) => fromStart.dist[c.y * cols + c.x] > best * 0.55));
  chamber.wispStarts = [];
  for (const c of wispSpots) {
    if (chamber.wispStarts.length >= spec.wisps) break;
    if (chamber.wispStarts.some((w) => Math.abs(w.x - c.x) + Math.abs(w.y - c.y) < 6)) continue;
    chamber.wispStarts.push({ x: c.x, y: c.y });
  }
  return chamber;
}
