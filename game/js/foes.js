// Foes with telegraphed intents. The tactical game is reading the intent and
// choosing the verb — strike, brace, lure, salt, or step away — before it lands.
export const FOE_KINDS = {
  wolf:   { glyph: 'w', name: 'pass wolf',   hp: 4, dmg: 2, intents: ['lunge', 'circle', 'lunge', 'brace'] },
  ape:    { glyph: 'A', name: 'stone ape',   hp: 7, dmg: 3, intents: ['brace', 'lunge', 'brace', 'circle'] },
  crow:   { glyph: 'c', name: 'bell crow',   hp: 2, dmg: 1, intents: ['circle', 'spit', 'circle', 'lunge'] },
  goat:   { glyph: 'g', name: 'toll goat',   hp: 5, dmg: 2, intents: ['brace', 'circle', 'lunge', 'circle'] },
  wraith: { glyph: 'W', name: 'echo wraith', hp: 5, dmg: 3, intents: ['spit', 'circle', 'spit', 'lunge'] },
  beast:  { glyph: 'B', name: 'the Beast',   hp: 14, dmg: 4, intents: ['lunge', 'brace', 'spit', 'circle'] },
};

export const INTENT_TEXT = {
  lunge:  { icon: '»', label: 'LUNGE',  counter: 'Brace it, or step off its line' },
  brace:  { icon: '▣', label: 'BRACE',  counter: 'Strikes glance off — Lure or Salt it' },
  circle: { icon: '↻', label: 'CIRCLE', counter: 'It hits if you stay put — move or strike' },
  spit:   { icon: '✦', label: 'SPIT',   counter: 'Range 2 — close in, brace, or break line' },
  stagger:{ icon: '✧', label: 'STAGGERED', counter: 'Free hit: strike now' },
};

let nextId = 1;
export function makeFoe(kind, x, y, rng, nameOverride) {
  const base = FOE_KINDS[kind];
  return {
    id: nextId++, kind, x, y,
    name: nameOverride || base.name,
    glyph: base.glyph, hp: base.hp, maxHp: base.hp, dmg: base.dmg,
    intents: base.intents, intentAt: rng.int(0, base.intents.length - 1),
    intent: null, staggered: 0, blind: 0,
  };
}
export function rollIntent(foe) {
  if (foe.staggered > 0) { foe.intent = 'stagger'; return foe.intent; }
  foe.intent = foe.intents[foe.intentAt % foe.intents.length];
  foe.intentAt++;
  return foe.intent;
}
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
