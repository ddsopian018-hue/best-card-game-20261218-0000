// main.js — input, turn flow and screenshot staging for Lantern Ledger.
// ?seed=N replays a duel; ?shot=title|play|win|lose stages a real state
// (through the same rules functions) for the entry screenshots: title fan,
// open-ledger mid-duel with a live snuff, and the win / loss verdicts.

import { makeCard } from './cards.js';
import { newDuel, playCard, discardForEnergy, endTurn, planHouseTurn, logLine, pickRelic, phaseForLife } from './duel.js';
import { render, floatText, startEmbers } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? Math.floor(Math.random() * 1e9));
let state = newDuel(seed);
const ui = { selected: null, locked: false, started: false, onCardClick, onCardDiscard, onRelicPick };

function onRelicPick(id) {
  if (pickRelic(state, id)) { sfx.combo(); paint(); }
}
const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function paint() { render(state, ui); }

function announce(events) {
  for (const e of events ?? []) {
    if (e.kind === 'damage' && e.amount > 0) { floatText(e.who, `−${e.amount}`, '#ff7a5c'); sfx.burn(); }
    else if (e.kind === 'damage' && e.blocked > 0) floatText(e.who, `🛡 −${e.blocked}`, '#a5d8ff');
    else if (e.kind === 'heal') { floatText(e.who, `+${e.amount} ♥`, '#4ade80'); sfx.heal(); }
    else if (e.kind === 'shield') { floatText(e.who, `+${e.amount} 🛡`, '#a5d8ff'); sfx.shield(); }
    else if (e.kind === 'draw') sfx.draw();
    else if (e.kind === 'phase') { floatText('house', `PHASE ${['I', 'II', 'III'][e.phase - 1]}!`, '#ffd23c'); sfx.combo(); }
    else if (e.kind === 'counter') { floatText('house', '✂ SNUFFED!', '#ffd23c'); sfx.combo(); }
  }
}

function checkOver() {
  if (!state.over) return false;
  const won = state.over === 'player';
  $('overlay-title').innerHTML = won ? '🏆 LANTERNS<br>KEPT' : '🌑 LANTERNS<br>LOST';
  $('overlay-sub').textContent = won
    ? `You put out the House in ${state.turn} turns with ${state.player.life} lanterns still burning${state.snuffs ? `, snuffing its intent ${state.snuffs} time${state.snuffs > 1 ? 's' : ''}` : ''}. The ledger balances in your favour.`
    : `The House collects on turn ${state.turn}. Your last lantern gutters out — relight, read its open hand, and snuff its intent.`;
  $('start-btn').innerHTML = '↻ &nbsp;Play again';
  $('howto').style.display = 'none'; // end screens stay a verdict, not a manual
  $('title-fan').style.display = 'none';
  $('overlay').classList.add('show');
  (won ? sfx.win : sfx.lose)();
  return true;
}

function tryPlay(index) {
  if (ui.locked || state.active !== 'player' || state.over) return;
  const events = playCard(state, 'player', index);
  if (!events) return;
  ui.selected = null;
  sfx.playCard();
  if (state.chain.length > 1) sfx.combo();
  announce(events);
  paint();
  checkOver();
}

function onCardClick(index) {
  if (ui.selected === index) tryPlay(index);
  else { ui.selected = index; paint(); }
}
function onCardDiscard(index) {
  if (ui.locked || state.active !== 'player') return;
  if (discardForEnergy(state, 'player', index)) { ui.selected = null; sfx.draw(); paint(); }
}

async function houseTurn() {
  ui.locked = true; paint();
  await sleep(650);
  for (const card of planHouseTurn(state)) {
    const i = state.house.hand.indexOf(card);
    if (i < 0 || state.over) break;
    const events = playCard(state, 'house', i);
    sfx.playCard();
    announce(events);
    paint();
    await sleep(720);
  }
  if (!checkOver()) {
    endTurn(state);
    logLine(state, 'The House dims its lanterns. Your move.');
  }
  ui.locked = false;
  // Pre-select the strongest affordable card so Enter is always a live option
  // and the combo readout names a real decision at the start of the turn.
  let best = null, bestValue = -1;
  state.player.hand.forEach((card, i) => {
    if (card.cost <= state.player.energy && card.value > bestValue) { best = i; bestValue = card.value; }
  });
  ui.selected = best;
  paint();
}

async function endPlayerTurn() {
  if (ui.locked || state.active !== 'player' || state.over) return;
  sfx.endTurn();
  endTurn(state);
  ui.selected = null;
  paint();
  await houseTurn();
}

function restart(newSeed = Math.floor(Math.random() * 1e9)) {
  state = newDuel(newSeed);
  ui.selected = null; ui.locked = false; ui.started = true;
  $('overlay').classList.remove('show');
  paint(); // opening relic draft appears over the fresh table
}

$('start-btn').addEventListener('click', () => { sfx.combo(); restart(state.over ? undefined : seed); });
$('restart-btn').addEventListener('click', () => restart());
$('end-turn').addEventListener('click', endPlayerTurn);
$('sound-btn').addEventListener('click', toggleSound);
function toggleSound() {
  setMuted(!isMuted());
  $('sound-btn').textContent = isMuted() ? '♪ Sound off' : '♪ Sound on';
}

addEventListener('keydown', (e) => {
  if (state.draft && ui.started && !state.over) {
    const i = Number(e.key) - 1;
    if (state.draft[i]) onRelicPick(state.draft[i]);
    return;
  }
  if ($('overlay').classList.contains('show')) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('start-btn').click(); }
    return;
  }
  if (e.key >= '1' && e.key <= '7') { const i = Number(e.key) - 1; if (state.player.hand[i]) { ui.selected = i; paint(); } }
  else if (e.key === 'Enter' && ui.selected !== null) tryPlay(ui.selected);
  else if (e.key === ' ') { e.preventDefault(); endPlayerTurn(); }
  else if ((e.key === 'd' || e.key === 'D') && ui.selected !== null) onCardDiscard(ui.selected);
  else if (e.key === 'm' || e.key === 'M') toggleSound();
  else if (e.key === 'r' || e.key === 'R') restart();
});

/** Stage a legible mid-duel: open ledger, relics owned, House in phase II,
 *  chain mid-flight, and the selected ◆8 ready to snuff the ◆6 intent. */
function stagePlay() {
  ui.started = true;
  state.draft = null;
  state.turn = 5;
  state.snuffs = 2; state.snuffedThisTurn = false;
  state.player.life = 24; state.house.life = 19;
  state.phase = phaseForLife(state.house.life); // 19 lanterns → Phase II, The House Raises
  state.relics = ['ember-heart', 'tide-ward'];
  state.player.shield = 4; state.house.shield = 2;
  state.player.energy = 3; state.player.maxEnergy = 4;
  state.player.hand = [makeCard('ember', 8), makeCard('tide', 6), makeCard('grove', 5), makeCard('star', 4), makeCard('ember', 3)];
  state.house.hand = [makeCard('tide', 3), makeCard('ember', 6), makeCard('grove', 7), makeCard('star', 8), makeCard('ember', 2)];
  // Two Ember already chained this turn: ◆6 → ◆7 banked Kindle +2, Stair +3, draw 1.
  state.chain = [makeCard('ember', 6), makeCard('ember', 7)];
  state.chainBonus = { burn: 5, heal: 0, draw: 1 };
  state.houseIntent = state.house.hand[1];
  state.log = [
    'You play ◆7 Furnace — Stair +3, Kindled +2',
    '✂ SNUFFED — House intent ★8 discarded!',
    '⚠ PHASE II — The House Raises!',
    'Turn 5: ◆8 chains AND snuffs ◆6!',
  ];
  ui.selected = 0; // ◆8: Stair + Kindle off ◆7, and ember matches the ◆6 intent
  $('overlay').classList.remove('show');
}

function stageEnd(won) {
  stagePlay();
  state.house.life = won ? 0 : 14;
  state.player.life = won ? 17 : 0;
  state.phase = phaseForLife(state.house.life);
  state.over = won ? 'player' : 'house';
  state.log = [won ? 'You play ◆8 Wildfire — Stair +3, Kindled +2' : 'House plays ◆9 Sunfall — lethal burn',
    won ? 'The House goes dark.' : 'Your last lantern gutters out.'];
  checkOver();
}

/** Draft shot staging (kept for play-testing): the opening 1-of-3 draft. */
function stageStart() {
  ui.started = true;
  $('overlay').classList.remove('show');
  $('draft-title').textContent = 'LANTERN LEDGER — choose your first relic';
  $('draft-sub').textContent =
    'The House plays face up. Draft 1 of 3 rule-bending relics now, again every 3rd turn — then chain Kindle, Stair and Twin combos and snuff its ringed intent.';
}

const shot = params.get('shot');
if (shot === 'play') stagePlay();
else if (shot === 'win') stageEnd(true);
else if (shot === 'lose') stageEnd(false);
else if (shot === 'start') stageStart();
// shot=title needs no staging: the title overlay with its card fan is the
// game's real first screen, over the fresh open-ledger table.

startEmbers(() => Math.max(0, (state.player.life - state.house.life) / 30 + 0.35));
paint();
