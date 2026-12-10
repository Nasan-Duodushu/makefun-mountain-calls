// Rendering: the map must read at a glance, shrunk, in a screenshot sheet.
// Big ASCII, strong colour per meaning, panels naming seed/region/quest/clue/gear.
import { W, H, tileAt, regionOf, regionName, GEAR } from './world.js';
import { INTENT_TEXT, dist } from './foes.js';

const TILE_CLASS = {
  '#': 'rock', '^': 'peak', 'T': 'pine', '.': 'road', '"': 'meadow', '=': 'ice',
  ':': 'scree', '~': 'water', 'O': 'chasm', '%': 'dark', '*': 'shrine',
};
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function mapHtml(state) {
  const { world, player } = state;
  const foeMap = new Map(state.foes.filter((f) => f.hp > 0).map((f) => [f.x + ',' + f.y, f]));
  const itemMap = new Map(world.items.map((i) => [i.x + ',' + i.y, i]));
  let out = '';
  for (let y = 0; y < H; y++) {
    let row = '';
    for (let x = 0; x < W; x++) {
      const key = x + ',' + y;
      const regionEdge = x % 22 === 0 || y % 10 === 0;
      if (x === player.x && y === player.y) row += '<span class="player">@</span>';
      else if (foeMap.has(key)) {
        const f = foeMap.get(key);
        const intent = INTENT_TEXT[f.intent] || INTENT_TEXT.circle;
        row += `<span class="foe foe-${f.kind}" title="${esc(f.name)} — ${intent.label}">${f.glyph}</span>`;
      } else if (!world.quest.done && world.quest.kind !== 'beast' && x === world.quest.x && y === world.quest.y) {
        row += `<span class="quest">${world.quest.glyph}</span>`;
      } else if (itemMap.has(key)) {
        row += `<span class="item">${GEAR[itemMap.get(key).key].glyph}</span>`;
      } else if (x % 22 === 1 && y % 10 === 1) {
        // region number stamped in each region's corner: nine regions, readable shrunk
        row += `<span class="region-num">${regionOf(x, y) + 1}</span>`;
      } else {
        const t = tileAt(world, x, y);
        row += `<span class="${TILE_CLASS[t] || 'road'}${regionEdge ? ' edge' : ''}">${t}</span>`;
      }
    }
    out += row + '\n';
  }
  return out;
}

export function panelHtml(state) {
  const { world, player } = state;
  const region = regionOf(player.x, player.y);
  const hearts = '♥'.repeat(Math.max(0, player.hp)) + '·'.repeat(Math.max(0, player.maxHp - player.hp));
  const gear = [...player.gear].map((k) => `${GEAR[k].glyph} ${GEAR[k].name}`).join('<br>') || 'bare hands and a pack';
  const near = state.foes.filter((f) => f.hp > 0 && dist(f, player) <= 6)
    .sort((a, b) => dist(a, player) - dist(b, player)).slice(0, 4);
  const intents = near.length ? near.map((f) => {
    const it = INTENT_TEXT[f.intent] || INTENT_TEXT.circle;
    return `<div class="intent"><b>${f.glyph} ${esc(f.name)}</b> HP ${f.hp}/${f.maxHp} · ${dist(f, player)} away<br>` +
      `<span class="intent-name">${it.icon} ${it.label}</span> — ${it.counter}</div>`;
  }).join('') : '<div class="intent calm">No foe within 6. The pass breathes.</div>';
  const objective = state.phase === 'return'
    ? 'RETURN to the * Trailhead Shrine (Region 7) — avalanche, flood and night have changed the road'
    : world.objective;
  return `
  <div class="seed">SEED <b>${esc(state.seed)}</b> · TURN ${state.turn} · ${state.night ? '🌙 NIGHT — THE RETURN' : '☀ THE WAY OUT'}</div>
  <div class="region">REGION ${region + 1} / 9 — ${esc(regionName(region))}</div>
  <div class="hp">${hearts} <b>${Math.max(0, player.hp)}/${player.maxHp}</b></div>
  <h3>QUEST</h3><div class="quest-line">${esc(objective)}</div>
  <div class="clue">${esc(world.clue)}</div>
  <h3>GEAR (gates danger)</h3><div class="gear">${gear}<br>: salt ×${player.salt} (T to throw)</div>
  <h3>FOE INTENTS — choose your verb</h3>${intents}
  <h3>VERBS</h3><div class="verbs">
    <button data-verb="brace">B Brace</button><button data-verb="lure">L Lure</button>
    <button data-verb="salt">T Salt</button><button data-verb="wait">. Wait</button>
  </div>
  <div class="keys">Move/attack: arrows · WASD · vi-keys · click a tile<br>
  Strike = walk into a foe · R new seed · Enter restart same seed</div>
  <h3>LOG</h3><div class="log">${state.log.slice(-5).map((l) => `<div>${esc(l)}</div>`).join('')}</div>
  <div class="credits">ASCII art drawn in code for this game; no external assets. A Nine Bells of the Pass run.</div>`;
}

export function endHtml(state) {
  const won = state.phase === 'won';
  const region = regionOf(state.player.x, state.player.y);
  return `<div class="end-card">
    <div class="end-title">${won ? '🔔 THE PASS LETS YOU GO' : '☠ THE MOUNTAIN KEEPS YOU'}</div>
    <div class="end-sub">${won ? 'Quest done, shrine reached, bells answered.' : esc(state.cause || 'Death ends the run.')}</div>
    <table>
      <tr><td>Seed</td><td>${esc(state.seed)}</td></tr>
      <tr><td>Quest</td><td>${esc(state.world.objective)} — ${state.world.quest.done ? 'DONE' : 'unfinished'}</td></tr>
      <tr><td>Reached</td><td>Region ${region + 1} / 9, ${esc(regionName(region))} · visited ${state.visited.size} regions</td></tr>
      <tr><td>Turns</td><td>${state.turn}</td></tr>
      <tr><td>Foes felled</td><td>${state.kills}</td></tr>
      <tr><td>Gear carried</td><td>${[...state.player.gear].map((k) => GEAR[k].name).join(', ') || 'none'}</td></tr>
    </table>
    <div class="end-keys">Enter — same seed again &nbsp;·&nbsp; R — a new mountain</div>
  </div>`;
}
