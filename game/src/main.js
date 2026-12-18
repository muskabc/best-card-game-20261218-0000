// Seasonfall Court — boot, input and the choreography of a match.
// Rules live in game.js, the Gardener's mind in ai.js, pixels in render.js;
// this module deals the seasons, paces the tricks and listens to the player.

import { SUITS, cardName } from './cards.js';
import {
  advanceSeason, drawBlessings, legalCards, newMatch, playCard,
  pushLog, seasonOf, startSeason,
} from './game.js';
import { chooseCard, gardenerRemark } from './ai.js';
import {
  els, floater, grabElements, hideOverlays, initDressing, petalShower,
  renderBlessings, renderEnd, renderSeasonEnd, renderTable, showOverlay, staticPetals,
} from './render.js';
import { setSoundEnabled, sfx, soundEnabled } from './audio.js';

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') || '', 10);

let state = null;
let busy = false; // a trick is resolving or the Gardener is thinking
let paused = false;
let offeredBlessings = [];
let focusedId = null;
let message = '';
let overlayBeforeHelp = 'title-screen';

/* ---------- pausable timers ---------- */
const timers = new Set();
function schedule(fn, ms) {
  const timer = { fn, due: performance.now() + ms, id: null };
  timer.id = setTimeout(() => { timers.delete(timer); fn(); }, ms);
  timers.add(timer);
  return timer;
}
function pauseTimers() {
  for (const timer of timers) {
    clearTimeout(timer.id);
    timer.remaining = Math.max(0, timer.due - performance.now());
  }
}
function resumeTimers() {
  for (const timer of [...timers]) {
    timer.due = performance.now() + (timer.remaining || 0);
    timer.id = setTimeout(() => { timers.delete(timer); timer.fn(); }, timer.remaining || 0);
  }
}

/* ---------- stage fitting ---------- */
function fitStage() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  els.stage.style.transform = `scale(${scale})`;
}
window.addEventListener('resize', fitStage);

/* ---------- view helpers ---------- */
function playableSet() {
  if (!state || state.phase !== 'playing' || state.turn !== 'you' || busy || paused) return null;
  return new Set(legalCards(state, 'you').map((c) => c.id));
}

function update(nextMessage) {
  if (nextMessage !== undefined) message = nextMessage;
  const playable = playableSet();
  if (playable && (!focusedId || !playable.has(focusedId))) {
    focusedId = [...playable][0] || null;
  }
  renderTable(state, { message, playable, focusedId });
}

function promptForTurn() {
  if (state.led && state.led.who === 'opp') {
    const led = state.led.card;
    const canFollow = state.you.hand.some((c) => c.suit === led.suit);
    return canFollow
      ? `The Gardener leads the <strong>${cardName(led)}</strong>. Follow ${SUITS[led.suit].plural} — beat it or concede the trick.`
      : `The Gardener leads the <strong>${cardName(led)}</strong>. You hold no ${SUITS[led.suit].plural}: trump in, strike with the cycle, or shed a Seed.`;
  }
  if (state.trickIndex === 0) {
    return `${seasonOf(state).name} begins. <strong>You lead</strong> — open with strength, or probe with a Seed.`;
  }
  return '<strong>You lead.</strong> Choose the suit the Gardener must answer.';
}

/* ---------- match flow ---------- */
function toTitle() {
  state = newMatch(Number.isFinite(seedParam) ? seedParam : 20261218);
  startSeason(state, null); // a dealt table glows behind the title
  state.phase = 'title';
  state.log = [];
  busy = false;
  paused = false;
  message = '';
  showOverlay('title-screen');
  update('');
}

function startMatch() {
  state = newMatch(Number.isFinite(seedParam) ? seedParam : (Date.now() % 2147483647));
  busy = false;
  paused = false;
  offerBlessings();
}

function offerBlessings() {
  state.phase = 'blessing';
  offeredBlessings = drawBlessings(state);
  renderBlessings(state, offeredBlessings, pickBlessing);
  showOverlay('blessing-screen');
  update('');
}

function pickBlessing(blessing) {
  sfx.blessing();
  startSeason(state, blessing);
  hideOverlays();
  sfx.deal();
  sfx.season();
  const season = seasonOf(state);
  if (state.turn === 'opp') {
    busy = true;
    update(`${season.greeting}<br>The Gardener leads the first trick…`);
    schedule(aiPlay, 1300);
  } else {
    busy = false;
    update(`${season.greeting}<br>${promptForTurn()}`);
  }
}

function playerPlay(cardId) {
  if (busy || paused || !state || state.phase !== 'playing' || state.turn !== 'you') return;
  const card = state.you.hand.find((c) => c.id === cardId);
  if (!card) return;
  const legal = legalCards(state, 'you');
  if (!legal.some((c) => c.id === cardId)) {
    sfx.illegal();
    const wrap = els['you-hand'].querySelector(`[data-card-id="${cardId}"]`);
    if (wrap) {
      wrap.classList.remove('shaking');
      void wrap.offsetWidth; // restart the shake animation
      wrap.classList.add('shaking');
    }
    const ledSuit = SUITS[state.led.card.suit];
    update(`<span class="warn">You must follow suit.</span> The Gardener led ${ledSuit.plural}, and your hand holds ${ledSuit.plural} still.`);
    return;
  }
  const event = playCard(state, 'you', cardId);
  sfx.play();
  if (event.type === 'led') {
    busy = true;
    update(`You lead the <strong>${cardName(card)}</strong>. The Gardener considers his answer…`);
    schedule(aiPlay, 900);
  } else {
    presentTrick(event);
  }
}

function aiPlay() {
  if (!state || state.phase !== 'playing' || state.turn !== 'opp') return;
  const card = chooseCard(state);
  const event = playCard(state, 'opp', card.id);
  sfx.flip();
  schedule(() => sfx.play(), 120);
  if (event.type === 'led') {
    busy = false;
    pushLog(state, `Gardener leads <b>${cardName(card)}</b>.`);
    update(promptForTurn());
  } else {
    presentTrick(event);
  }
}

function presentTrick(event) {
  busy = true;
  const youWon = event.winner === 'you';
  const power = event.power;
  pushLog(state,
    `${youWon ? '<span class="good">You</span>' : '<span class="bad">Gardener</span>'} take${youWon ? '' : 's'} the trick <b>+${event.points} pts</b> · ${power.text}.`);
  const remark = gardenerRemark(state, event.followed.card, event);
  if (remark) pushLog(state, `<i>${remark}</i>`);

  const headline = youWon
    ? `<strong>You take the trick</strong> (+${event.points} pts). ${power.text}.`
    : `<strong>The Gardener takes the trick</strong> (+${event.points} pts). ${power.text}.`;
  update(headline);
  floater(`+${event.points} pts`, 640, 300, youWon ? '#9ed69a' : '#ff8a5c');
  if (power.suit === 'ember' && power.amount > 0) {
    const targetY = event.loser === 'you' ? 640 : 150;
    floater(`−${power.amount} Bloom 🔥`, 150, targetY, '#ff8a5c');
  }
  if (power.suit === 'tide' && power.amount > 0) {
    floater(`+${power.amount} Bloom`, 150, youWon ? 640 : 150, '#6fc3df');
  }
  if (youWon) sfx.winTrick(); else sfx.loseTrick();
  schedule(() => {
    if (power.suit === 'ember') sfx.burn();
    else if (power.suit === 'tide') sfx.heal();
    else if (power.suit === 'thorn') sfx.tithe();
    else if (power.suit === 'gale' && youWon) sfx.reveal();
  }, 420);

  schedule(() => {
    if (state.phase === 'matchEnd') {
      busy = false;
      renderEnd(state);
      showOverlay('end-screen');
      update('');
      if (state.winner === 'you') { sfx.fanfare(); petalShower({ joyful: true }); }
      else { sfx.dirge(); petalShower({ joyful: false, count: 70 }); }
    } else if (state.phase === 'seasonEnd') {
      busy = false;
      renderSeasonEnd(state);
      showOverlay('season-end-screen');
      sfx.season();
      update('');
    } else if (state.turn === 'opp') {
      update('The Gardener leads the next trick…');
      schedule(aiPlay, 850);
    } else {
      busy = false;
      update(promptForTurn());
    }
  }, 2100);
}

/* ---------- screenshot scenes (?shot=title|play|win|loss) ----------
   Like the kit starter's shots, each scene stages a real match state through the
   game's own rules and renders it, so screenshots are honest frames of the game. */
function stageShot(name) {
  const seed = Number.isFinite(seedParam) ? seedParam : 7;
  state = newMatch(seed);
  busy = true; // no AI timers in a staged frame
  if (name === 'play' || name === 'win' || name === 'loss') {
    state.seasonIndex = 1; // Summer: Embers trump
    startSeason(state, null);
    state.blessing = { name: 'Kindled Court' };
    state.mods.emberBurn = 2;
    state.you.bloom = 19;
    state.opp.bloom = 15;
    state.you.points = 34;
    state.opp.points = 28;
    state.you.tricks = 3;
    state.opp.tricks = 2;
    state.you.totalPoints = 121;
    state.opp.totalPoints = 104;
    state.trickIndex = 5;
    state.revealTricks = 2; // Gale Second Sight: the Gardener's hand lies face-up
    const mk = (suit, rank) => ({ id: `${suit}-${rank}`, suit, rank });
    state.you.hand = [
      mk('ember', 12), mk('ember', 5), mk('tide', 11), mk('tide', 8),
      mk('thorn', 7), mk('gale', 10), mk('thorn', 1),
    ];
    state.opp.hand = [
      mk('gale', 12), mk('thorn', 11), mk('tide', 10),
      mk('ember', 7), mk('gale', 4), mk('tide', 3),
    ];
    state.log = [
      '<span class="good">You</span> take the trick <b>+19 pts</b> · Kindling burns the Gardener for 2 Bloom.',
      'Gardener leads <b>Crownfall of Embers</b>.',
      '<b>Summer</b> — Embers are trump.',
      'Blessing: <b>Kindled Court</b>.',
    ];
    if (name === 'play') {
      const led = mk('ember', 9);
      state.led = { who: 'opp', card: led };
      state.leader = 'opp';
      state.turn = 'you';
      busy = false;
      hideOverlays();
      update('The Gardener leads the <strong>Crownfall of Embers</strong> (strength 16). Follow suit — your <strong>Sovereign of Embers</strong> can take it, and Kindling will burn him.');
      return;
    }
    // End screens over the same Summer table, tallied to a finish.
    state.phase = 'matchEnd';
    state.led = null;
    state.stats = {
      tricksWon: 16, tricksLost: 11, pointsBanked: 238,
      burnsDealt: 6, healsTaken: 3, seasonsWon: 3, bestTrick: 23,
    };
    if (name === 'win') {
      state.winner = 'you';
      state.you.bloom = 14;
      state.opp.bloom = 0;
      state.endReason = 'Winter\'s tally withers the Gardener to nothing. The Court blooms again.';
    } else {
      state.winner = 'opp';
      state.you.bloom = 0;
      state.opp.bloom = 11;
      state.stats = {
        tricksWon: 11, tricksLost: 16, pointsBanked: 176,
        burnsDealt: 2, healsTaken: 1, seasonsWon: 1, bestTrick: 21,
      };
      state.endReason = 'Your Bloom withers to nothing, and the Court goes quiet once more.';
    }
    renderEnd(state);
    showOverlay('end-screen');
    update('');
    staticPetals({ joyful: name === 'win', count: name === 'win' ? 85 : 50 });
    return;
  }
  toTitle();
}

/* ---------- input ---------- */
function currentOverlay() {
  for (const id of ['title-screen', 'blessing-screen', 'season-end-screen', 'end-screen', 'help-screen', 'pause-screen']) {
    if (!els[id].classList.contains('hidden')) return id;
  }
  return null;
}

function openHelp() {
  overlayBeforeHelp = currentOverlay() || 'title-screen';
  if (overlayBeforeHelp === 'help-screen') overlayBeforeHelp = 'title-screen';
  showOverlay('help-screen');
  sfx.click();
}

function closeHelp() {
  sfx.click();
  if (state && state.phase === 'playing' && overlayBeforeHelp === 'title-screen') {
    hideOverlays();
  } else {
    showOverlay(overlayBeforeHelp);
  }
}

function togglePause(force) {
  if (!state || state.phase !== 'playing') return;
  paused = force !== undefined ? force : !paused;
  if (paused) {
    pauseTimers();
    showOverlay('pause-screen');
  } else {
    hideOverlays();
    resumeTimers();
  }
  update();
}

function moveFocus(direction) {
  const playable = playableSet();
  if (!playable) return;
  const ids = state.you.hand.map((c) => c.id).filter((id) => playable.has(id));
  if (ids.length === 0) return;
  const at = Math.max(0, ids.indexOf(focusedId));
  focusedId = ids[(at + direction + ids.length) % ids.length];
  sfx.click();
  update();
}

function wireInput() {
  els['you-hand'].addEventListener('click', (event) => {
    const wrap = event.target.closest('[data-card-id]');
    if (wrap) playerPlay(wrap.dataset.cardId);
  });

  document.getElementById('btn-play').addEventListener('click', () => { sfx.click(); startMatch(); });
  document.getElementById('btn-how').addEventListener('click', openHelp);
  document.getElementById('btn-help').addEventListener('click', openHelp);
  document.getElementById('btn-close-help').addEventListener('click', closeHelp);
  document.getElementById('btn-next-season').addEventListener('click', () => {
    sfx.click();
    advanceSeason(state);
    offerBlessings();
  });
  document.getElementById('btn-again').addEventListener('click', () => { sfx.click(); startMatch(); });
  document.getElementById('btn-to-title').addEventListener('click', () => { sfx.click(); toTitle(); });
  document.getElementById('btn-pause').addEventListener('click', () => togglePause());
  document.getElementById('btn-resume').addEventListener('click', () => togglePause(false));
  document.getElementById('btn-pause-restart').addEventListener('click', () => { paused = false; startMatch(); });
  document.getElementById('btn-pause-title').addEventListener('click', () => { paused = false; toTitle(); });
  document.getElementById('btn-restart').addEventListener('click', () => {
    if (state && state.phase !== 'title') { paused = false; startMatch(); }
  });
  const soundBtn = document.getElementById('btn-sound');
  soundBtn.addEventListener('click', () => {
    setSoundEnabled(!soundEnabled());
    soundBtn.classList.toggle('off', !soundEnabled());
    if (soundEnabled()) sfx.click();
  });

  document.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    const overlay = currentOverlay();

    if (key === 'm') { soundBtn.click(); return; }
    if (key === 'h') { overlay === 'help-screen' ? closeHelp() : openHelp(); return; }
    if (key === 'escape') {
      if (overlay === 'help-screen') closeHelp();
      else if (overlay === 'pause-screen') togglePause(false);
      else togglePause(true);
      return;
    }
    if (key === 'p') { togglePause(); return; }
    if (key === 'r' && state && state.phase !== 'title' && overlay !== 'help-screen') {
      paused = false;
      startMatch();
      return;
    }

    if (overlay === 'title-screen' && (key === 'enter' || key === ' ')) {
      event.preventDefault();
      startMatch();
      return;
    }
    if (overlay === 'blessing-screen' && ['1', '2', '3'].includes(key)) {
      const blessing = offeredBlessings[Number(key) - 1];
      if (blessing) pickBlessing(blessing);
      return;
    }
    if (overlay === 'season-end-screen' && (key === 'enter' || key === ' ')) {
      event.preventDefault();
      advanceSeason(state);
      offerBlessings();
      return;
    }
    if (overlay === 'end-screen' && (key === 'enter' || key === ' ')) {
      event.preventDefault();
      startMatch();
      return;
    }
    if (overlay) return;

    if (['1', '2', '3', '4', '5', '6', '7'].includes(key)) {
      const card = state.you.hand[Number(key) - 1];
      if (card) playerPlay(card.id);
    } else if (key === 'arrowleft') { event.preventDefault(); moveFocus(-1); }
    else if (key === 'arrowright') { event.preventDefault(); moveFocus(1); }
    else if ((key === 'enter' || key === ' ') && focusedId) {
      event.preventDefault();
      playerPlay(focusedId);
    }
  });
}

/* ---------- boot ---------- */
grabElements();
initDressing();
fitStage();
wireInput();
if (shot) {
  document.getElementById('stage').classList.add('shot-mode');
  stageShot(shot);
}
else toTitle();
