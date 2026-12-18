// Emberfall Duel — card catalogue and deck building.
//
// Design: four suits in a counter cycle (Ember > Grove > Gale > Tide > Ember).
// Every duelist projects a "stance" — the suit of the last card they played.
// A damaging card whose suit counters the foe's stance deals +2 (ADVANTAGE),
// so reading the stance and timing your suit matters as much as raw power.
// Playing several cards of one suit in a turn builds a CHAIN: the 2nd card of
// the suit gains +1 to its main number, the 3rd +2, and so on. Cheap cards
// therefore set up expensive finishers, and mixed hands force real choices
// between chaining, countering, defending and drawing.
//
// Each suit has four archetypes (strike / guard / trick / finisher) with its
// own flavour: Ember burns and pierces, Tide heals and draws, Grove armours
// and drains, Gale is cheap, fast and refills energy.

export const SUITS = {
  ember: { name: 'Ember', color: '#ff7a45', deep: '#7a2410', beats: 'grove',
    icon: '<path d="M32 4c3 12-10 16-10 27a10 10 0 0 0 20 0c0-5-3-8-5-11 6 3 9 9 9 15a14 14 0 1 1-28 0C18 20 29 15 32 4z"/>' },
  tide: { name: 'Tide', color: '#38b6ff', deep: '#0d3d63', beats: 'ember',
    icon: '<path d="M32 4c8 13 16 21 16 32a16 16 0 1 1-32 0c0-11 8-19 16-32z"/>' },
  grove: { name: 'Grove', color: '#5fd068', deep: '#174d22', beats: 'gale',
    icon: '<path d="M52 8C30 10 14 24 12 46c0 4 1 7 2 10 2-14 12-26 26-32C28 32 19 44 16 56c3 1 6 1 9 0C43 52 53 34 52 8z"/>' },
  gale: { name: 'Gale', color: '#c9a7ff', deep: '#3d2566', beats: 'tide',
    icon: '<path d="M8 24h30a8 8 0 1 0-8-8" fill="none" stroke-width="6" stroke-linecap="round"/><path d="M4 38h38a8 8 0 1 1-8 8" fill="none" stroke-width="6" stroke-linecap="round"/>' },
};

// kind: strike (damage) · pierce (damage through shield) · guard (shield)
//       mend (heal) · drain (damage + heal) · draw · surge (energy + draw)
// `power` is the headline number the chain/advantage bonuses add to.
export const CARDS = [
  // ---- Ember: aggression, piercing finishers ----
  { id: 'cinder-jab',    suit: 'ember', name: 'Cinder Jab',    cost: 1, kind: 'strike', power: 4, text: 'Deal 4 damage.' },
  { id: 'ashen-aegis',   suit: 'ember', name: 'Ashen Aegis',   cost: 1, kind: 'guard',  power: 5, text: 'Gain 5 Shield.' },
  { id: 'kindle',        suit: 'ember', name: 'Kindle',        cost: 0, kind: 'draw',   power: 1, text: 'Draw 1 card.' },
  { id: 'phoenix-arc',   suit: 'ember', name: 'Phoenix Arc',   cost: 4, kind: 'pierce', power: 8, text: 'Deal 8 damage through Shield.' },
  // ---- Tide: sustain and card flow ----
  { id: 'riptide',       suit: 'tide',  name: 'Riptide',       cost: 2, kind: 'strike', power: 6, text: 'Deal 6 damage.' },
  { id: 'moonwell',      suit: 'tide',  name: 'Moonwell',      cost: 2, kind: 'mend',   power: 6, text: 'Heal 6 HP.' },
  { id: 'undertow',      suit: 'tide',  name: 'Undertow',      cost: 1, kind: 'drain',  power: 3, text: 'Deal 3 damage, heal 2.' },
  { id: 'deep-current',  suit: 'tide',  name: 'Deep Current',  cost: 2, kind: 'draw',   power: 2, text: 'Draw 2 cards.' },
  // ---- Grove: armour and attrition ----
  { id: 'thorn-lash',    suit: 'grove', name: 'Thorn Lash',    cost: 1, kind: 'strike', power: 3, text: 'Deal 3 damage, gain 2 Shield.', bonusShield: 2 },
  { id: 'barkwall',      suit: 'grove', name: 'Barkwall',      cost: 2, kind: 'guard',  power: 9, text: 'Gain 9 Shield.' },
  { id: 'sap-drink',     suit: 'grove', name: 'Sap Drink',     cost: 2, kind: 'drain',  power: 4, text: 'Deal 4 damage, heal 3.' },
  { id: 'elder-oak',     suit: 'grove', name: 'Elder Oak',     cost: 3, kind: 'mend',   power: 5, text: 'Heal 5 HP, gain 4 Shield.', bonusShield: 4 },
  // ---- Gale: tempo, cheap chains, energy ----
  { id: 'zephyr-cut',    suit: 'gale',  name: 'Zephyr Cut',    cost: 0, kind: 'strike', power: 2, text: 'Deal 2 damage.' },
  { id: 'mist-veil',     suit: 'gale',  name: 'Mist Veil',     cost: 1, kind: 'guard',  power: 4, text: 'Gain 4 Shield, draw 1.', bonusDraw: 1 },
  { id: 'tailwind',      suit: 'gale',  name: 'Tailwind',      cost: 1, kind: 'surge',  power: 2, text: 'Gain 2 Energy, draw 1.', bonusDraw: 1 },
  { id: 'skyfall',       suit: 'gale',  name: 'Skyfall',       cost: 3, kind: 'strike', power: 8, text: 'Deal 8 damage.' },
];

export const byId = Object.fromEntries(CARDS.map((c) => [c.id, c]));

// A 30-card deck: two copies of every card except the four finishers
// (phoenix-arc, deep-current, elder-oak, skyfall), which appear once —
// so big turns are earned, not guaranteed. Both duelists draw from the
// same pool; the seeded shuffle decides who sees what first.
const FINISHERS = new Set(['phoenix-arc', 'deep-current', 'elder-oak', 'skyfall']);
export function buildDeck(rng, uidStart) {
  const deck = [];
  let uid = uidStart;
  for (const card of CARDS) {
    const copies = FINISHERS.has(card.id) ? 1 : 2;
    for (let i = 0; i < copies; i++) deck.push({ uid: uid++, id: card.id });
  }
  // Fisher–Yates with the seeded RNG: same seed, same duel, every run.
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
