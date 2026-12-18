// relics.js — the draftable relics that bend Lantern Ledger's rules.
// You draft 1 of 3 at the first lighting and again every third turn; each
// relic is a permanent, visible rule change, so no two duels build alike.
// Effects are applied in duel.js, keyed by relic id via hasRelic().

export const RELICS = {
  'ember-heart': { glyph: '◆', name: 'Ember Heart', text: 'Your Ember cards burn +1', hue: '#ff5a3c' },
  'tide-ward': { glyph: '●', name: 'Tide Ward', text: 'Your shield never cools overnight', hue: '#39b6ff' },
  'star-lens': { glyph: '★', name: 'Star Lens', text: 'Draw +1 card each of your turns', hue: '#ffd23c' },
  'second-wick': { glyph: '✦', name: 'Second Wick', text: '+1 energy on every even turn', hue: '#ffb03a' },
  'grove-root': { glyph: '▲', name: 'Grove Root', text: 'Your Grove cards heal +2', hue: '#4ade80' },
  'chain-oil': { glyph: '⛓', name: 'Chain Oil', text: 'Combo burn bonuses are +1 stronger', hue: '#e879f9' },
  'brass-ledger': { glyph: '▤', name: 'Brass Ledger', text: 'Discarding grants +2 energy, not +1', hue: '#c9a24b' },
  'wick-trimmer': { glyph: '✂', name: 'Wick Trimmer', text: 'Your first card each turn costs 1 less', hue: '#a5d8ff' },
};
export const RELIC_IDS = Object.keys(RELICS);

export function hasRelic(state, id) { return state.relics.includes(id); }

/** Three distinct unowned relics to choose from, or null when the shelf is bare. */
export function rollDraft(state) {
  const pool = RELIC_IDS.filter((id) => !state.relics.includes(id));
  if (pool.length === 0) return null;
  const picks = [];
  while (picks.length < Math.min(3, pool.length)) {
    const id = pool[Math.floor(state.rng() * pool.length)];
    if (!picks.includes(id)) picks.push(id);
  }
  return picks;
}
