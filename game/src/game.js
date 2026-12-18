// Seasonfall Court — match rules and state. This module is deliberately DOM-free:
// the renderer reads state, the AI reasons over it, and a headless simulation can
// play whole matches through the same functions the browser uses.
//
// The duel in brief:
//   * Four seasons, seven tricks each. Each season crowns a trump suit.
//   * The leader plays a card; the follower must follow suit if they can.
//   * Strength = rank, +7 for trump, +4 for a suit that overcomes the led suit
//     in the elemental cycle (Ember>Thorn>Gale>Tide>Ember). Ties go to the leader.
//   * The trick winner banks both ranks as points, triggers their card's suit
//     power, and leads the next trick.
//   * At season's end the lower scorer withers: Bloom loss = ceil(point gap / 5).
//   * Reduce the Gardener's Bloom to 0, or hold more Bloom when Winter ends.

import { BLESSINGS, SEASONS, SUITS, buildDeck, mulberry32, shuffle } from './cards.js';

export const START_BLOOM = 24;
export const BLOOM_CAP = 28;
export const HAND_SIZE = 7;
export const TRUMP_BONUS = 7;
export const CYCLE_BONUS = 4;

export function newMatch(seed = Date.now() % 2147483647) {
  const rng = mulberry32(seed);
  return {
    seed,
    rng,
    phase: 'title', // title | blessing | playing | seasonEnd | matchEnd
    seasonIndex: 0,
    trickIndex: 0,
    you: freshDuelist(),
    opp: freshDuelist(),
    leader: 'you',
    turn: 'you',
    led: null, // { who, card }
    followed: null, // { who, card }
    lastTrick: null, // resolved trick kept on the table until the next lead
    revealTricks: 0, // tricks remaining with the Gardener's hand face-up
    blessing: null,
    mods: freshMods(),
    seen: [], // every card played this season, for the Gardener's memory
    voids: { you: new Set(), opp: new Set() }, // suits a duelist has failed to follow
    log: [],
    stats: {
      tricksWon: 0, tricksLost: 0, pointsBanked: 0,
      burnsDealt: 0, healsTaken: 0, seasonsWon: 0, bestTrick: 0,
    },
    winner: null,
    endReason: '',
    seasonSummary: null,
  };
}

function freshDuelist() {
  return { hand: [], bloom: START_BLOOM, points: 0, tricks: 0, totalPoints: 0 };
}

function freshMods() {
  return {
    emberBurn: 1, tideHeal: 1, thornBonus: 2,
    revealAllSeason: false, witherShield: 0, youLeadFirst: false,
  };
}

export function seasonOf(state) {
  return SEASONS[state.seasonIndex];
}

export function trumpOf(state) {
  return seasonOf(state).trump;
}

export function other(who) {
  return who === 'you' ? 'opp' : 'you';
}

export function pushLog(state, html) {
  state.log.unshift(html);
  if (state.log.length > 9) state.log.length = 9;
}

/** Offer three distinct blessings for the coming season. */
export function drawBlessings(state) {
  const pool = shuffle(BLESSINGS, state.rng);
  return pool.slice(0, 3);
}

/** Begin a season: fresh hands, fresh ledger, trump crowned, first leader chosen. */
export function startSeason(state, blessing) {
  const season = seasonOf(state);
  const deck = shuffle(buildDeck(), state.rng);
  state.you.hand = sortHand(deck.slice(0, HAND_SIZE));
  state.opp.hand = sortHand(deck.slice(HAND_SIZE, HAND_SIZE * 2));
  state.you.points = 0;
  state.opp.points = 0;
  state.you.tricks = 0;
  state.opp.tricks = 0;
  state.trickIndex = 0;
  state.led = null;
  state.followed = null;
  state.lastTrick = null;
  state.revealTricks = 0;
  state.seen = [];
  state.voids = { you: new Set(), opp: new Set() };
  state.mods = freshMods();
  state.blessing = blessing || null;
  if (blessing) blessing.apply(state);
  // The challenger leads in Spring; thereafter the seasons alternate the first lead,
  // unless a blessing says otherwise.
  state.leader = state.mods.youLeadFirst || state.seasonIndex % 2 === 0 ? 'you' : 'opp';
  state.turn = state.leader;
  state.phase = 'playing';
  pushLog(state, `<b>${season.name}</b> — ${SUITS[season.trump].plural} are trump.`);
  if (blessing) pushLog(state, `Blessing: <b>${blessing.name}</b>.`);
  return state;
}

export function sortHand(hand) {
  const order = { ember: 0, thorn: 1, gale: 2, tide: 3 };
  return hand.slice().sort((a, b) => order[a.suit] - order[b.suit] || b.rank - a.rank);
}

/** Cards `who` may legally play right now (must follow the led suit if able). */
export function legalCards(state, who) {
  const hand = state[who].hand;
  if (!state.led || state.led.who === who) return hand.slice();
  const ledSuit = state.led.card.suit;
  const following = hand.filter((card) => card.suit === ledSuit);
  return following.length > 0 ? following : hand.slice();
}

export function isLegal(state, who, card) {
  return legalCards(state, who).some((c) => c.id === card.id);
}

/**
 * A card's strength in the current trick. Trump commands the table (+7); a suit that
 * overcomes the led suit in the elemental cycle strikes harder (+4); the led suit
 * itself stands on its rank alone, as does any other off-suit card.
 */
export function strengthOf(state, card, ledCard) {
  let strength = card.rank;
  const trump = trumpOf(state);
  if (card.suit === trump) strength += TRUMP_BONUS;
  else if (ledCard && SUITS[card.suit].beats === ledCard.suit) strength += CYCLE_BONUS;
  return strength;
}

/**
 * Play a card for `who`. Returns an event describing what happened:
 * { type: 'led' } or { type: 'trick', ...resolution } when the trick completes.
 * Throws on an illegal play so callers cannot corrupt the match.
 */
export function playCard(state, who, cardId) {
  if (state.phase !== 'playing') throw new Error(`cannot play during phase ${state.phase}`);
  if (state.turn !== who) throw new Error(`it is not ${who}'s turn`);
  const hand = state[who].hand;
  const index = hand.findIndex((c) => c.id === cardId);
  if (index === -1) throw new Error(`${who} does not hold ${cardId}`);
  const card = hand[index];
  if (!isLegal(state, who, card)) throw new Error(`${cardId} does not follow suit`);
  hand.splice(index, 1);
  state.seen.push(card);
  state.lastTrick = null;

  if (!state.led) {
    state.led = { who, card };
    state.turn = other(who);
    return { type: 'led', who, card };
  }

  // Following: note a void suit for the Gardener's memory, then resolve.
  if (card.suit !== state.led.card.suit) state.voids[who].add(state.led.card.suit);
  state.followed = { who, card };
  return resolveTrick(state);
}

function resolveTrick(state) {
  const led = state.led;
  const followed = state.followed;
  const ledStrength = strengthOf(state, led.card, led.card);
  const followStrength = strengthOf(state, followed.card, led.card);
  // The leader holds ties: the Court favours the one who dared first.
  const winner = followStrength > ledStrength ? followed.who : led.who;
  const loser = other(winner);
  const winningCard = winner === led.who ? led.card : followed.card;
  const points = led.card.rank + followed.card.rank;

  state[winner].points += points;
  state[winner].totalPoints += points;
  state[winner].tricks += 1;
  if (winner === 'you') {
    state.stats.tricksWon += 1;
    state.stats.pointsBanked += points;
    state.stats.bestTrick = Math.max(state.stats.bestTrick, points);
  } else {
    state.stats.tricksLost += 1;
  }

  const power = applySuitPower(state, winner, loser, winningCard);
  const event = {
    type: 'trick',
    led, followed, winner, loser, winningCard, points, power,
    ledStrength, followStrength,
    margin: Math.abs(ledStrength - followStrength),
  };
  state.lastTrick = event;
  state.led = null;
  state.followed = null;
  state.trickIndex += 1;
  state.leader = winner;
  state.turn = winner;
  if (state.revealTricks > 0) state.revealTricks -= 1;

  if (state.opp.bloom <= 0 || state.you.bloom <= 0) {
    endMatch(state, state.opp.bloom <= 0 ? 'you' : 'opp',
      state.opp.bloom <= 0
        ? 'The Gardener\'s Bloom is spent; his shears fall silent in the frost.'
        : 'Your Bloom withers to nothing, and the Court goes quiet once more.');
  } else if (state.trickIndex >= HAND_SIZE) {
    endSeason(state);
  }
  return event;
}

/** The winning card's suit works its power. Returns a description for the chronicle. */
function applySuitPower(state, winner, loser, card) {
  const suit = SUITS[card.suit];
  const yours = winner === 'you';
  switch (card.suit) {
    case 'ember': {
      const burn = yours ? state.mods.emberBurn : 1;
      state[loser].bloom = Math.max(0, state[loser].bloom - burn);
      if (yours) state.stats.burnsDealt += burn;
      return { suit: 'ember', name: suit.powerName, amount: burn,
        text: `Kindling burns ${loser === 'you' ? 'you' : 'the Gardener'} for ${burn} Bloom` };
    }
    case 'thorn': {
      const bonus = yours ? state.mods.thornBonus : 2;
      state[winner].points += bonus;
      state[winner].totalPoints += bonus;
      if (yours) state.stats.pointsBanked += bonus;
      return { suit: 'thorn', name: suit.powerName, amount: bonus,
        text: `Tithe gathers +${bonus} bonus points` };
    }
    case 'tide': {
      const heal = yours ? state.mods.tideHeal : 1;
      const before = state[winner].bloom;
      state[winner].bloom = Math.min(BLOOM_CAP, state[winner].bloom + heal);
      const gained = state[winner].bloom - before;
      if (yours) state.stats.healsTaken += gained;
      return { suit: 'tide', name: suit.powerName, amount: gained,
        text: gained > 0 ? `Renewal restores ${gained} Bloom` : 'Renewal finds Bloom already full' };
    }
    case 'gale': {
      if (yours) state.revealTricks = Math.max(state.revealTricks, 2);
      return { suit: 'gale', name: suit.powerName, amount: yours ? 1 : 0,
        text: yours
          ? 'Second Sight lays the Gardener\'s hand face-up'
          : 'Second Sight shows the Gardener your measure' };
    }
    default:
      return { suit: card.suit, name: suit.powerName, amount: 0, text: '' };
  }
}

/** Season tally: the lower scorer withers by the point gap, then the year turns. */
function endSeason(state) {
  const season = seasonOf(state);
  const gap = Math.abs(state.you.points - state.opp.points);
  const wither = Math.ceil(gap / 5);
  let summary;
  if (state.you.points > state.opp.points) {
    state.opp.bloom = Math.max(0, state.opp.bloom - wither);
    state.stats.seasonsWon += 1;
    summary = { winner: 'you', wither, gap };
  } else if (state.opp.points > state.you.points) {
    const suffered = Math.max(0, wither - state.mods.witherShield);
    state.you.bloom = Math.max(0, state.you.bloom - suffered);
    summary = { winner: 'opp', wither: suffered, gap, shielded: wither - suffered };
  } else {
    summary = { winner: 'draw', wither: 0, gap: 0 };
  }
  summary.season = season;
  summary.youPoints = state.you.points;
  summary.oppPoints = state.opp.points;
  summary.youBloom = state.you.bloom;
  summary.oppBloom = state.opp.bloom;
  state.seasonSummary = summary;

  if (state.opp.bloom <= 0 || state.you.bloom <= 0) {
    endMatch(state, state.opp.bloom <= 0 ? 'you' : 'opp',
      state.opp.bloom <= 0
        ? `${season.name}'s tally withers the Gardener to nothing. The Court blooms again.`
        : `${season.name}'s tally withers your last Bloom. The Gardener prunes on.`);
  } else if (state.seasonIndex >= SEASONS.length - 1) {
    // Winter has spoken: Bloom decides, total points break a tie, and an exact
    // tie goes to the challenger — the first bloom of the new year.
    let winner;
    if (state.you.bloom !== state.opp.bloom) winner = state.you.bloom > state.opp.bloom ? 'you' : 'opp';
    else if (state.you.totalPoints !== state.opp.totalPoints) {
      winner = state.you.totalPoints > state.opp.totalPoints ? 'you' : 'opp';
    } else winner = 'you';
    endMatch(state, winner,
      winner === 'you'
        ? 'The frost lifts and your Bloom stands taller. The four seasons are yours to keep.'
        : 'The frost lifts and the Gardener still stands. The Court sleeps another year.');
  } else {
    state.phase = 'seasonEnd';
  }
  return summary;
}

function endMatch(state, winner, reason) {
  state.phase = 'matchEnd';
  state.winner = winner;
  state.endReason = reason;
}

/** Advance from a finished season to the next blessing choice. */
export function advanceSeason(state) {
  if (state.phase !== 'seasonEnd') throw new Error('no season to advance from');
  state.seasonIndex += 1;
  state.phase = 'blessing';
  return state;
}

/** Is the Gardener's hand currently face-up to the player? */
export function oppHandRevealed(state) {
  return state.mods.revealAllSeason || state.revealTricks > 0;
}
