// Turn rules: verbs, terrain as a weapon, intents resolving, the changed return.
import { buildWorld, passable, tileAt, regionOf, transformReturn, GEAR } from './world.js';
import { makeFoe, rollIntent, dist } from './foes.js';

export function newRun(seed) {
  const world = buildWorld(seed);
  const rng = world.rng;
  const state = {
    world, seed: String(seed), turn: 0, phase: 'out', cause: '', kills: 0,
    player: { x: world.start.x, y: world.start.y, hp: 14, maxHp: 14, gear: new Set(), salt: 1, braced: false, movedLast: false },
    foes: [], log: [], night: false, visited: new Set([regionOf(world.start.x, world.start.y)]),
  };
  const kinds = ['wolf', 'crow', 'goat', 'ape'];
  for (let r = 0; r < 9; r++) {
    if (r === 6) continue; // the shrine region is safe ground
    const n = r === 4 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      for (let tries = 0; tries < 60; tries++) {
        const x = (r % 3) * 22 + rng.int(2, 19), y = Math.floor(r / 3) * 10 + rng.int(1, 8);
        if (tileAt(world, x, y) === '.' && dist({ x, y }, state.player) > 8) {
          state.foes.push(makeFoe(rng.pick(kinds), x, y, rng)); break;
        }
      }
    }
  }
  if (world.quest.kind === 'beast') {
    state.foes.push(makeFoe('beast', world.quest.x, world.quest.y, rng, world.quest.name));
  }
  for (const f of state.foes) rollIntent(f);
  say(state, `Seed ${seed}. ${world.clue}`);
  say(state, 'Reach the quest, then come home to the * shrine. Death ends the run.');
  return state;
}

export function say(state, text) {
  state.log.push(text);
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}
const foeAt = (state, x, y) => state.foes.find((f) => f.x === x && f.y === y && f.hp > 0);

function hurtPlayer(state, dmg, why) {
  if (state.player.braced && dmg > 0) {
    say(state, `Braced! ${why} breaks against your stance — no damage.`);
    return false;
  }
  state.player.hp -= dmg;
  say(state, `${why} — you take ${dmg}. HP ${Math.max(0, state.player.hp)}/${state.player.maxHp}.`);
  if (state.player.hp <= 0) {
    state.phase = 'dead';
    state.cause = why;
    say(state, 'The mountain keeps you. The bells ring once, for nobody.');
  }
  return true;
}

function hurtFoe(state, foe, dmg, why) {
  foe.hp -= dmg;
  say(state, `${why} ${foe.name} takes ${dmg} (HP ${Math.max(0, foe.hp)}/${foe.maxHp}).`);
  if (foe.hp <= 0) {
    state.kills++;
    say(state, `${foe.name} is done. The pass is quieter.`);
    if (foe.kind === 'beast') completeQuest(state);
  }
}

function completeQuest(state) {
  if (state.world.quest.done) return;
  state.world.quest.done = true;
  state.phase = 'return';
  state.night = true;
  const sealed = transformReturn(state.world);
  const rng = state.world.rng;
  for (let i = 0; i < 4; i++) {
    const x = state.player.x + rng.pick([-6, -4, 4, 6]), y = state.player.y + rng.pick([-3, 3]);
    if (passable(state.world, x, y, state.player.gear) && !foeAt(state, x, y)) {
      const w = makeFoe('wraith', x, y, rng); rollIntent(w); state.foes.push(w);
    }
  }
  say(state, `QUEST DONE. Night falls. An avalanche seals ${sealed} road tiles at the Wind Gate; meltwater floods the Low Ford; echo wraiths wake.`);
  say(state, 'RETURN: reach the * Trailhead Shrine (Region 7) by whatever road still exists.');
}

function terrainStep(state, x, y, dx, dy) {
  const t = tileAt(state.world, x, y);
  const p = state.player;
  if (t === '=' && !p.gear.has('axe')) {
    say(state, 'Ice without an axe: you slide!');
    let cx = x, cy = y;
    while (tileAt(state.world, cx + dx, cy + dy) === '=' && passable(state.world, cx + dx, cy + dy, p.gear) && !foeAt(state, cx + dx, cy + dy)) { cx += dx; cy += dy; }
    p.x = cx; p.y = cy;
    if (!passable(state.world, cx + dx, cy + dy, p.gear)) hurtPlayer(state, 1, 'You slam into the ice edge');
    return;
  }
  if (t === ':' && !p.gear.has('crampons') && state.world.rng.chance(0.4)) {
    if (passable(state.world, x, y + 1, p.gear) && !foeAt(state, x, y + 1)) {
      p.y = y + 1; say(state, 'Scree gives way — you slide downhill. Crampons would hold.');
      return;
    }
  }
  if (t === '~') say(state, 'Meltwater to the knees. Cold, loud, and everything heard that.');
  if (t === '%') say(state, 'Lantern light holds the dark grove back, barely.');
}

export function playerVerb(state, verb, dx = 0, dy = 0) {
  if (state.phase === 'dead' || state.phase === 'won') return;
  const p = state.player;
  p.braced = false; p.movedLast = false;

  if (verb === 'move') {
    const nx = p.x + dx, ny = p.y + dy;
    const foe = foeAt(state, nx, ny);
    if (foe) { strike(state, foe); }
    else if (!passable(state.world, nx, ny, p.gear)) {
      const t = tileAt(state.world, nx, ny);
      const need = { O: 'a hemp rope', '%': 'a storm lantern' }[t];
      say(state, need ? `Blocked: that way needs ${need}. Find the gear first — the clue road provides.` : 'Rock. The mountain says no.');
      return; // bumping rock costs no turn
    } else {
      p.x = nx; p.y = ny; p.movedLast = true;
      terrainStep(state, p.x, p.y, dx, dy);
      pickup(state);
      questTouch(state);
    }
  } else if (verb === 'brace') {
    p.braced = true;
    say(state, 'You brace behind your pack, axe haft across. Lunges will break on you.');
  } else if (verb === 'lure') {
    const near = state.foes.filter((f) => f.hp > 0 && dist(f, p) === 1);
    if (!near.length) { say(state, 'Lure needs a foe beside you: give ground and let it follow onto bad footing.'); return; }
    // give ground: step to the safest neighbouring tile, foes follow into yours
    const old = { x: p.x, y: p.y };
    const exits = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([ex, ey]) => ({ x: p.x + ex, y: p.y + ey }))
      .filter((t) => passable(state.world, t.x, t.y, p.gear) && !foeAt(state, t.x, t.y));
    exits.sort((a, b) => scoreGround(state, b) - scoreGround(state, a));
    if (exits.length) { p.x = exits[0].x; p.y = exits[0].y; p.movedLast = true; }
    for (const foe of near) {
      const ground = tileAt(state.world, old.x, old.y);
      foe.x = old.x; foe.y = old.y;
      if ([':', '=', '~'].includes(ground)) {
        foe.staggered = 1;
        hurtFoe(state, foe, 2, `Lured onto ${{ ':': 'scree', '=': 'ice', '~': 'meltwater' }[ground]}!`);
        say(state, `${foe.name} is STAGGERED — strike it free next turn.`);
      } else say(state, `${foe.name} follows you onto firm ground. Lure works best from scree, ice or water.`);
    }
    pickup(state);
  } else if (verb === 'salt') {
    const near = state.foes.filter((f) => f.hp > 0 && dist(f, p) <= 3).sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (!near) { say(state, 'No foe within salt range (3).'); return; }
    if (p.salt <= 0) { say(state, 'Salt pouch is empty.'); return; }
    p.salt--; near.blind = 2; near.staggered = 1;
    say(state, `Salt in the eyes! ${near.name} is blind and STAGGERED. Salt left: ${p.salt}.`);
  } else if (verb === 'wait') {
    say(state, 'You wait, listening to the bells that are not ringing.');
  }
  endTurn(state);
}
function scoreGround(state, t) {
  const ch = tileAt(state.world, t.x, t.y);
  return { ':': 3, '=': 3, '~': 2, '.': 1 }[ch] || 0;
}
function strike(state, foe) {
  const p = state.player;
  let dmg = 2 + (p.gear.has('knife') ? 1 : 0);
  if (foe.intent === 'brace' && foe.staggered === 0) {
    say(state, `Your strike glances off ${foe.name}'s BRACE. Lure it or salt it instead.`);
    return;
  }
  if (foe.staggered > 0) { dmg *= 2; say(state, 'Staggered foe, full swing!'); }
  hurtFoe(state, foe, dmg, 'Strike!');
}
function pickup(state) {
  const p = state.player;
  const i = state.world.items.findIndex((it) => it.x === p.x && it.y === p.y);
  if (i < 0) return;
  const [item] = state.world.items.splice(i, 1);
  if (item.key === 'salt') { p.salt += 2; say(state, `Picked up salt pouch (+2 throws, now ${p.salt}).`); }
  else { p.gear.add(item.key); say(state, `GEAR: ${GEAR[item.key].name} — ${GEAR[item.key].blurb}.`); }
}
function questTouch(state) {
  const q = state.world.quest, p = state.player;
  if (!q.done && q.kind !== 'beast' && p.x === q.x && p.y === q.y) {
    say(state, q.kind === 'relic' ? `You take ${q.name}. It is colder than the ice.` : `You ring the stone and ${q.name} breaks like thin ice.`);
    completeQuest(state);
  }
  if (state.phase === 'return' && tileAt(state.world, p.x, p.y) === '*') {
    state.phase = 'won';
    say(state, 'Home. The shrine bell answers yours. The pass lets you go — this time.');
  }
}

function foeStep(state, foe) {
  const p = state.player;
  if (foe.hp <= 0 || state.phase === 'dead') return;
  if (foe.blind > 0) { foe.blind--; say(state, `${foe.name} blunders, blinded.`); return; }
  if (foe.staggered > 0) { foe.staggered--; return; }
  const d = dist(foe, p);
  const stepToward = () => {
    const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dy]) => ({ x: foe.x + dx, y: foe.y + dy }))
      .filter((t) => passable(state.world, t.x, t.y, new Set(['rope', 'lantern'])) && !foeAt(state, t.x, t.y) && !(t.x === p.x && t.y === p.y))
      .sort((a, b) => dist(a, p) - dist(b, p));
    if (opts.length && dist(opts[0], p) < d) { foe.x = opts[0].x; foe.y = opts[0].y; }
  };
  if (d > 8 && foe.kind !== 'beast') return; // the far pass minds its own business
  switch (foe.intent) {
    case 'lunge':
      if (d === 1) {
        const landed = hurtPlayer(state, foe.dmg, `${foe.name} lunges`);
        if (!landed) { foe.staggered = 1; say(state, `${foe.name} is STAGGERED on your brace.`); }
      } else { stepToward(); stepToward(); if (dist(foe, p) === 1) hurtPlayer(state, Math.max(1, foe.dmg - 1), `${foe.name} lunges in`); }
      break;
    case 'brace': say(state, `${foe.name} braces, watching your hands.`); break;
    case 'circle':
      if (d === 1 && !p.movedLast) hurtPlayer(state, foe.dmg, `${foe.name} circles and cuts`);
      else if (d === 1) say(state, `${foe.name} circles where you were. Moving saved you.`);
      else stepToward();
      break;
    case 'spit':
      if (d <= 3) hurtPlayer(state, 1, `${foe.name} spits grit and bell-dust`);
      else stepToward();
      break;
    default: stepToward();
  }
}

function endTurn(state) {
  state.turn++;
  state.visited.add(regionOf(state.player.x, state.player.y));
  for (const foe of state.foes) foeStep(state, foe);
  state.foes = state.foes.filter((f) => f.hp > 0);
  for (const foe of state.foes) rollIntent(foe);
  // Wind Gate gusts: exposed ground, every fifth turn, telegraphed in the log
  if (regionOf(state.player.x, state.player.y) === 4 && state.turn % 5 === 4) {
    say(state, 'The Wind Gate inhales — next turn a gust shoves you east unless you brace.');
  }
  if (regionOf(state.player.x, state.player.y) === 4 && state.turn % 5 === 0 && !state.player.braced) {
    const nx = state.player.x + 1;
    if (passable(state.world, nx, state.player.y, state.player.gear) && !foeAt(state, nx, state.player.y)) {
      state.player.x = nx; say(state, 'Gust! You are shoved east.');
    }
  }
  state.player.braced = false;
}
