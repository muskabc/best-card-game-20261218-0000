// Seasonfall Court — everything the eye sees. The renderer is a pure function of
// match state plus a small view object (message, focus, which cards glow); main.js
// owns timers and input, game.js owns the rules.

import {
  RANK_LABEL, SEASONS, SUITS, SUIT_ORDER,
  cardFlavour, cardName, courtSeal, portrait, suitEmblem,
} from './cards.js';
import { BLOOM_CAP, oppHandRevealed, seasonOf, strengthOf, trumpOf } from './game.js';

const $ = (id) => document.getElementById(id);

export const els = {};

export function grabElements() {
  for (const id of [
    'stage', 'season-banner', 'opp-hand', 'you-hand', 'opp-hand-label', 'you-hand-label',
    'message', 'log', 'season-wheel', 'trump-line', 'cycle-line', 'powers-list',
    'blessing-line', 'match-line', 'trick-pot', 'floaters', 'petals',
    'opp-bloom-fill', 'you-bloom-fill', 'opp-bloom-num', 'you-bloom-num',
    'opp-points', 'you-points', 'opp-tricks', 'you-tricks', 'opp-title',
    'opp-glow', 'you-glow', 'title-screen', 'blessing-screen', 'season-end-screen',
    'end-screen', 'help-screen', 'pause-screen', 'sr-status',
  ]) {
    els[id] = $(id);
  }
  els.slotOpp = document.querySelector('#slot-opp .slot-card');
  els.slotYou = document.querySelector('#slot-you .slot-card');
  els.strengthOpp = document.querySelector('#slot-opp .slot-strength');
  els.strengthYou = document.querySelector('#slot-you .slot-strength');
  return els;
}

/** One card face (or back) as DOM. Sizes: big (trick), med (your hand), small (rival). */
export function cardElement(card, { size = 'med', faceDown = false, trump = null, glow = false } = {}) {
  const el = document.createElement('div');
  if (faceDown || !card) {
    el.className = `card back ${size}`;
    el.innerHTML = `<div class="frame"></div>
      <div class="back-emblem">${courtSeal()}</div>
      <div class="back-word">SEASONFALL</div>`;
    el.setAttribute('aria-label', 'Face-down card');
    return el;
  }
  const suit = SUITS[card.suit];
  el.className = `card ${size} suit-${card.suit}${card.rank >= 10 ? ' court' : ''}${glow ? ' glow' : ''}`;
  el.dataset.cardId = card.id;
  const corner = `<span class="rank">${RANK_LABEL[card.rank]}</span>${suitEmblem(card.suit)}`;
  el.innerHTML = `
    <div class="frame"></div>
    ${card.suit === trump ? '<div class="trump-tag">TRUMP</div>' : ''}
    <div class="corner tl">${corner}</div>
    <div class="corner br">${corner}</div>
    <div class="art">${suitEmblem(card.suit)}</div>
    <div class="card-name">${cardName(card)}</div>
    <div class="card-power">${cardFlavour(card)}</div>`;
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', `${cardName(card)}, rank ${card.rank} of ${suit.plural}`);
  el.title = `${cardName(card)} — rank ${card.rank}. Winning a trick with ${suit.plural}: ${suit.powerText}.`;
  return el;
}

function fanTransform(index, count, spread, lift) {
  const mid = (count - 1) / 2;
  const offset = index - mid;
  return `rotate(${(offset * spread).toFixed(2)}deg) translateY(${(Math.abs(offset) * lift).toFixed(1)}px)`;
}

function renderHand(container, hand, { size, faceDown, trump, playable, focusedId, keyHints }) {
  container.innerHTML = '';
  hand.forEach((card, index) => {
    const wrap = document.createElement('div');
    wrap.className = 'card-wrap';
    wrap.style.transform = fanTransform(index, hand.length, size === 'small' ? 2.6 : 3.1, size === 'small' ? 2.2 : 3.4);
    wrap.style.zIndex = String(index + 1);
    const isPlayable = playable ? playable.has(card.id) : false;
    if (playable) wrap.classList.add(isPlayable ? 'playable' : 'illegal');
    if (focusedId === card.id) wrap.classList.add('focused');
    wrap.dataset.cardId = card.id;
    wrap.appendChild(cardElement(card, { size, faceDown, trump, glow: isPlayable }));
    if (keyHints) {
      const hint = document.createElement('div');
      hint.className = 'key-hint';
      hint.textContent = String(index + 1);
      wrap.appendChild(hint);
    }
    container.appendChild(wrap);
  });
}

function strengthBreakdown(state, card, ledCard) {
  const total = strengthOf(state, card, ledCard);
  const trump = trumpOf(state);
  if (card.suit === trump) return `<strong>${total}</strong> &nbsp;(${card.rank} + 7 trump)`;
  if (ledCard && SUITS[card.suit].beats === ledCard.suit) {
    return `<strong>${total}</strong> &nbsp;(${card.rank} + 4 ${SUITS[card.suit].name} overcomes ${SUITS[ledCard.suit].name})`;
  }
  return `<strong>${total}</strong> &nbsp;(rank ${card.rank})`;
}

function renderTrick(state) {
  const trump = trumpOf(state);
  const last = state.lastTrick;
  const led = state.led || (last && last.led);
  const followed = state.followed || (last && last.followed);
  const slots = {
    opp: { card: els.slotOpp, strength: els.strengthOpp },
    you: { card: els.slotYou, strength: els.strengthYou },
  };
  for (const who of ['opp', 'you']) {
    slots[who].card.innerHTML = '';
    slots[who].strength.innerHTML = '';
  }
  const place = (play, isWinner, isLoser) => {
    const card = cardElement(play.card, { size: 'big', trump });
    if (isWinner) card.classList.add('winner');
    if (isLoser) card.classList.add('loser');
    slots[play.who].card.appendChild(card);
    slots[play.who].strength.innerHTML = strengthBreakdown(state, play.card, led.card);
  };
  if (led && followed) {
    place(led, last && last.winner === led.who, last && last.winner !== led.who);
    place(followed, last && last.winner === followed.who, last && last.winner !== followed.who);
    const pot = led.card.rank + followed.card.rank;
    els['trick-pot'].innerHTML = last
      ? `Trick worth <strong>${pot} points</strong> — ${last.winner === 'you' ? 'yours' : 'the Gardener\'s'}`
      : `Trick worth <strong>${pot} points</strong>`;
    els['trick-pot'].classList.add('show');
  } else if (led) {
    place(led, false, false);
    const other = led.who === 'you' ? 'opp' : 'you';
    slots[other].card.innerHTML = `<div class="empty-slot">${other === 'you' ? 'Your answer…' : 'The Gardener considers…'}</div>`;
    els['trick-pot'].innerHTML = `Follow ${SUITS[led.card.suit].plural} if you can — <strong>${led.card.rank} points</strong> on the table`;
    els['trick-pot'].classList.add('show');
  } else {
    slots.opp.card.innerHTML = '<div class="empty-slot">The Gardener will play here</div>';
    slots.you.card.innerHTML = '<div class="empty-slot">You will play here</div>';
    els['trick-pot'].classList.remove('show');
  }
}

function renderPanels(state) {
  const season = seasonOf(state);
  const trump = SUITS[season.trump];
  els['season-banner'].innerHTML =
    `${season.name} · Trick ${Math.min(state.trickIndex + 1, 7)} of 7 · <strong>${trump.plural} trump</strong>`;
  els['opp-title'].textContent = season.gardenerTitle;

  for (const who of ['you', 'opp']) {
    const duelist = state[who];
    const fill = els[`${who}-bloom-fill`];
    fill.style.width = `${Math.max(0, Math.min(100, (duelist.bloom / BLOOM_CAP) * 100))}%`;
    fill.classList.toggle('low', duelist.bloom <= 7);
    els[`${who}-bloom-num`].textContent = String(duelist.bloom);
    els[`${who}-points`].textContent = String(duelist.points);
    els[`${who}-tricks`].textContent = String(duelist.tricks);
    els[`${who}-glow`].classList.toggle('active',
      state.phase === 'playing' && state.turn === who);
  }

  els['season-wheel'].innerHTML = SEASONS.map((s, i) => `
    <div class="season-pip${i === state.seasonIndex ? ' now' : ''}${i < state.seasonIndex ? ' done' : ''}">
      ${suitEmblem(s.trump)}${s.name}
    </div>`).join('');
  els['trump-line'].innerHTML =
    `<strong style="color:${trump.soft}">${trump.plural}</strong> are trump (+7)`;
  els['cycle-line'].innerHTML = SUIT_ORDER
    .map((id) => `<span class="cyc" style="color:${SUITS[id].soft}">${SUITS[id].name}</span>`)
    .join(' › ') + ' › Ember &nbsp;(+4)';

  els['powers-list'].innerHTML = SUIT_ORDER.map((id) => {
    const suit = SUITS[id];
    return `<li class="${id === season.trump ? 'trump-power' : ''}">${suitEmblem(id)}
      <span><b style="color:${suit.soft}">${suit.name} — ${suit.powerName}:</b> ${suit.powerText}</span></li>`;
  }).join('');

  els['blessing-line'].textContent = state.blessing
    ? `✦ Blessing: ${state.blessing.name}` : '';
  els['match-line'].innerHTML =
    `Season ${state.seasonIndex + 1} of 4 · Total pts <strong>${state.you.totalPoints}</strong> – ${state.opp.totalPoints}`;

  els.log.innerHTML = state.log.map((line) => `<li>${line}</li>`).join('');
}

/** Full table render. view: { message, playable:Set|null, focusedId } */
export function renderTable(state, view = {}) {
  renderPanels(state);
  const trump = trumpOf(state);
  const revealed = oppHandRevealed(state);
  renderHand(els['opp-hand'], state.opp.hand, {
    size: 'small', faceDown: !revealed, trump, playable: null, keyHints: false,
  });
  els['opp-hand-label'].textContent = revealed
    ? "Gardener's hand — revealed by Second Sight"
    : `Gardener's hand · ${state.opp.hand.length} cards`;
  renderHand(els['you-hand'], state.you.hand, {
    size: 'med', faceDown: false, trump,
    playable: view.playable || null, focusedId: view.focusedId || null, keyHints: true,
  });
  els['you-hand-label'].textContent = view.playable
    ? 'Your hand — click a glowing card (or press its number)'
    : 'Your hand';
  renderTrick(state);
  if (view.message !== undefined) {
    els.message.innerHTML = view.message;
    els.message.style.visibility = view.message.trim() ? 'visible' : 'hidden';
    els['sr-status'].textContent = els.message.textContent;
  }
}

/* ---------------- overlays ---------------- */

export function showOverlay(id) {
  for (const overlay of ['title-screen', 'blessing-screen', 'season-end-screen', 'end-screen', 'help-screen', 'pause-screen']) {
    els[overlay].classList.toggle('hidden', overlay !== id);
  }
}

export function hideOverlays() {
  showOverlay(null);
}

export function renderBlessings(state, blessings, onPick) {
  const season = seasonOf(state);
  $('blessing-kicker').textContent =
    `${season.name} dawns · ${SUITS[season.trump].plural} are trump`;
  $('blessing-blurb').innerHTML =
    `${season.greeting}<br>The Court offers one blessing for the season. Choose wisely — the Gardener gets none, but he grows sharper every season.`;
  const holder = $('blessing-cards');
  holder.innerHTML = '';
  blessings.forEach((blessing, index) => {
    const button = document.createElement('button');
    button.className = 'blessing';
    button.innerHTML = `
      <div class="b-icon">${suitEmblem(blessing.suit)}</div>
      <div class="b-name">${blessing.name}</div>
      <div class="b-text">${blessing.text}</div>
      <div class="b-key">Press ${index + 1} or click</div>`;
    button.addEventListener('click', () => onPick(blessing));
    holder.appendChild(button);
  });
}

export function renderSeasonEnd(state) {
  const s = state.seasonSummary;
  const season = s.season;
  $('season-end-kicker').textContent = `${season.name} ends`;
  $('season-end-title').textContent =
    s.winner === 'you' ? `${season.name} Is Yours` :
    s.winner === 'opp' ? `${season.name} Belongs to the Gardener` :
    `${season.name} Ends Even`;
  const verdict = s.winner === 'you'
    ? `The Gardener <span class="wither">withers ${s.wither} Bloom</span> for the ${s.gap}-point gap.`
    : s.winner === 'opp'
      ? `You <span class="wither">wither ${s.wither} Bloom</span> for the ${s.gap}-point gap${s.shielded ? ` (Iron Bark spared you ${s.shielded})` : ''}.`
      : 'Dead even on points — neither duelist withers.';
  const next = SEASONS[state.seasonIndex + 1];
  $('season-end-body').innerHTML = `
    <div class="tally">
      <div>Your points<strong>${s.youPoints}</strong></div>
      <div>Gardener's points<strong>${s.oppPoints}</strong></div>
      <div>Your Bloom<strong>${s.youBloom}</strong></div>
      <div>Gardener's Bloom<strong>${s.oppBloom}</strong></div>
    </div>
    <p>${verdict}</p>
    <p>Next, <b>${next.name}</b> crowns <b style="color:${SUITS[next.trump].soft}">${SUITS[next.trump].plural}</b> as trump — and the Gardener plays sharper still.</p>`;
}

export function renderEnd(state) {
  const won = state.winner === 'you';
  const screen = els['end-screen'];
  screen.classList.toggle('win', won);
  screen.classList.toggle('loss', !won);
  $('end-emblem').innerHTML = won ? courtSeal() : suitEmblem('thorn');
  $('end-kicker').textContent = won ? 'The year turns in your favour' : 'The Court sleeps another year';
  $('end-title').textContent = won ? '✦ VICTORY ✦' : 'The Garden Withers';
  $('end-blurb').innerHTML = `<strong>${state.endReason}</strong>`;
  const stats = [
    [state.stats.tricksWon, 'Tricks won'],
    [state.stats.pointsBanked, 'Points banked'],
    [state.stats.seasonsWon, 'Seasons won'],
    [state.stats.bestTrick, 'Best trick'],
    [`${state.you.bloom} – ${state.opp.bloom}`, 'Final Bloom'],
  ];
  $('end-stats').innerHTML = stats.map(([num, label]) => `
    <div class="stat"><div class="stat-num">${num}</div><div class="stat-label">${label}</div></div>`).join('');
}

/* ---------------- floaters & petals ---------------- */

export function floater(text, x, y, colour = '#f2d98c') {
  const el = document.createElement('div');
  el.className = 'floater';
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.style.color = colour;
  els.floaters.appendChild(el);
  setTimeout(() => el.remove(), 1650);
}

let petalRun = 0;
export function petalShower({ joyful = true, count = 130 } = {}) {
  const canvas = els.petals;
  const ctx = canvas.getContext('2d');
  const run = ++petalRun;
  const colours = joyful
    ? ['#f2d98c', '#ff8a5c', '#9ed69a', '#6fc3df', '#c9b3f5', '#fff3d6']
    : ['#5da85f', '#3c5a44', '#8a7648', '#6b5a3e'];
  const petals = Array.from({ length: count }, () => ({
    x: Math.random() * 1280,
    y: -30 - Math.random() * 320,
    size: 5 + Math.random() * 9,
    vy: 55 + Math.random() * 95,
    sway: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 3.2,
    angle: Math.random() * Math.PI,
    colour: colours[Math.floor(Math.random() * colours.length)],
  }));
  let last = performance.now();
  const started = last;
  function frame(now) {
    if (run !== petalRun) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, 1280, 800);
    for (const p of petals) {
      p.y += p.vy * dt;
      p.sway += dt * 2.1;
      p.x += Math.sin(p.sway) * 42 * dt;
      p.angle += p.spin * dt;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.colour;
      ctx.globalAlpha = Math.max(0, Math.min(0.92, (now - started) / 500));
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (now - started < 5200) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, 1280, 800);
  }
  requestAnimationFrame(frame);
}

/** One settled frame of the petal shower, for screenshot scenes. */
export function staticPetals({ joyful = true, count = 110 } = {}) {
  const ctx = els.petals.getContext('2d');
  const colours = joyful
    ? ['#f2d98c', '#ff8a5c', '#9ed69a', '#6fc3df', '#c9b3f5', '#fff3d6']
    : ['#5da85f', '#3c5a44', '#8a7648', '#6b5a3e'];
  ctx.clearRect(0, 0, 1280, 800);
  for (let i = 0; i < count; i += 1) {
    const x = Math.random() * 1280;
    const y = Math.random() * 800;
    const size = 3.5 + Math.random() * 5.5;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.random() * Math.PI);
    ctx.fillStyle = colours[Math.floor(Math.random() * colours.length)];
    ctx.globalAlpha = 0.5 + Math.random() * 0.38;
    ctx.beginPath();
    ctx.ellipse(0, 0, size, size * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/* ---------------- static dressing ---------------- */

export function initDressing() {
  $('brand-mark').innerHTML = courtSeal();
  $('table-emblem').innerHTML = courtSeal();
  $('opp-portrait').innerHTML = portrait('gardener');
  $('you-portrait').innerHTML = portrait('sovereign');

  $('title-suits').innerHTML = SUIT_ORDER.map((id) => `
    <div class="title-suit" style="color:${SUITS[id].soft}">
      ${suitEmblem(id)}${SUITS[id].name}
    </div>`).join('');

  const fanCards = [
    { suit: 'thorn', rank: 12 }, { suit: 'ember', rank: 12 },
    { suit: 'gale', rank: 12 }, { suit: 'tide', rank: 12 },
    { suit: 'ember', rank: 9 },
  ];
  const fan = $('title-fan');
  fan.innerHTML = '';
  fanCards.forEach((card, i) => {
    const wrap = document.createElement('div');
    wrap.className = 'card-wrap';
    wrap.style.transform = `rotate(${(i - 2) * 9}deg) translateY(${Math.abs(i - 2) * 16}px)`;
    wrap.appendChild(cardElement(card, { size: 'big' }));
    fan.appendChild(wrap);
  });

  const spores = $('spores');
  for (let i = 0; i < 42; i += 1) {
    const spore = document.createElement('div');
    spore.className = 'spore';
    const size = 3 + Math.random() * 7;
    spore.style.width = `${size}px`;
    spore.style.height = `${size}px`;
    spore.style.left = `${Math.random() * 1280}px`;
    spore.style.top = `${760 + Math.random() * 60}px`;
    spore.style.animationDuration = `${11 + Math.random() * 16}s`;
    spore.style.animationDelay = `${-Math.random() * 20}s`;
    spores.appendChild(spore);
  }

  $('help-body').innerHTML = `
    <div>
      <h3>The Duel</h3>
      <p>Four seasons, seven tricks each. You and the Hollow Gardener each hold
      <b>7 cards</b> from a 48-card court deck: four suits, ranks <b>1 (Seed)</b> to
      <b>12 (Sovereign)</b>. Reduce his <b>Bloom</b> (life) from 24 to 0 — or hold more
      Bloom than him when Winter ends.</p>
      <h3>Playing a Trick</h3>
      <p>The leader plays any card. The follower <b>must follow suit</b> if they can;
      glowing cards are legal. Strength is the card's rank, <b>+7 for trump</b> (the
      season's suit), and <b>+4</b> if your suit overcomes the led suit in the elemental
      cycle. Ties go to the leader. The winner banks <b>both ranks as points</b>, triggers
      their card's suit power, and leads next.</p>
      <h3>The Elemental Cycle</h3>
      <p><span class="suit-word" style="color:#ff8a5c">Ember</span> burns
      <span class="suit-word" style="color:#9ed69a">Thorn</span> snags
      <span class="suit-word" style="color:#c9b3f5">Gale</span> scatters
      <span class="suit-word" style="color:#6fc3df">Tide</span> quenches
      <span class="suit-word" style="color:#ff8a5c">Ember</span>.
      An off-suit card that overcomes the led suit strikes at +4 — sometimes enough
      to steal a trick without spending trump.</p>
    </div>
    <div>
      <h3>Suit Powers (on winning a trick)</h3>
      <p><span class="suit-word" style="color:#ff8a5c">Ember — Kindling:</span> burns the loser for 1 Bloom.<br>
      <span class="suit-word" style="color:#9ed69a">Thorn — Tithe:</span> +2 bonus points.<br>
      <span class="suit-word" style="color:#c9b3f5">Gale — Second Sight:</span> reveals the Gardener's hand.<br>
      <span class="suit-word" style="color:#6fc3df">Tide — Renewal:</span> restores 1 Bloom.</p>
      <h3>Seasons &amp; Withering</h3>
      <p>Spring crowns Thorn, Summer Ember, Autumn Gale, Winter Tide as trump.
      At each season's end the lower scorer <b>withers</b>: Bloom loss is the point gap
      divided by five, rounded up. Before each season the Court offers you a
      <b>blessing</b> — choose one of three. The Gardener receives none, but he plays
      sharper every season, and by Winter he counts every fallen card.</p>
      <h3>Controls</h3>
      <p>Click a glowing card, press <kbd>1</kbd>–<kbd>7</kbd>, or use
      <kbd>←</kbd><kbd>→</kbd> and <kbd>Enter</kbd>. <kbd>H</kbd> rules,
      <kbd>P</kbd> pause, <kbd>M</kbd> sound, <kbd>R</kbd> restart.</p>
    </div>`;
}
