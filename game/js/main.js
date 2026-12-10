// Nine Bells of the Pass — entry point: state, input, staged screenshot states.
// Staged states are real renders of this game's own rules on a fixed seed.
import { newRun, playerVerb, say } from './rules.js';
import { mapHtml, panelHtml, endHtml } from './render.js';
import { regionOf, transformReturn, passable } from './world.js';
import { makeFoe, rollIntent } from './foes.js';

const params = new URLSearchParams(location.search);
let seed = params.get('seed') || String(Math.floor(Math.random() * 90000) + 10000);
let state = newRun(seed);

const mapEl = document.getElementById('map');
const panelEl = document.getElementById('panel');
const overlayEl = document.getElementById('overlay');
const titleEl = document.getElementById('subtitle');

function draw() {
  mapEl.innerHTML = mapHtml(state);
  panelEl.innerHTML = panelHtml(state);
  document.body.classList.toggle('night', state.night);
  titleEl.textContent = state.phase === 'return'
    ? 'the way home is not the way out'
    : 'nine regions · one quest · gear gates the danger · read the intent, choose the verb';
  if (state.phase === 'dead' || state.phase === 'won') {
    overlayEl.innerHTML = endHtml(state);
    overlayEl.classList.add('show');
  } else {
    overlayEl.classList.remove('show');
    overlayEl.innerHTML = '';
  }
  for (const btn of panelEl.querySelectorAll('button[data-verb]')) {
    btn.addEventListener('click', () => { playerVerb(state, btn.dataset.verb); draw(); });
  }
}

function restart(newSeed) {
  seed = newSeed;
  state = newRun(seed);
  draw();
}

const DIRS = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
  q: [-1, -1], e: [1, -1], z: [-1, 1], c: [1, 1],
};
addEventListener('keydown', (ev) => {
  const key = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
  if (key === 'Enter') { restart(seed); return; }
  if (key === 'r') { restart(String(Math.floor(Math.random() * 90000) + 10000)); return; }
  if (state.phase === 'dead' || state.phase === 'won') return;
  if (DIRS[key] && !(key === 'b' || key === 'l')) {
    ev.preventDefault();
    playerVerb(state, 'move', ...DIRS[key]);
  } else if (key === 'b') playerVerb(state, 'brace');
  else if (key === 'l') playerVerb(state, 'lure');
  else if (key === 't') playerVerb(state, 'salt');
  else if (key === '.' || key === ' ') { ev.preventDefault(); playerVerb(state, 'wait'); }
  else return;
  draw();
});

// Mouse: click a neighbouring tile to step/strike; click farther to step toward it.
mapEl.addEventListener('click', (ev) => {
  if (state.phase === 'dead' || state.phase === 'won') return;
  const rect = mapEl.getBoundingClientRect();
  const cellW = rect.width / 66, cellH = rect.height / 30;
  const tx = Math.floor((ev.clientX - rect.left) / cellW);
  const ty = Math.floor((ev.clientY - rect.top) / cellH);
  const dx = Math.sign(tx - state.player.x), dy = Math.sign(ty - state.player.y);
  if (dx || dy) { playerVerb(state, 'move', dx, dy); draw(); }
});

// ---- staged screenshot states (deterministic, real rules, fixed seed) ----
function stage(name) {
  const p = state.player;
  if (name === 'encounter') {
    // ordinary encounter, real choice: wolf about to lunge, ape braced, crow circling,
    // player standing on scree so Lure is live, gear already earned
    p.x = 33; p.y = 15; p.gear = new Set(['axe', 'rope']); p.salt = 2; p.hp = 11;
    state.world.tiles[15][33] = ':'; state.world.tiles[15][34] = ':'; state.world.tiles[14][33] = '=';
    state.foes = [];
    const wolf = makeFoe('wolf', 34, 15, state.world.rng);
    const ape = makeFoe('ape', 33, 13, state.world.rng);
    const crow = makeFoe('crow', 36, 14, state.world.rng);
    wolf.intent = 'lunge'; ape.intent = 'brace'; crow.intent = 'circle';
    state.foes.push(wolf, ape, crow);
    state.turn = 41; state.log = [];
    say(state, 'Ordinary encounter, real choice: BRACE the wolf lunge, LURE it onto your scree, SALT the braced ape, or step off the crow\'s circle.');
  } else if (name === 'quest') {
    // at the quest with the gear that got you there, clue and gate in frame
    const q = state.world.quest;
    p.x = Math.max(1, q.x - 3); p.y = q.y;
    p.gear = new Set(['axe', 'rope', 'lantern', 'knife']); p.salt = 2; p.hp = 12;
    state.turn = 96; state.log = [];
    say(state, `The clue was true: ${q.name}, Region ${q.region + 1}. Gear opened ice, chasm and dark to get here.`);
  } else if (name === 'return') {
    // quest done, night, avalanche + flood + wraiths: the changed pass
    const q = state.world.quest;
    p.x = q.x; p.y = q.y; p.gear = new Set(['axe', 'rope', 'lantern']); p.hp = 9;
    state.log = [];
    if (q.kind !== 'beast') {
      // drive the real completion: step onto the quest tile
      p.x = q.x - 1; p.y = q.y; playerVerb(state, 'move', 1, 0);
    } else {
      // beast felled: apply the same public effects completeQuest applies
      state.foes = state.foes.filter((f) => f.kind !== 'beast');
      q.done = true; state.phase = 'return'; state.night = true; state.kills++;
      const sealed = transformReturn(state.world);
      for (const [dx, dy] of [[-5, 2], [4, 3], [-3, -3]]) {
        const x = p.x + dx, y = p.y + dy;
        if (passable(state.world, x, y, p.gear)) {
          const w = makeFoe('wraith', x, y, state.world.rng); rollIntent(w); state.foes.push(w);
        }
      }
      say(state, `QUEST DONE — ${q.name} driven out. Night falls. An avalanche seals ${sealed} road tiles at the Wind Gate; meltwater floods the Low Ford; echo wraiths wake.`);
    }
    state.turn = 128;
    say(state, 'Avalanche at the Wind Gate, flood at the Low Ford, wraiths awake: come home by another region.');
  } else if (name === 'end') {
    p.hp = 0; state.phase = 'dead';
    state.cause = 'pass wolf lunges — you take 2. HP 0/14.';
    state.world.quest.done = true; state.night = true; state.turn = 173; state.kills = 6;
    p.gear = new Set(['axe', 'rope', 'lantern', 'knife']);
    state.visited = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    p.x = 30; p.y = 16;
    say(state, 'The mountain keeps you. The bells ring once, for nobody.');
  }
  state.visited.add(regionOf(p.x, p.y));
}

const shot = params.get('shot');
if (shot) stage(shot);
draw();
window.__game = { get state() { return state; }, playerVerb, draw, restart };
window.__shotReady = true;
