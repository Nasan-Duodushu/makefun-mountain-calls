// The pass itself: nine connected regions on one legible map, a road that always
// gets through, terrain that can hurt or help, gear that gates danger, one quest.
import { Rng, REGION_NAMES, RELICS, BEASTS, CURSES } from './rng.js';

export const W = 66, H = 30;
export const regionOf = (x, y) => Math.floor(y / 10) * 3 + Math.floor(x / 22); // 0..8
export const regionName = (i) => REGION_NAMES[i];

export const GEAR = {
  axe:     { glyph: '/', name: 'ice axe',        gate: 'ice',   blurb: 'cross = ice without sliding' },
  rope:    { glyph: '&', name: 'hemp rope',      gate: 'chasm', blurb: 'cross O chasms' },
  lantern: { glyph: '!', name: 'storm lantern',  gate: 'dark',  blurb: 'enter % dark groves safely' },
  salt:    { glyph: ':', name: 'salt pouch',     gate: null,    blurb: 'T: throw salt, blind a foe' },
  knife:   { glyph: ')', name: 'bell-metal knife', gate: null,  blurb: 'strikes ring: +1 damage' },
  crampons:{ glyph: '(', name: 'crampons',       gate: 'scree', blurb: 'scree : never slides you' },
};

const SOLID = new Set(['#', '^', 'T']);
export function tileAt(world, x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return '#';
  return world.tiles[y][x];
}
export function setTile(world, x, y, ch) { world.tiles[y][x] = ch; }

export function passable(world, x, y, gear) {
  const t = tileAt(world, x, y);
  if (SOLID.has(t)) return false;
  if (t === 'O') return gear.has('rope');
  if (t === '%') return gear.has('lantern');
  if (t === '~') return true; // fordable, but cold and slow in spirit
  return true;
}

function carveRoad(world, rng, ax, ay, bx, by) {
  // a drunkard's road with a purpose: always reaches, never straight
  let x = ax, y = ay, guard = 0;
  while ((x !== bx || y !== by) && guard++ < 600) {
    if (tileAt(world, x, y) !== '*') setTile(world, x, y, '.');
    world.road.add(x + ',' + y);
    const dx = Math.sign(bx - x), dy = Math.sign(by - y);
    if (dx && dy) { if (rng.chance(0.62)) x += dx; else y += dy; }
    else if (dx) { x += dx; if (rng.chance(0.18)) y += rng.pick([-1, 1]); }
    else { y += dy; if (rng.chance(0.18)) x += rng.pick([-1, 1]); }
    x = Math.max(1, Math.min(W - 2, x));
    y = Math.max(1, Math.min(H - 2, y));
  }
  setTile(world, bx, by, '.');
  world.road.add(bx + ',' + by);
}

export function buildWorld(seed) {
  const rng = new Rng(seed);
  const tiles = Array.from({ length: H }, () => Array(W).fill('#'));
  const world = { tiles, road: new Set(), rng, seed: String(seed) };

  // region floors with distinct ground, then scatter character
  const floors = ['"', 'T', '=', ':', '.', '#', '.', '~', '^'];
  for (let r = 0; r < 9; r++) {
    const ox = (r % 3) * 22, oy = Math.floor(r / 3) * 10;
    for (let y = oy; y < oy + 10; y++) for (let x = ox; x < ox + 22; x++) {
      tiles[y][x] = rng.chance(0.72) ? '.' : floors[r];
      if (rng.chance(0.05)) tiles[y][x] = rng.pick(['^', 'T', '#']);
    }
  }
  for (let x = 0; x < W; x++) { tiles[0][x] = '#'; tiles[H - 1][x] = '#'; }
  for (let y = 0; y < H; y++) { tiles[y][0] = '#'; tiles[y][W - 1] = '#'; }

  // the road: shrine (region 7) up through the Wind Gate to the Cairn (region 9),
  // with spurs so every region is connected, not just visited in a line
  const centres = REGION_NAMES.map((_, r) => [(r % 3) * 22 + 11, Math.floor(r / 3) * 10 + 5]);
  const start = { x: 4, y: 25 };
  const shrine = { x: 3, y: 25 };
  carveRoad(world, rng, start.x, start.y, ...centres[7]);
  carveRoad(world, rng, ...centres[7], ...centres[4]);
  carveRoad(world, rng, ...centres[4], ...centres[1]);
  carveRoad(world, rng, ...centres[1], ...centres[2]);
  carveRoad(world, rng, ...centres[4], ...centres[5]);
  carveRoad(world, rng, ...centres[5], ...centres[8]);
  carveRoad(world, rng, ...centres[4], ...centres[3]);
  carveRoad(world, rng, ...centres[3], ...centres[0]);
  carveRoad(world, rng, ...centres[7], ...centres[6]);
  carveRoad(world, rng, ...centres[2], ...centres[8]);
  setTile(world, shrine.x, shrine.y, '*');
  world.start = start; world.shrine = shrine;

  // gates ON the road, gear BEFORE them: the route teaches the tool, then tests it
  const roadList = [...world.road].map((s) => s.split(',').map(Number))
    .filter(([x, y]) => Math.abs(x - start.x) + Math.abs(y - start.y) > 6);
  const gateAt = (region, ch, gearKey, gearRegion) => {
    const spots = roadList.filter(([x, y]) => regionOf(x, y) === region);
    if (!spots.length) return null;
    const [gx, gy] = spots[Math.floor(spots.length / 2)];
    setTile(world, gx, gy, ch);
    // a short wall of the same gate so walking around is a real detour, not one step
    for (const [dx, dy] of [[0, -1], [0, 1]]) {
      if (tileAt(world, gx + dx, gy + dy) === '.') setTile(world, gx + dx, gy + dy, ch);
    }
    const gearSpots = roadList.filter(([x, y]) => regionOf(x, y) === gearRegion);
    const [ix, iy] = gearSpots.length ? gearSpots[Math.floor(gearSpots.length / 3)] : [start.x + 2, start.y];
    return { gate: { x: gx, y: gy, ch }, item: { key: gearKey, x: ix, y: iy } };
  };
  world.items = [];
  for (const g of [
    gateAt(1, '=', 'axe', 4),      // ice on the Pinefall road, axe at the Wind Gate
    gateAt(5, 'O', 'rope', 4),     // chasm past Goat Market, rope at the Wind Gate
    gateAt(0, '%', 'lantern', 3),  // dark grove in Bellmeadow, lantern in Scree Chapel
  ]) if (g) world.items.push(g.item);
  // optional gear off the road: worth the detour, never required
  const offRoad = () => {
    for (let i = 0; i < 200; i++) {
      const x = rng.int(2, W - 3), y = rng.int(2, H - 3);
      if (tileAt(world, x, y) === '.' && !world.road.has(x + ',' + y)) return { x, y };
    }
    return { x: 10, y: 10 };
  };
  world.items.push({ key: 'salt', ...offRoad() }, { key: 'knife', ...offRoad() }, { key: 'crampons', ...offRoad() });

  // one quest per seed, placed far from home, with a TRUE clue naming region + ground
  const kind = rng.pick(['relic', 'curse', 'beast']);
  const qRegion = rng.pick([2, 8, 0]);
  const qSpots = roadList.filter(([x, y]) => regionOf(x, y) === qRegion);
  const [qx, qy] = qSpots.length ? qSpots[qSpots.length - 1] : centres[qRegion];
  const names = { relic: rng.pick(RELICS), curse: rng.pick(CURSES), beast: rng.pick(BEASTS) };
  world.quest = {
    kind, name: names[kind], x: qx, y: qy, region: qRegion, done: false,
    glyph: kind === 'relic' ? '◆' : kind === 'curse' ? '♪' : 'B',
  };
  const groundWord = { 2: 'where meltwater sings over ice', 8: 'among the nine cold cairns', 0: 'where the meadow bells grow quiet' }[qRegion];
  const verb = { relic: 'recover', curse: 'break', beast: 'drive out' }[kind];
  world.clue = `True clue: ${verb} ${world.quest.name} in Region ${qRegion + 1}, ${regionName(qRegion)}, ${groundWord}. The road there is real; so is the way back — until you take it.`;
  world.objective = `${verb[0].toUpperCase() + verb.slice(1)} ${world.quest.name} (Region ${qRegion + 1})`;
  return world;
}

// The way home is not the way out: avalanche, flood and night rewrite the pass.
export function transformReturn(world) {
  const rng = world.rng;
  let sealed = 0;
  for (const key of world.road) {
    const [x, y] = key.split(',').map(Number);
    if (regionOf(x, y) === 4 && rng.chance(0.4)) { setTile(world, x, y, '#'); sealed++; }
    if (regionOf(x, y) === 7 && tileAt(world, x, y) === '.' && rng.chance(0.35)) setTile(world, x, y, '~');
  }
  // guarantee the shrine road itself still exists: home must be reachable, just different
  carveRoad(world, rng, world.shrine.x + 2, world.shrine.y, 33, 25);
  return sealed;
}
