// duel.js — Lantern Ledger rules: turns, chain combos, and the House's AI.
// Pure logic with no DOM, so a whole duel can be simulated headlessly.
// The House telegraphs its intent: its planned first card is public, so the
// player can shield against a burn or race a heal — readable, counterable.

import { buildDeck, shuffle, seededRng, SUITS } from './cards.js';

export const START_LIFE = 30;
export const HAND_LIMIT = 7;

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
    chain: [], log: [], lastEvents: [],
  };
  drawCards(state, 'player', 5);
  drawCards(state, 'house', 5);
  state.houseIntent = planHouseTurn(state)[0] ?? null;
  logLine(state, 'The House lights thirty lanterns. So do you.');
  return state;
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

/** Play hand[index] for `who`. Returns events for animation, or null if illegal. */
export function playCard(state, who, index) {
  if (state.over || state.active !== who) return null;
  const me = state[who], foeKey = who === 'player' ? 'house' : 'player';
  const card = me.hand[index];
  if (!card || card.cost > me.energy) return null;
  me.hand.splice(index, 1);
  me.energy -= card.cost;
  const events = [{ kind: 'play', who, card }];
  const combo = comboFor(state.chain, card);
  state.chain.push(card);
  const v = card.value;
  if (card.suit === 'ember') dealDamage(state, foeKey, v + combo.burn, events);
  else if (card.suit === 'tide') {
    me.shield += v; events.push({ kind: 'shield', who, amount: v });
    if (combo.burn) dealDamage(state, foeKey, combo.burn, events);
  } else if (card.suit === 'grove') {
    const heal = Math.ceil(v / 2) + combo.heal;
    me.life = Math.min(START_LIFE, me.life + heal);
    events.push({ kind: 'heal', who, amount: heal });
    dealDamage(state, foeKey, Math.floor(v / 2) + combo.burn, events);
  } else { // star
    dealDamage(state, foeKey, Math.max(0, v - 1) + combo.burn, events);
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
  const [card] = me.hand.splice(index, 1);
  me.discard.push(card);
  me.energy += 1;
  me.discardedThisTurn = true;
  logLine(state, `${who === 'player' ? 'You discard' : 'House discards'} ${card.name} for +1 energy`);
  return true;
}

export function endTurn(state) {
  if (state.over) return;
  const next = state.active === 'player' ? 'house' : 'player';
  state.active = next;
  state.chain = [];
  const d = state[next];
  d.shield = Math.floor(d.shield / 2); // shield cools overnight, never vanishes outright
  d.maxEnergy = Math.min(6, 3 + Math.floor(state.turn / 2));
  d.energy = d.maxEnergy;
  d.discardedThisTurn = false;
  drawCards(state, next, 2);
  if (next === 'player') {
    state.turn += 1;
    state.houseIntent = planHouseTurn(state)[0] ?? null;
    logLine(state, `Turn ${state.turn}: your move.`);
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

/** Human-readable telegraph of the House's next move. */
export function intentText(card) {
  if (!card) return 'Intent: the House hesitates…';
  const s = SUITS[card.suit];
  const threat = card.suit === 'ember' ? `burn ${card.value}`
    : card.suit === 'tide' ? `shield ${card.value}`
    : card.suit === 'grove' ? `mend & burn ${Math.floor(card.value / 2)}`
    : `burn ${Math.max(0, card.value - 1)} & draw`;
  return `Intent: ${s.glyph} ${card.name} — ${threat}`;
}

/** Headless full game: greedy player policy vs the House. For balance checks. */
export function simulateDuel(seed) {
  const state = newDuel(seed);
  let guard = 0;
  while (!state.over && guard++ < 300) {
    // Greedy player: highest value affordable, preferring combo partners.
    for (;;) {
      let best = -1, bestScore = -1;
      state.player.hand.forEach((card, i) => {
        if (card.cost > state.player.energy) return;
        const combo = comboFor(state.chain, card);
        const score = card.value + combo.burn * 1.5 + combo.heal + combo.draw * 2;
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
  return { winner: state.over, turns: state.turn, playerLife: state.player.life, houseLife: state.house.life };
}
