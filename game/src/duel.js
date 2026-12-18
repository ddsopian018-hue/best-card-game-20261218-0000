// duel.js — Lantern Ledger rules: turns, chain combos, relic drafts, the
// House's three phases, the open-ledger counterplay, and its AI. Pure logic
// with no DOM, so a whole duel can be simulated headlessly.
// THE OPEN LEDGER: the House plays face up — its whole hand is public and
// its intent (planned first card) is ringed on the felt. Once per turn,
// playing a card that matches the intent's suit or value AND is at least
// its value SNUFFS it: the intent card is discarded before the House can
// play it. So every hand asks: spend your strong matching card to snuff the
// threat, or chain it for Kindle/Stair/Twin bonuses and eat the burn?
// But as its lanterns fall the House changes the rules: at 20 it Raises
// (first burn each turn +2), at 10 it Collects (every burn +2 and your
// shield cools to nothing overnight).

import { buildDeck, shuffle, seededRng, SUITS } from './cards.js';
import { hasRelic, rollDraft } from './relics.js';

export const START_LIFE = 30;
export const HAND_LIMIT = 7;

export const PHASES = [
  { n: 1, name: 'The House Watches', rule: 'No house rule — yet', at: START_LIFE },
  { n: 2, name: 'The House Raises', rule: "House's first burn each turn +2", at: 20 },
  { n: 3, name: 'The House Collects', rule: 'Every House burn +2 · your shield cools to 0', at: 10 },
];
export function phaseForLife(life) { return life <= 10 ? 3 : life <= 20 ? 2 : 1; }

function makeDuelist(rng) {
  return {
    life: START_LIFE, shield: 0, energy: 3, maxEnergy: 3,
    deck: shuffle(buildDeck(), rng), hand: [], discard: [], discardedThisTurn: false,
  };
}

export function newDuel(seed = 1) {
  const rng = seededRng(seed);
  const state = {
    rng, turn: 1, active: 'player', over: null,
    player: makeDuelist(rng), house: makeDuelist(rng),
    chain: [], chainBonus: { burn: 0, heal: 0, draw: 0 },
    relics: [], draft: null, phase: 1, houseCardsThisTurn: 0,
    snuffedThisTurn: false, snuffs: 0,
    log: [], lastEvents: [],
  };
  drawCards(state, 'player', 5);
  drawCards(state, 'house', 5);
  state.houseIntent = planHouseTurn(state)[0] ?? null;
  state.draft = rollDraft(state); // opening draft: pick 1 of 3 before turn 1
  logLine(state, 'The House lights thirty lanterns. So do you.');
  return state;
}

/** Take a drafted relic; clears the pending draft. Returns the relic id. */
export function pickRelic(state, id) {
  if (!state.draft || !state.draft.includes(id)) return null;
  state.relics.push(id);
  state.draft = null;
  logLine(state, `Relic claimed — ${id.replace(/-/g, ' ')} joins your ledger.`);
  return id;
}

export function logLine(state, text) { state.log.unshift(text); state.log.length = Math.min(state.log.length, 7); }

export function drawCards(state, who, count) {
  const d = state[who];
  for (let i = 0; i < count; i++) {
    if (d.hand.length >= HAND_LIMIT) return;
    if (d.deck.length === 0) { d.deck = shuffle(d.discard, state.rng); d.discard = []; }
    if (d.deck.length) d.hand.push(d.deck.pop());
  }
}

function dealDamage(state, targetKey, amount, events) {
  const target = state[targetKey];
  const blocked = Math.min(target.shield, amount);
  target.shield -= blocked;
  const through = amount - blocked;
  target.life = Math.max(0, target.life - through);
  events.push({ kind: 'damage', who: targetKey, amount: through, blocked });
  if (target.life <= 0) state.over = targetKey === 'house' ? 'player' : 'house';
  if (targetKey === 'house' && !state.over) {
    const phase = phaseForLife(target.life);
    if (phase > state.phase) {
      state.phase = phase;
      const p = PHASES[phase - 1];
      logLine(state, `⚠ PHASE ${['I', 'II', 'III'][phase - 1]} — ${p.name}: ${p.rule}`);
      events.push({ kind: 'phase', phase });
    }
  }
  return through;
}

/** Combo bonuses for appending `card` to this turn's chain. */
export function comboFor(chain, card) {
  const prev = chain[chain.length - 1];
  if (!prev) return { burn: 0, heal: 0, draw: 0, labels: [] };
  const out = { burn: 0, heal: 0, draw: 0, labels: [] };
  if (prev.suit === card.suit) { out.burn += 2; out.labels.push('Kindled +2'); }
  if (card.value === prev.value + 1) { out.burn += 3; out.draw += 1; out.labels.push('Stair +3, draw'); }
  if (card.value === prev.value) { out.heal += 3; out.labels.push('Twin: heal 3'); }
  return out;
}

/**
 * Open-ledger counterplay: would playing `card` snuff the House's intent?
 * Once per player turn, a card matching the intent's suit OR value and at
 * least its value snuffs it. Returns the intent card, or null.
 */
export function counterFor(state, card) {
  const intent = state.houseIntent;
  if (!intent || !card || state.snuffedThisTurn || state.over) return null;
  if (!state.house.hand.includes(intent)) return null;
  const matches = card.suit === intent.suit || card.value === intent.value;
  return matches && card.value >= intent.value ? intent : null;
}

/** Snuff the House intent: discard it unplayed and re-plan its turn. */
function snuffIntent(state, events) {
  const intent = state.houseIntent;
  const i = state.house.hand.indexOf(intent);
  if (i < 0) return;
  state.house.hand.splice(i, 1);
  state.house.discard.push(intent);
  state.snuffedThisTurn = true;
  state.snuffs += 1;
  // No refund: denial itself is the prize — you spent a strong card to do it.
  state.houseIntent = planHouseTurn(state)[0] ?? null;
  events.push({ kind: 'counter', card: intent });
  logLine(state, `✂ SNUFFED — the House intent ${SUITS[intent.suit].glyph}${intent.value} ${intent.name} is discarded unplayed!`);
}

/** Play hand[index] for `who`. Returns events for animation, or null if illegal. */
export function playCard(state, who, index) {
  if (state.over || state.active !== who) return null;
  if (who === 'player' && state.draft) return null; // draft first, then play
  const me = state[who], foeKey = who === 'player' ? 'house' : 'player';
  const card = me.hand[index];
  // Wick Trimmer: your first card each turn costs 1 less.
  const cost = who === 'player' && state.chain.length === 0 && hasRelic(state, 'wick-trimmer')
    ? Math.max(0, card?.cost - 1) : card?.cost;
  if (!card || cost > me.energy) return null;
  me.hand.splice(index, 1);
  me.energy -= cost;
  const events = [{ kind: 'play', who, card }];
  const combo = comboFor(state.chain, card);
  if (who === 'player' && combo.burn > 0 && hasRelic(state, 'chain-oil')) {
    combo.burn += 1; combo.labels.push('Chain Oil +1');
  }
  state.chain.push(card);
  // Counterplay resolves before the card's own effect: snuff first, then burn.
  if (who === 'player' && counterFor(state, card)) snuffIntent(state, events);
  state.chainBonus.burn += combo.burn;
  state.chainBonus.heal += combo.heal;
  state.chainBonus.draw += combo.draw;
  // House phase rules: Raises = first burn +2; Collects = every burn +2.
  const houseBonus = who === 'house'
    ? (state.phase === 3 ? 2 : state.phase === 2 && state.houseCardsThisTurn === 0 ? 2 : 0) : 0;
  if (who === 'house') state.houseCardsThisTurn += 1;
  const v = card.value;
  if (card.suit === 'ember') {
    const relic = who === 'player' && hasRelic(state, 'ember-heart') ? 1 : 0;
    dealDamage(state, foeKey, v + combo.burn + relic + houseBonus, events);
  } else if (card.suit === 'tide') {
    me.shield += v; events.push({ kind: 'shield', who, amount: v });
    if (combo.burn) dealDamage(state, foeKey, combo.burn + houseBonus, events);
  } else if (card.suit === 'grove') {
    const root = who === 'player' && hasRelic(state, 'grove-root') ? 2 : 0;
    const heal = Math.ceil(v / 2) + combo.heal + root;
    me.life = Math.min(START_LIFE, me.life + heal);
    events.push({ kind: 'heal', who, amount: heal });
    dealDamage(state, foeKey, Math.floor(v / 2) + combo.burn + houseBonus, events);
  } else { // star
    dealDamage(state, foeKey, Math.max(0, v - 1) + combo.burn + houseBonus, events);
    drawCards(state, who, 1);
    if (v >= 7) me.energy += 1;
    events.push({ kind: 'draw', who, amount: 1 });
  }
  if (card.suit !== 'grove' && combo.heal) {
    me.life = Math.min(START_LIFE, me.life + combo.heal);
    events.push({ kind: 'heal', who, amount: combo.heal });
  }
  if (combo.draw) drawCards(state, who, combo.draw);
  me.discard.push(card);
  const whoName = who === 'player' ? 'You play' : 'House plays';
  logLine(state, `${whoName} ${SUITS[card.suit].glyph}${v} ${card.name}${combo.labels.length ? ' — ' + combo.labels.join(', ') : ''}`);
  state.lastEvents = events;
  return events;
}

/** Once per turn: discard a card for +1 energy. */
export function discardForEnergy(state, who, index) {
  const me = state[who];
  if (state.over || state.active !== who || me.discardedThisTurn || !me.hand[index]) return false;
  if (who === 'player' && state.draft) return false;
  const [card] = me.hand.splice(index, 1);
  me.discard.push(card);
  const gain = who === 'player' && hasRelic(state, 'brass-ledger') ? 2 : 1;
  me.energy += gain;
  me.discardedThisTurn = true;
  logLine(state, `${who === 'player' ? 'You discard' : 'House discards'} ${card.name} for +${gain} energy`);
  return true;
}

export function endTurn(state) {
  if (state.over) return;
  const next = state.active === 'player' ? 'house' : 'player';
  state.active = next;
  state.chain = [];
  state.chainBonus = { burn: 0, heal: 0, draw: 0 };
  if (next === 'house') state.houseCardsThisTurn = 0;
  const d = state[next];
  // Shield cools overnight — unless Tide Ward holds it, or the House
  // Collects (phase III) and taxes yours to nothing.
  if (next === 'player' && hasRelic(state, 'tide-ward')) { /* shield persists */ }
  else if (next === 'player' && state.phase === 3) d.shield = 0;
  else d.shield = Math.floor(d.shield / 2);
  d.maxEnergy = Math.min(6, 3 + Math.floor(state.turn / 2));
  d.energy = d.maxEnergy;
  d.discardedThisTurn = false;
  drawCards(state, next, 2);
  if (next === 'player') {
    state.turn += 1;
    state.snuffedThisTurn = false; // a fresh chance to counter the new intent
    if (hasRelic(state, 'star-lens')) drawCards(state, 'player', 1);
    if (hasRelic(state, 'second-wick') && state.turn % 2 === 0) d.energy += 1;
    state.houseIntent = planHouseTurn(state)[0] ?? null;
    logLine(state, `Turn ${state.turn}: your move.`);
    // Relic draft every third turn: turns 4, 7, 10, … pick 1 of 3 again.
    if (state.turn % 3 === 1 && state.turn > 1) {
      state.draft = rollDraft(state);
      if (state.draft) logLine(state, '✦ A relic draft — choose 1 of 3.');
    }
  }
}

/** Score a card for the House given the chain so far — greed with combo sight. */
function houseCardScore(state, card) {
  const house = state.house, player = state.player;
  const combo = comboFor(state.chain, card);
  let score = combo.burn * 1.4 + combo.heal + combo.draw * 1.5;
  if (card.suit === 'ember') score += card.value * 1.25;
  else if (card.suit === 'tide') score += card.value * (player.life > house.life ? 0.55 : 0.95);
  else if (card.suit === 'grove') score += Math.floor(card.value / 2) * 1.2 + (house.life < 18 ? Math.ceil(card.value / 2) * 1.3 : Math.ceil(card.value / 2) * 0.4);
  else score += Math.max(0, card.value - 1) * 1.1 + 1.6;
  if (card.value + combo.burn >= player.life + player.shield && card.suit !== 'tide') score += 100; // lethal
  return score / (0.55 + card.cost * 0.45);
}

/** The House's planned sequence (indexes into its hand), best-first greedy. */
export function planHouseTurn(state) {
  const savedChain = state.chain;
  const hand = [...state.house.hand];
  let energy = Math.min(6, 3 + Math.floor(state.turn / 2));
  const plan = [], chain = [];
  for (;;) {
    state.chain = chain;
    let best = -1, bestScore = 0.8;
    hand.forEach((card, i) => {
      if (card.cost <= energy) {
        const s = houseCardScore(state, card);
        if (s > bestScore) { bestScore = s; best = i; }
      }
    });
    if (best < 0) break;
    const [card] = hand.splice(best, 1);
    energy -= card.cost;
    chain.push(card);
    plan.push(card);
  }
  state.chain = savedChain;
  return plan;
}

/** Human-readable telegraph of the House's next move, phase bonus included. */
export function intentText(card, phase = 1) {
  if (!card) return 'Intent: the House hesitates…';
  const s = SUITS[card.suit];
  const bonus = phase >= 2 && card.suit !== 'tide' ? 2 : 0; // first burn of its turn
  const threat = card.suit === 'ember' ? `burn ${card.value + bonus}`
    : card.suit === 'tide' ? `shield ${card.value}`
    : card.suit === 'grove' ? `mend & burn ${Math.floor(card.value / 2) + bonus}`
    : `burn ${Math.max(0, card.value - 1) + bonus} & draw`;
  return `Intent: ${s.glyph} ${card.name} — ${threat}${bonus ? ' (phase +2)' : ''}`;
}

/** Headless full game: greedy player policy vs the House. For balance checks. */
export function simulateDuel(seed) {
  const state = newDuel(seed);
  let guard = 0;
  while (!state.over && guard++ < 300) {
    if (state.draft) pickRelic(state, state.draft[0]); // greedy: take the first offered
    // Greedy player: highest value affordable, preferring combo partners.
    for (;;) {
      let best = -1, bestScore = -1;
      state.player.hand.forEach((card, i) => {
        if (card.cost > state.player.energy) return;
        const combo = comboFor(state.chain, card);
        // Greedy also values a snuff: removing the House's best card is huge.
        const snuff = counterFor(state, card) ? 6 : 0;
        const score = card.value + combo.burn * 1.5 + combo.heal + combo.draw * 2 + snuff;
        if (score > bestScore) { bestScore = score; best = i; }
      });
      if (best < 0 || !playCard(state, 'player', best)) break;
      if (state.over) break;
    }
    if (state.over) break;
    endTurn(state);
    for (const card of planHouseTurn(state)) {
      const i = state.house.hand.indexOf(card);
      if (i >= 0) playCard(state, 'house', i);
      if (state.over) break;
    }
    if (!state.over) endTurn(state);
  }
  return { winner: state.over, turns: state.turn, playerLife: state.player.life, houseLife: state.house.life, snuffs: state.snuffs };
}
