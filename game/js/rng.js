// Seeded randomness: one seed, one pass, one quest. Same seed = same mountain.
export function hashSeed(text) {
  let h = 2166136261;
  for (const ch of String(text)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class Rng {
  constructor(seed) {
    this.state = hashSeed(seed) || 1;
    this.seedLabel = String(seed);
  }
  next() {
    // mulberry32: small, fast, good enough for a mountain
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(lo, hi) { return lo + Math.floor(this.next() * (hi - lo + 1)); }
  pick(list) { return list[Math.floor(this.next() * list.length)]; }
  chance(p) { return this.next() < p; }
  shuffle(list) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
}

export const REGION_NAMES = [
  'Bellmeadow', 'Pinefall', 'Meltwater Stair',
  'Scree Chapel', 'The Wind Gate', 'Goat Market Ruin',
  'Trailhead Shrine', 'Low Ford', 'Cairn of Nine Bells',
];

export const RELICS = ['the Ninth Bell', 'a saint\'s iron tooth', 'the Passkeeper\'s key', 'a bell with no tongue'];
export const BEASTS = ['Old Avalanche', 'the Toll-Taker', 'Mother Scree', 'the Bell-Eater'];
export const CURSES = ['the curse of the unanswered bell', 'the curse of the long echo', 'the curse of frozen names'];
