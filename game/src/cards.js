// cards.js — the four lantern suits, the 36-card deck, and seeded shuffling.
// Every card is a suit + a value 1..9; cost rises with value, so a hand is
// always a choice between one heavy lantern and two light ones.

export const SUITS = {
  ember: { glyph: '◆', label: 'Ember', verb: 'Burn', names: ['Spark', 'Kindling', 'Cinder', 'Flame', 'Bonfire', 'Pyre', 'Furnace', 'Wildfire', 'Sunfall'] },
  tide: { glyph: '●', label: 'Tide', verb: 'Shield', names: ['Ripple', 'Pool', 'Brook', 'Current', 'Harbour', 'Deluge', 'Maelstrom', 'Tsunami', 'Moonsea'] },
  grove: { glyph: '▲', label: 'Grove', verb: 'Mend', names: ['Seed', 'Sprout', 'Sapling', 'Thicket', 'Orchard', 'Groveheart', 'Old Oak', 'Worldroot', 'First Tree'] },
  star: { glyph: '★', label: 'Star', verb: 'Draw', names: ['Dust', 'Comet', 'Lantern Star', 'Northlight', 'Constellation', 'Nova', 'Supernova', 'Galaxy', 'First Light'] },
};
export const SUIT_KEYS = Object.keys(SUITS);

/** Cost curve: values 1-3 cost 1, 4-6 cost 2, 7-9 cost 3. */
export function cardCost(value) { return value <= 3 ? 1 : value <= 6 ? 2 : 3; }

/** One-line effect text printed on the card face. */
export function effectText(card) {
  const v = card.value;
  if (card.suit === 'ember') return `Burn the House for ${v}`;
  if (card.suit === 'tide') return `Gain ${v} shield`;
  if (card.suit === 'grove') return `Heal ${Math.ceil(v / 2)}, burn ${Math.floor(v / 2)}`;
  return `Burn ${Math.max(0, v - 1)}, draw 1`;
}

let nextId = 1;
export function makeCard(suit, value) {
  return { id: nextId++, suit, value, cost: cardCost(value), name: SUITS[suit].names[value - 1] };
}

/** A fresh 36-card deck: every suit, values 1..9. */
export function buildDeck() {
  const deck = [];
  for (const suit of SUIT_KEYS) for (let v = 1; v <= 9; v++) deck.push(makeCard(suit, v));
  return deck;
}

/** Deterministic RNG (mulberry32) so ?seed= replays the same duel. */
export function seededRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(deck, rng) {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
