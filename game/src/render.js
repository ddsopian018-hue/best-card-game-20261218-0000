// render.js — draws the duel state onto the felt: the open-ledger table
// (both hands face up, the House intent ringed, your counter cards ribboned
// SNUFF), portraits with lantern life bars, chain meter, ledger log,
// floating numbers and the drifting ember backdrop.

import { SUITS, effectText } from './cards.js';
import { comboFor, counterFor, intentText, PHASES } from './duel.js';
import { RELICS } from './relics.js';

const $ = (id) => document.getElementById(id);

export function cardElement(card, { mini = false, keyHint = null } = {}) {
  const el = document.createElement('div');
  el.className = `card suit-${card.suit}${mini ? ' mini' : ''}`;
  el.innerHTML =
    `<div class="cost" title="Energy cost">${card.cost}</div>` +
    `<div class="value">${card.value}</div>` +
    `<div class="glyph">${SUITS[card.suit].glyph}</div>` +
    `<div class="name">${card.name}</div>` +
    `<div class="effect">${effectText(card)}</div>` +
    (keyHint ? `<div class="key-hint">${keyHint}</div>` : '');
  return el;
}

/** A House card, face up in the open ledger; the intent card is ringed. */
function houseCardElement(state, card) {
  const el = cardElement(card, { mini: true });
  el.classList.add('house-card');
  if (card === state.houseIntent && !state.over) {
    el.classList.add('intent-card');
    const tag = document.createElement('div');
    tag.className = 'intent-tag';
    tag.textContent = '⚠ INTENT';
    el.appendChild(tag);
  }
  return el;
}

/** Lantern life bar under a portrait: thirty lanterns, draining to dark. */
function renderLifeBar(who, life) {
  const bar = $(`${who}-life-bar`);
  if (!bar) return;
  bar.firstElementChild.style.width = `${Math.max(0, Math.min(100, (life / 30) * 100))}%`;
  bar.classList.toggle('low', life <= 10);
}

/** Full repaint from state. `ui` carries selection + input lock. */
export function render(state, ui) {
  $('house-life').textContent = state.house.life;
  $('player-life').textContent = state.player.life;
  renderLifeBar('house', state.house.life);
  renderLifeBar('player', state.player.life);
  $('house-shield').textContent = `🛡 ${state.house.shield} shield`;
  $('player-shield').textContent = `🛡 ${state.player.shield} shield`;
  $('house-deck').textContent = state.house.deck.length;
  $('player-deck').textContent = state.player.deck.length;
  $('house-intent').textContent = intentText(state.houseIntent, state.phase);
  const phase = PHASES[state.phase - 1];
  const pips = '●'.repeat(state.phase) + '○'.repeat(3 - state.phase);
  $('house-phase').textContent =
    `${pips} PHASE ${['I', 'II', 'III'][state.phase - 1]} · ${phase.name}` +
    (state.phase > 1 ? ` — ${phase.rule}` : ' · raises at 20, collects at 10');
  $('house-phase').className = `phase-line phase-${state.phase}`;
  renderRelics(state);
  renderComboMeter(state);
  renderDraft(state, ui);
  $('energy-line').textContent =
    'Energy ' + '◆'.repeat(state.player.energy) + '◇'.repeat(Math.max(0, state.player.maxEnergy - state.player.energy));
  $('turn-banner').textContent = state.over
    ? (state.over === 'player' ? '🏆 The House goes dark' : '🌑 Your lanterns are out')
    : state.active === 'player' ? `Turn ${state.turn} — your move` : `Turn ${state.turn} — the House plays…`;
  $('end-turn').disabled = state.active !== 'player' || !!state.over || ui.locked;

  // The open ledger: the House hand is face up, its intent ringed in red.
  const houseHand = $('house-hand');
  houseHand.replaceChildren(...state.house.hand.map((card) => houseCardElement(state, card)));

  const playerHand = $('player-hand');
  playerHand.replaceChildren(...state.player.hand.map((card, i) => {
    const el = cardElement(card, { keyHint: i + 1 });
    const affordable = card.cost <= state.player.energy && state.active === 'player' && !state.over && !ui.locked;
    el.classList.toggle('playable', affordable);
    el.classList.toggle('unaffordable', card.cost > state.player.energy);
    el.classList.toggle('selected', ui.selected === i);
    // Counterplay, made visible: a card matching the intent wears a ribbon.
    if (state.active === 'player' && counterFor(state, card)) {
      el.classList.add('counter-ready');
      const ribbon = document.createElement('div');
      ribbon.className = 'snuff-ribbon';
      ribbon.textContent = '✂ SNUFFS INTENT';
      el.appendChild(ribbon);
    }
    el.addEventListener('click', () => ui.onCardClick(i));
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); ui.onCardDiscard(i); });
    return el;
  }));

  const played = $('played-cards');
  if (state.chain.length === 0) {
    played.innerHTML = '<div class="empty-note">— the felt is empty; chain cards for Kindle, Stair and Twin bonuses —</div>';
  } else {
    played.replaceChildren(...state.chain.map((card) => cardElement(card, { mini: true })));
  }
  $('combo-readout').textContent = comboHint(state, ui);
  $('log').replaceChildren(...state.log.map((line) => {
    const li = document.createElement('li'); li.textContent = line; return li;
  }));
  for (const who of ['player', 'house']) {
    const lantern = $(`${who}-lantern`);
    const glow = 0.35 + (state[who].life / 30) * 0.65;
    lantern.style.opacity = glow.toFixed(2);
    lantern.style.filter = `saturate(${(0.4 + glow * 0.6).toFixed(2)})`;
  }
}

/** Owned relics as labeled chips; the next draft turn is spelled out. */
function renderRelics(state) {
  const chips = $('relic-chips');
  if (state.relics.length === 0) {
    chips.innerHTML = '<span class="relic-empty">none yet — your first draft awaits</span>';
  } else {
    chips.replaceChildren(...state.relics.map((id) => {
      const r = RELICS[id];
      const el = document.createElement('span');
      el.className = 'relic-chip';
      el.style.borderColor = r.hue;
      el.innerHTML = `<b style="color:${r.hue}">${r.glyph} ${r.name}</b> ${r.text}`;
      return el;
    }));
  }
  const nextDraft = state.turn + ((1 - state.turn) % 3 + 3) % 3 || state.turn + 3;
  $('relic-next').textContent = state.draft
    ? 'draft open now — choose 1 of 3'
    : `next draft: turn ${state.turn % 3 === 1 && state.turn > 1 ? state.turn + 3 : nextDraft}`;
}

/** The chain meter: how deep this turn's chain runs and what it has banked. */
function renderComboMeter(state) {
  const n = state.chain.length;
  const b = state.chainBonus;
  $('combo-label').textContent = n > 0 ? `🔥 CHAIN ×${n}` : 'CHAIN ×0';
  $('combo-fill').style.width = `${Math.min(100, n * 20)}%`;
  $('combo-fill').className = n >= 3 ? 'hot' : '';
  $('combo-pips').innerHTML = Array.from({ length: 5 },
    (_, i) => `<i class="${i < n ? 'lit' : ''}"></i>`).join('');
  const banked = [
    b.burn ? `+${b.burn} burn` : null,
    b.heal ? `heal ${b.heal}` : null,
    b.draw ? `draw ${b.draw}` : null,
  ].filter(Boolean).join(' · ');
  $('combo-banked').textContent = banked
    ? `banked this turn: ${banked}`
    : 'next: Kindle +2 · Stair +3 & draw · Twin heal 3';
}

/** The 1-of-3 relic draft overlay, shown whenever state.draft is pending. */
function renderDraft(state, ui) {
  const draft = $('draft');
  if (!state.draft || state.over || !ui.started) { draft.classList.remove('show'); return; }
  draft.classList.add('show');
  $('draft-choices').replaceChildren(...state.draft.map((id, i) => {
    const r = RELICS[id];
    const el = document.createElement('button');
    el.className = 'draft-relic';
    el.style.borderColor = r.hue;
    el.innerHTML =
      `<div class="draft-glyph" style="color:${r.hue}">${r.glyph}</div>` +
      `<div class="draft-name">${r.name}</div>` +
      `<div class="draft-text">${r.text}</div>` +
      `<div class="draft-key">press ${i + 1}</div>`;
    el.addEventListener('click', () => ui.onRelicPick(id));
    return el;
  }));
}

/** What the selected (or best) card would combo into — the decision, spelled out. */
function comboHint(state, ui) {
  if (state.over) return state.over === 'player' ? 'Every House lantern is snuffed. The ledger balances.' : 'The House collects. Relight and try again.';
  if (state.active !== 'player') return 'Watch the chain — the House chains too.';
  const card = state.player.hand[ui.selected] ?? state.player.hand.find((c) => c.cost <= state.player.energy);
  if (!card) return 'Nothing affordable — discard (D) for energy, or end the turn.';
  const combo = comboFor(state.chain, card);
  const base = `${SUITS[card.suit].glyph}${card.value} ${card.name}: ${effectText(card).toLowerCase()}`;
  const snuffed = counterFor(state, card);
  const snuffText = snuffed
    ? ` — and ✂ SNUFFS the House intent ${SUITS[snuffed.suit].glyph}${snuffed.value} ${snuffed.name} unplayed!`
    : '';
  if (combo.labels.length || snuffText) return `${base}${combo.labels.length ? ' + ' + combo.labels.join(' + ') : ''}${snuffText}`;
  return `${base}. Chain a matching suit, a stair, or a twin — or match the intent's suit/value with an equal-or-stronger card to snuff it.`;
}

/** Floating combat numbers over a portrait. */
export function floatText(who, text, color) {
  const host = $('floaters');
  const portrait = $(`${who}-portrait`).getBoundingClientRect();
  const table = $('table').getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'floater';
  el.textContent = text;
  el.style.color = color;
  el.style.left = `${portrait.left - table.left + portrait.width / 2 - 30 + Math.random() * 36}px`;
  el.style.top = `${portrait.top - table.top + 26}px`;
  host.appendChild(el);
  setTimeout(() => el.remove(), 1300);
  if (text.startsWith('−')) {
    const p = $(`${who}-portrait`);
    p.classList.remove('shake'); void p.offsetWidth; p.classList.add('shake');
  }
}

/** Drifting embers behind the table, brighter when someone is winning. */
export function startEmbers(getHeat) {
  const canvas = $('embers'), ctx = canvas.getContext('2d');
  const resize = () => { canvas.width = innerWidth; canvas.height = innerHeight; };
  resize(); addEventListener('resize', resize);
  const motes = Array.from({ length: 70 }, () => ({
    x: Math.random(), y: Math.random(), r: 0.8 + Math.random() * 2.2,
    drift: 0.00012 + Math.random() * 0.0004, sway: Math.random() * 6.28,
  }));
  (function frame(t) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const heat = getHeat();
    for (const m of motes) {
      m.y -= m.drift * (0.6 + heat); if (m.y < -0.02) { m.y = 1.02; m.x = Math.random(); }
      const x = (m.x + Math.sin(t / 1600 + m.sway) * 0.008) * canvas.width;
      ctx.beginPath();
      ctx.arc(x, m.y * canvas.height, m.r, 0, 6.29);
      ctx.fillStyle = `rgba(255,${150 + Math.floor(heat * 60)},60,${0.25 + heat * 0.4})`;
      ctx.fill();
    }
    requestAnimationFrame(frame);
  })(0);
}
