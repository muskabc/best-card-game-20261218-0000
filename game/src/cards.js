// Seasonfall Court — the deck itself: four elemental suits, their court, their powers,
// the turning year, and the blessings the Court may grant. Pure data plus the hand-drawn
// SVG emblems every card face is built from; no game state lives here.

export const SUITS = {
  ember: {
    id: 'ember',
    name: 'Ember',
    plural: 'Embers',
    colour: '#e4572e',
    soft: '#ff8a5c',
    deep: '#b03a14',
    season: 'Summer',
    powerName: 'Kindling',
    powerText: 'burns the loser for 1 Bloom',
    beats: 'thorn',
    beatenBy: 'tide',
    motto: 'What burns, blooms again in ash.',
  },
  thorn: {
    id: 'thorn',
    name: 'Thorn',
    plural: 'Thorns',
    colour: '#5da85f',
    soft: '#9ed69a',
    deep: '#2f6b33',
    season: 'Spring',
    powerName: 'Tithe',
    powerText: 'gathers +2 bonus points',
    beats: 'gale',
    beatenBy: 'ember',
    motto: 'Every rose keeps a toll.',
  },
  gale: {
    id: 'gale',
    name: 'Gale',
    plural: 'Gales',
    colour: '#9b7ede',
    soft: '#c9b3f5',
    deep: '#5d439e',
    season: 'Autumn',
    powerName: 'Second Sight',
    powerText: "reveals the rival's hand for a trick",
    beats: 'tide',
    beatenBy: 'thorn',
    motto: 'The wind reads every hand it touches.',
  },
  tide: {
    id: 'tide',
    name: 'Tide',
    plural: 'Tides',
    colour: '#2e86ab',
    soft: '#6fc3df',
    deep: '#1c5d7d',
    season: 'Winter',
    powerName: 'Renewal',
    powerText: 'restores 1 Bloom to the winner',
    beats: 'ember',
    beatenBy: 'gale',
    motto: 'The sea returns what the shore forgets.',
  },
};

export const SUIT_ORDER = ['ember', 'thorn', 'gale', 'tide'];

/** The year turns in this order; each season crowns its own suit as trump. */
export const SEASONS = [
  {
    id: 'spring', name: 'Spring', trump: 'thorn',
    greeting: 'Spring dawns over the Court. Thorns are trump, and the Gardener is still shaking off winter.',
    gardenerTitle: 'Keeper of the Fallen Court, drowsy with winter',
    aiSkill: 0.35,
  },
  {
    id: 'summer', name: 'Summer', trump: 'ember',
    greeting: 'Summer blazes. Embers are trump, and every trick won with fire will burn.',
    gardenerTitle: 'Keeper of the Fallen Court, keen-eyed',
    aiSkill: 0.58,
  },
  {
    id: 'autumn', name: 'Autumn', trump: 'gale',
    greeting: 'Autumn strips the branches bare. Gales are trump, and nothing stays hidden for long.',
    gardenerTitle: 'Keeper of the Fallen Court, counting every card',
    aiSkill: 0.8,
  },
  {
    id: 'winter', name: 'Winter', trump: 'tide',
    greeting: 'Winter, the last season. Tides are trump. Whatever Bloom remains when the frost lifts decides the Court.',
    gardenerTitle: 'Keeper of the Fallen Court, merciless in the frost',
    aiSkill: 1,
  },
];

export const RANK_NAMES = {
  1: 'Seed',
  2: 'Sprout',
  3: 'Wisp',
  4: 'Stone',
  5: 'Riverstone',
  6: 'Banner',
  7: 'Lantern',
  8: 'Mirror',
  9: 'Crownfall',
  10: 'Herald',
  11: 'Warden',
  12: 'Sovereign',
};

export const RANK_LABEL = {
  1: '1', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6',
  7: '7', 8: '8', 9: '9', 10: 'H', 11: 'W', 12: 'S',
};

/** One flavour line per suit-and-court pairing, printed small on court cards. */
const COURT_FLAVOUR = {
  ember: { 10: 'announces the fire', 11: 'guards the hearth', 12: 'rules the blaze' },
  thorn: { 10: 'announces the bloom', 11: 'guards the gate', 12: 'rules the briar' },
  gale: { 10: 'announces the storm', 11: 'guards the pass', 12: 'rules the sky' },
  tide: { 10: 'announces the flood', 11: 'guards the shore', 12: 'rules the deep' },
};

export function cardName(card) {
  return `${RANK_NAMES[card.rank]} of ${SUITS[card.suit].plural}`;
}

export function cardFlavour(card) {
  if (card.rank >= 10) return COURT_FLAVOUR[card.suit][card.rank];
  if (card.rank === 1) return 'small, and full of beginnings';
  return SUITS[card.suit].powerName.toLowerCase() + ' on a won trick';
}

/** A fresh 48-card court deck: four suits, ranks 1 (Seed) through 12 (Sovereign). */
export function buildDeck() {
  const deck = [];
  for (const suit of SUIT_ORDER) {
    for (let rank = 1; rank <= 12; rank += 1) {
      deck.push({ id: `${suit}-${rank}`, suit, rank });
    }
  }
  return deck;
}

/** Deterministic PRNG so a seed always deals the same match (used by screenshot scenes). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(cards, rng) {
  const out = cards.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Blessings offered at the dawn of each season. `apply` mutates the season modifiers
 * (and may touch Bloom directly); the player picks one of three.
 */
export const BLESSINGS = [
  {
    id: 'heartwood', name: 'Heartwood', suit: 'thorn',
    text: 'Restore 4 Bloom at once. Old trees do not hurry, and neither need you.',
    apply(state) { state.you.bloom = Math.min(state.bloomCap, state.you.bloom + 4); },
  },
  {
    id: 'kindled', name: 'Kindled Court', suit: 'ember',
    text: 'This season, your Ember Kindling burns for 2 Bloom instead of 1.',
    apply(state) { state.mods.emberBurn += 1; },
  },
  {
    id: 'deeproots', name: 'Deep Roots', suit: 'tide',
    text: 'This season, your Tide Renewal restores 2 Bloom instead of 1.',
    apply(state) { state.mods.tideHeal += 1; },
  },
  {
    id: 'tithe', name: 'Generous Tithe', suit: 'thorn',
    text: 'This season, your Thorn Tithe gathers +4 bonus points instead of +2.',
    apply(state) { state.mods.thornBonus += 2; },
  },
  {
    id: 'galesigil', name: 'Gale Sigil', suit: 'gale',
    text: "The Gardener's hand lies face-up before you for the whole season.",
    apply(state) { state.mods.revealAllSeason = true; },
  },
  {
    id: 'favour', name: "Sovereign's Favour", suit: 'gale',
    text: 'Begin the season with 8 points already in your ledger.',
    apply(state) { state.you.points += 8; },
  },
  {
    id: 'ironbark', name: 'Iron Bark', suit: 'ember',
    text: 'When the season ends, you wither for 3 less Bloom (never below 0).',
    apply(state) { state.mods.witherShield += 3; },
  },
  {
    id: 'firstlight', name: 'First Light', suit: 'tide',
    text: 'You lead the first trick of the season, whatever the year intended.',
    apply(state) { state.mods.youLeadFirst = true; },
  },
];

/* ------------------------------------------------------------------ */
/* Hand-drawn SVG emblems. Each suit gets a distinct creature-sign:    */
/* a flame-fox for Ember, a thorn-rose for Thorn, a swirling swift     */
/* for Gale and a cresting wave-serpent for Tide.                      */
/* ------------------------------------------------------------------ */

const EMBLEMS = {
  ember: (c, soft) => `
    <path d="M50 6 C58 24 76 34 76 56 C76 76 64 90 50 90 C36 90 24 76 24 56 C24 44 30 36 36 28 C37 38 41 43 46 46 C44 32 46 18 50 6 Z"
      fill="${c}" stroke="${soft}" stroke-width="2.5"/>
    <path d="M50 40 C55 50 63 55 63 66 C63 78 57 84 50 84 C43 84 37 78 37 66 C37 58 41 53 45 48 C46 54 48 57 51 59 C50 52 50 46 50 40 Z"
      fill="#ffb03a"/>
    <circle cx="50" cy="70" r="5" fill="#fff3d6"/>`,
  thorn: (c, soft) => `
    <path d="M50 92 C50 70 50 56 50 44" stroke="${c}" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M50 72 C38 72 28 64 26 50 C40 52 48 60 50 72 Z" fill="${c}"/>
    <path d="M50 80 C62 80 72 72 74 58 C60 60 52 68 50 80 Z" fill="${soft}"/>
    <path d="M50 66 L40 58 L50 60 Z M50 84 L60 76 L50 78 Z" fill="${c}"/>
    <g fill="${c}">
      <path d="M50 8 C60 16 62 28 54 36 C58 24 56 15 50 8 Z"/>
      <path d="M74 22 C72 34 63 42 53 40 C63 36 70 30 74 22 Z"/>
      <path d="M26 22 C28 34 37 42 47 40 C37 36 30 30 26 22 Z"/>
      <path d="M68 44 C58 50 46 50 36 44 C44 38 60 38 68 44 Z" fill="${soft}"/>
    </g>
    <circle cx="50" cy="30" r="9" fill="${soft}"/>
    <path d="M44 30 a6 6 0 1 1 12 0 a4 4 0 1 0 -8 0" fill="none" stroke="${c}" stroke-width="2.4"/>`,
  gale: (c, soft) => `
    <path d="M14 34 C34 20 62 20 76 34 C86 44 82 58 70 60 C60 62 54 54 58 46 C61 40 68 40 70 45"
      fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round"/>
    <path d="M10 58 C28 46 52 45 64 54 C73 61 70 73 60 74 C52 75 47 68 51 62"
      fill="none" stroke="${soft}" stroke-width="5" stroke-linecap="round"/>
    <path d="M20 80 C34 71 52 70 62 76" fill="none" stroke="${c}" stroke-width="4.5" stroke-linecap="round" opacity=".75"/>
    <path d="M78 16 l4 9 9 1 -7 6 2 9 -8 -5 -8 5 2 -9 -7 -6 9 -1 Z" fill="${soft}"/>`,
  tide: (c, soft) => `
    <path d="M8 62 C20 50 32 50 44 62 C56 74 68 74 80 62 C86 56 92 54 96 56 L96 74 C84 86 72 86 60 74 C48 62 36 62 24 74 C18 80 12 82 8 80 Z"
      fill="${c}" opacity=".9"/>
    <path d="M8 84 C20 74 32 74 44 84 C56 94 68 94 80 84 C86 79 92 78 96 79 L96 92 L8 92 Z" fill="${soft}" opacity=".8"/>
    <path d="M62 10 C76 20 82 36 74 50 C70 42 64 38 56 38 C64 32 66 20 62 10 Z" fill="${c}"/>
    <path d="M30 22 C42 16 54 20 58 30 C48 28 38 30 30 38 C28 32 28 27 30 22 Z" fill="${soft}"/>
    <circle cx="66" cy="30" r="3.4" fill="#eaf7ff"/>
    <circle cx="26" cy="52" r="3" fill="${soft}"/><circle cx="40" cy="44" r="2.2" fill="${soft}"/>`,
};

export function suitEmblem(suitId, { mono = false } = {}) {
  const suit = SUITS[suitId];
  const main = mono ? 'currentColor' : suit.colour;
  const soft = mono ? 'currentColor' : suit.soft;
  return `<svg viewBox="0 0 100 100" role="img" aria-label="${suit.name}">${EMBLEMS[suitId](main, soft)}</svg>`;
}

/** The four-suit court seal used on card backs, the table and the title. */
export function courtSeal() {
  const petals = SUIT_ORDER.map((id, i) => {
    const angle = i * 90;
    const suit = SUITS[id];
    return `<g transform="rotate(${angle} 50 50)">
      <path d="M50 50 C42 34 44 16 50 6 C56 16 58 34 50 50 Z" fill="${suit.colour}" opacity=".92"/>
      <circle cx="50" cy="22" r="4" fill="${suit.soft}"/>
    </g>`;
  }).join('');
  return `<svg viewBox="0 0 100 100" role="img" aria-label="Seal of the Four Seasons">
    <circle cx="50" cy="50" r="47" fill="none" stroke="#d9b45b" stroke-width="2.4"/>
    <circle cx="50" cy="50" r="40" fill="none" stroke="#d9b45b" stroke-width="1.2" opacity=".65"/>
    ${petals}
    <circle cx="50" cy="50" r="9" fill="#f2d98c" stroke="#9a7f3e" stroke-width="1.6"/>
    <circle cx="50" cy="50" r="3.6" fill="#173a2c"/>
  </svg>`;
}

/** Portrait medallions: the Hollow Gardener and the Young Sovereign, drawn as SVG. */
export function portrait(who) {
  if (who === 'gardener') {
    return `<svg viewBox="0 0 100 124" role="img" aria-label="The Hollow Gardener">
      <rect width="100" height="124" fill="#1a2b22"/>
      <circle cx="50" cy="46" r="34" fill="#24382c"/>
      <path d="M18 124 C22 92 36 80 50 80 C64 80 78 92 82 124 Z" fill="#2e4636"/>
      <path d="M34 84 L50 108 L66 84 L60 124 L40 124 Z" fill="#1c2f24"/>
      <ellipse cx="50" cy="48" rx="19" ry="24" fill="#d9c9a3"/>
      <path d="M28 44 C26 22 40 12 50 12 C60 12 74 22 72 44 C66 32 58 28 50 28 C42 28 34 32 28 44 Z" fill="#3c5a44"/>
      <path d="M24 40 C34 30 66 30 76 40 L80 48 C64 40 36 40 20 48 Z" fill="#52755c"/>
      <circle cx="42" cy="50" r="3.2" fill="#141c16"/><circle cx="58" cy="50" r="3.2" fill="#141c16"/>
      <circle cx="42" cy="50" r="1.2" fill="#ffb03a"/><circle cx="58" cy="50" r="1.2" fill="#ffb03a"/>
      <path d="M40 66 C46 62 54 62 60 66" stroke="#6b5a3e" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <path d="M50 12 C52 4 58 0 64 0 C63 7 58 12 50 12 Z" fill="#5da85f"/>
      <path d="M30 96 l14 10 M70 96 L56 106" stroke="#d9b45b" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="29" cy="95" r="4.6" fill="none" stroke="#d9b45b" stroke-width="2.4"/>
      <circle cx="71" cy="95" r="4.6" fill="none" stroke="#d9b45b" stroke-width="2.4"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 100 124" role="img" aria-label="The Young Sovereign">
    <rect width="100" height="124" fill="#2b2118"/>
    <circle cx="50" cy="46" r="34" fill="#3d2f1e"/>
    <path d="M16 124 C20 92 35 79 50 79 C65 79 80 92 84 124 Z" fill="#7a3b2e"/>
    <path d="M36 82 L50 104 L64 82 L62 124 L38 124 Z" fill="#f0dfba"/>
    <ellipse cx="50" cy="49" rx="18" ry="23" fill="#eec39a"/>
    <path d="M31 46 C30 26 40 18 50 18 C60 18 70 26 69 46 C64 34 58 30 50 30 C42 30 36 34 31 46 Z" fill="#4a2c1c"/>
    <path d="M34 26 L40 12 L47 22 L50 9 L53 22 L60 12 L66 26 C58 21 42 21 34 26 Z" fill="#d9b45b" stroke="#9a7f3e" stroke-width="1.4"/>
    <circle cx="50" cy="19" r="3" fill="#e4572e"/>
    <circle cx="43" cy="51" r="2.8" fill="#241a12"/><circle cx="57" cy="51" r="2.8" fill="#241a12"/>
    <path d="M43 65 C47 69 53 69 57 65" stroke="#8a4b32" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <circle cx="50" cy="96" r="6" fill="#d9b45b" stroke="#9a7f3e" stroke-width="1.6"/>
    <path d="M50 91 C53 95 53 98 50 101 C47 98 47 95 50 91 Z" fill="#e4572e"/>
  </svg>`;
}
