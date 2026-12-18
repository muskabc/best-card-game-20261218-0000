// Seasonfall Court — the Hollow Gardener's mind.
//
// He plays the same legal game you do, but his cunning grows with the year:
// in Spring he is drowsy and often plays at whim; by Winter he counts every card
// that has fallen, remembers which suits you cannot follow, prices each trick
// before contesting it, and never wastes a Sovereign on a trick worth two points.

import { SUITS } from './cards.js';
import { legalCards, seasonOf, strengthOf, trumpOf } from './game.js';

/** What a card is worth keeping: rank, trump status and court-card scarcity. */
function keepValue(state, card) {
  let value = card.rank;
  if (card.suit === trumpOf(state)) value += 6;
  if (card.rank === 12) value += 4;
  if (card.rank === 11) value += 2;
  return value;
}

/** How much winning this trick with `card` is worth beyond the banked points. */
function powerValue(state, card) {
  switch (card.suit) {
    case 'ember': return state.you.bloom <= 3 ? 14 : 6; // a burn that ends the match is priceless
    case 'thorn': return 2;
    case 'tide': return state.opp.bloom >= 26 ? 0 : 5;
    case 'gale': return 1;
    default: return 0;
  }
}

/**
 * Cards of a suit still unaccounted for from the Gardener's seat: not in his hand,
 * not already played this season. Used in Autumn and Winter to judge whether a
 * lead can be beaten and whether your follow is likely to trump in.
 */
function unseenOfSuit(state, suit) {
  const known = new Set([...state.seen.map((c) => c.id), ...state.opp.hand.map((c) => c.id)]);
  const unseen = [];
  for (let rank = 1; rank <= 12; rank += 1) {
    const id = `${suit}-${rank}`;
    if (!known.has(id)) unseen.push(rank);
  }
  return unseen;
}

function chooseLead(state, legal, skill, rng) {
  const trump = trumpOf(state);
  const scored = legal.map((card) => {
    let score = 0;
    const strength = strengthOf(state, card, card);
    // Leading strength banks points; leading weakness preserves the court.
    score += strength * 0.55;
    // A suit you are void in is a gift: you must burn trump or a cycle card to answer.
    if (skill >= 0.8 && state.voids.you.has(card.suit)) score += 9;
    // Late in the season, unplayed high cards of the led suit are probably yours.
    if (skill >= 0.8) {
      const higherUnseen = unseenOfSuit(state, card.suit).filter((r) => r > card.rank).length;
      score += Math.max(0, 3 - higherUnseen) * 1.6;
    }
    // Do not open with the trump Sovereign while the year is young.
    if (card.suit === trump && card.rank >= 11 && state.trickIndex < 4) score -= 12;
    // Ember leads threaten a burn; tide leads threaten a heal he may not need.
    score += powerValue(state, card) * 0.7;
    // A cheap card that might steal the trick is a fine probe early.
    if (state.trickIndex <= 1 && card.rank <= 4 && card.suit !== trump) score += 3;
    score += rng() * (1 - skill) * 14;
    return { card, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0].card;
}

function chooseFollow(state, legal, skill, rng) {
  const led = state.led.card;
  const ledStrength = strengthOf(state, led, led);
  const pot = led.rank; // points already on the table before his card joins them
  const winners = legal
    .filter((card) => strengthOf(state, card, led) > ledStrength)
    .sort((a, b) => keepValue(state, a) - keepValue(state, b));
  const losers = legal
    .filter((card) => strengthOf(state, card, led) <= ledStrength)
    .sort((a, b) => keepValue(state, a) - keepValue(state, b));

  if (winners.length === 0) return losers[0]; // shed the least precious card

  const cheapestWin = winners[0];
  const prize = pot + cheapestWin.rank + powerValue(state, cheapestWin);
  const cost = keepValue(state, cheapestWin);
  // The last trick is always worth taking; a match-ending burn likewise.
  const mustWin = state.trickIndex >= 6
    || (cheapestWin.suit === 'ember' && state.you.bloom <= 1);
  // Season points matter most when the tally is close and the season is ending.
  const tallyPressure = state.trickIndex >= 4
    && Math.abs(state.you.points - state.opp.points) <= 18 ? 5 : 0;

  let appetite = prize + tallyPressure - cost * (0.55 + skill * 0.5);
  appetite += (rng() - 0.5) * (1 - skill) * 16;
  if (mustWin || appetite > 2) {
    // When he decides to take it, a sharp Gardener takes it as cheaply as possible;
    // a drowsy one sometimes slams down far more than the trick required.
    if (skill < 0.6 && winners.length > 1 && rng() < 0.3) {
      return winners[Math.floor(rng() * winners.length)];
    }
    return cheapestWin;
  }
  return losers.length > 0 ? losers[0] : cheapestWin;
}

/**
 * Pick the Gardener's next card. `skill` comes from the season (0..1); below full
 * skill he sometimes simply plays a legal card at whim, as a half-asleep keeper would.
 */
export function chooseCard(state, rng = state.rng) {
  const legal = legalCards(state, 'opp');
  if (legal.length === 1) return legal[0];
  const skill = seasonOf(state).aiSkill;
  if (rng() > skill + 0.25) {
    return legal[Math.floor(rng() * legal.length)];
  }
  return state.led ? chooseFollow(state, legal, skill, rng) : chooseLead(state, legal, skill, rng);
}

/** A short, characterful line for the chronicle when the Gardener plays. */
export function gardenerRemark(state, card, event) {
  const suit = SUITS[card.suit];
  if (event && event.type === 'trick') {
    if (event.winner === 'opp' && card.rank >= 11) return 'The Gardener bows, very slightly.';
    if (event.winner === 'you' && card.rank >= 11) return 'A court card falls. The shears hesitate.';
    if (event.margin >= 8) return 'A rout, by any season\'s measure.';
    if (event.margin === 0) return 'Dead even — and the leader holds, as the Court decrees.';
  }
  if (card.suit === trumpOf(state)) return `Trump ${suit.plural.toLowerCase()} enter the trick.`;
  if (card.rank === 1) return 'A mere Seed, offered to the table.';
  return '';
}
