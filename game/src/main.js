// Emberfall Duel — game engine, AI opponent, rendering and input.
//
// A complete turn-based card duel in three modules' worth of ideas:
//   cards.js  the 16-card catalogue, four-suit counter cycle, deck building
//   main.js   state machine (title -> battle -> victory/defeat), rules,
//             the Oracle's decision-making, DOM rendering, sound, input
// No assets, no network: card art is inline SVG, sound is WebAudio synth,
// the table is CSS gradients. Randomness is a seeded PRNG (mulberry32), so
// ?seed=N replays the same shuffle; ?shot=title|battle|win|lose jumps
// straight to a staged state for screenshots.

import { SUITS, CARDS, byId, buildDeck } from './cards.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

// ---------- seeded RNG ----------
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = mulberry32(Number(params.get('seed')) || 7);

// ---------- difficulties ----------
const DIFFS = [
  { id: 'story', name: 'Storyteller', note: 'Oracle 26 HP · gentle', aiHp: 26, noise: 7 },
  { id: 'duel', name: 'Duelist', note: 'Oracle 30 HP · fair fight', aiHp: 30, noise: 2.5 },
  { id: 'grand', name: 'Grandmaster', note: 'Oracle 34 HP · ruthless', aiHp: 34, noise: 0 },
];
let diff = DIFFS[1];

// ---------- state ----------
const SHIELD_CAP = 12, HAND_LIMIT = 7;
let S = null; // duel state, created by startDuel()
function duelist(hp, deck) {
  return { hp, maxHp: hp, shield: 0, hand: [], deck, discard: [], energy: 0, maxEnergy: 3 };
}
function startDuel() {
  if (!SHOT) rng = mulberry32((Date.now() % 2147483647) || 1);
  S = {
    screen: 'battle', round: 1, turn: 'player', busy: false, selected: -1,
    chainSuit: null, chainCount: 0,
    stance: { player: 'ember', ai: 'grove' },
    lastPlayed: null, log: [],
    stats: { played: 0, damage: 0, biggest: 0, chains: 0 },
    player: duelist(30, buildDeck(rng, 1000)),
    ai: duelist(diff.aiHp, buildDeck(rng, 2000)),
  };
  draw(S.player, 5); draw(S.ai, 5);
  beginTurn('player', true);
  log(`The duel begins. The Oracle opens in a ${SUITS[S.stance.ai].name} stance — Ember counters it.`);
  $('title-screen').hidden = true;
  $('end-screen').hidden = true;
  render();
}
const maxEnergyFor = (round) => Math.min(6, 3 + Math.floor((round - 1) / 2));
function beginTurn(side, first = false) {
  const d = S[side];
  S.turn = side; S.chainSuit = null; S.chainCount = 0; S.selected = -1;
  d.maxEnergy = maxEnergyFor(S.round);
  d.energy = d.maxEnergy;
  if (!first) draw(d, 2);
}
function draw(d, n) {
  for (let i = 0; i < n && d.hand.length < HAND_LIMIT; i++) {
    if (!d.deck.length) { // reshuffle the discard pile, seeded like everything
      d.deck = d.discard; d.discard = [];
      for (let k = d.deck.length - 1; k > 0; k--) {
        const j = Math.floor(rng() * (k + 1));
        [d.deck[k], d.deck[j]] = [d.deck[j], d.deck[k]];
      }
    }
    if (d.deck.length) d.hand.push(d.deck.pop());
  }
}
function log(msg) { S.log.unshift(msg); S.log = S.log.slice(0, 9); }

// ---------- rules ----------
const DAMAGING = new Set(['strike', 'pierce', 'drain']);
const chainBonus = (def) => (S.chainSuit === def.suit ? S.chainCount : 0);
const hasAdvantage = (side, def) =>
  DAMAGING.has(def.kind) && SUITS[def.suit].beats === S.stance[side === 'player' ? 'ai' : 'player'];

function playCard(side, index) {
  const me = S[side], foe = S[side === 'player' ? 'ai' : 'player'];
  const inst = me.hand[index], def = byId[inst.id];
  if (!def || def.cost > me.energy) return false;
  me.energy -= def.cost;
  me.hand.splice(index, 1);
  me.discard.push(inst);
  const bonus = chainBonus(def);
  S.chainSuit = def.suit; S.chainCount = bonus + 1;
  if (bonus > 0 && side === 'player') S.stats.chains++;
  const adv = hasAdvantage(side, def) ? 2 : 0;
  S.stance[side] = def.suit;
  S.lastPlayed = { id: def.id, side };
  const power = def.power + bonus;
  const who = side === 'player' ? 'You play' : 'Oracle plays';
  const tags = [bonus ? `chain +${bonus}` : '', adv ? 'ADVANTAGE +2' : ''].filter(Boolean).join(', ');
  let result = '';

  const dealDamage = (amount, pierce) => {
    let left = amount, blocked = 0;
    if (!pierce && foe.shield > 0) { blocked = Math.min(foe.shield, left); foe.shield -= blocked; left -= blocked; }
    foe.hp = Math.max(0, foe.hp - left);
    if (side === 'player') { S.stats.damage += amount; S.stats.biggest = Math.max(S.stats.biggest, amount); }
    floatText(side === 'player' ? 'ai' : 'player', `-${amount}`, '#ff8a70');
    shake(side === 'player' ? 'panel-ai' : 'panel-player');
    return blocked ? `${amount} damage (${blocked} blocked)` : `${amount} damage`;
  };
  const gainShield = (n) => { const g = Math.min(SHIELD_CAP - me.shield, n); me.shield += g; return `+${g} Shield`; };
  const heal = (n) => { const g = Math.min(me.maxHp - me.hp, n); me.hp += g;
    if (g) floatText(side, `+${g} HP`, '#7be495'); return `heal ${g}`; };

  switch (def.kind) {
    case 'strike': result = dealDamage(power + adv, false); break;
    case 'pierce': result = dealDamage(power + adv, true) + ' through Shield'; break;
    case 'drain': result = `${dealDamage(power + adv, false)}, ${heal(Math.ceil(power / 2))}`; break;
    case 'guard': result = gainShield(power); break;
    case 'mend': result = heal(power); break;
    case 'draw': { const before = me.hand.length; draw(me, power); result = `draw ${me.hand.length - before}`; break; }
    case 'surge': me.energy += power; result = `+${power} Energy`; break;
  }
  if (def.bonusShield) result += `, ${gainShield(def.bonusShield)}`;
  if (def.bonusDraw) { const b = me.hand.length; draw(me, def.bonusDraw); result += `, draw ${me.hand.length - b}`; }
  if (side === 'player') S.stats.played++;
  log(`${who} ${def.name}${tags ? ` (${tags})` : ''} — ${result}.`);
  sound(def.kind);
  render(true);
  if (foe.hp <= 0) endDuel(side === 'player');
  return true;
}

function endDuel(playerWon) {
  S.screen = 'end'; S.busy = false;
  $('end-title').textContent = playerWon ? 'VICTORY' : 'DEFEAT';
  $('end-title').className = playerWon ? 'win' : 'lose';
  $('end-sub').textContent = playerWon
    ? `The Ashen Oracle bows to you, ${diff.name} of the Emberfall table.`
    : 'The Oracle gathers the embers. Shuffle up and duel again.';
  $('end-stats').innerHTML = [
    [S.round, 'Rounds'], [S.stats.played, 'Cards played'],
    [S.stats.damage, 'Damage dealt'], [S.stats.biggest, 'Biggest hit'],
    [S.stats.chains, 'Chain cards'],
  ].map(([n, label]) => `<div><b>${n}</b><span>${label}</span></div>`).join('');
  $('end-screen').hidden = false;
  sound(playerWon ? 'win' : 'lose');
  render();
}

// ---------- the Oracle's brain ----------
// Scores every playable card on damage (with chain + advantage), lethality,
// healing need, shield value, card draw and energy tempo, minus cost.
// Difficulty is judgement noise: Storyteller blunders, Grandmaster is exact
// and also values setting up next-card chains.
function aiScore(def) {
  const me = S.ai, foe = S.player;
  if (def.cost > me.energy) return -Infinity;
  const bonus = chainBonus(def), adv = hasAdvantage('ai', def) ? 2 : 0;
  const power = def.power + bonus;
  let score = -def.cost * 0.7 + bonus * 1.6;
  if (DAMAGING.has(def.kind)) {
    const dmg = power + adv;
    score += dmg * 2.1 + adv * 1.2;
    const through = def.kind === 'pierce' ? dmg : Math.max(0, dmg - foe.shield);
    if (through >= foe.hp) score += 100; // take the kill
    if (def.kind === 'drain') score += Math.min(me.maxHp - me.hp, Math.ceil(power / 2)) * 1.8;
  }
  if (def.kind === 'guard' || def.bonusShield) {
    const gain = (def.kind === 'guard' ? power : 0) + (def.bonusShield || 0);
    const need = me.hp <= 12 ? 1.5 : foe.hand.length >= 5 ? 1.0 : 0.55;
    score += Math.min(gain, SHIELD_CAP - me.shield) * need;
  }
  if (def.kind === 'mend') {
    const healed = Math.min(me.maxHp - me.hp, power);
    score += healed * (me.hp <= 12 ? 2.6 : 1.4) - (healed === 0 ? 8 : 0);
  }
  if (def.kind === 'draw' || def.bonusDraw)
    score += ((def.kind === 'draw' ? power : 0) + (def.bonusDraw || 0)) * (me.hand.length <= 3 ? 3.2 : 2.0);
  if (def.kind === 'surge')
    score += me.hand.some((c) => byId[c.id].cost > me.energy - def.cost) ? 5 : 1.5;
  if (diff.id === 'grand' && me.hand.some((c) => byId[c.id].suit === def.suit && byId[c.id].id !== def.id))
    score += 1.2; // keep a chain alive for the next card
  return score + (rng() - 0.5) * diff.noise;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function aiTurn() {
  S.busy = true; render();
  await sleep(750);
  while (S.screen === 'battle') {
    let best = -1, bestScore = 0.4; // pass rather than waste a card
    S.ai.hand.forEach((inst, i) => {
      const s = aiScore(byId[inst.id]);
      if (s > bestScore) { bestScore = s; best = i; }
    });
    if (best < 0) break;
    playCard('ai', best);
    await sleep(820);
  }
  if (S.screen !== 'battle') return;
  S.round++;
  beginTurn('player');
  log(`Round ${S.round} — your turn. Energy ${S.player.energy}.`);
  S.busy = false;
  render();
}

// ---------- rendering ----------
const suitIcon = (suit) =>
  `<svg viewBox="0 0 64 64" aria-hidden="true">${SUITS[suit].icon}</svg>`;
function cardHTML(def, opts = {}) {
  const s = SUITS[def.suit];
  const tag = opts.adv ? '<span class="adv">ADV +2</span>'
    : opts.chain ? `<span class="adv">CHAIN +${opts.chain}</span>` : `<span>PWR ${def.power}</span>`;
  return `<div class="card ${opts.cls || ''}" data-i="${opts.i ?? ''}"
      style="--suit:${s.color};--deep:${s.deep}" role="button" aria-label="${def.name}, cost ${def.cost}, ${def.text}">
    <div class="cost">${def.cost}</div>${opts.key ? `<div class="key">${opts.key}</div>` : ''}
    <h4>${def.name}</h4><div class="art">${suitIcon(def.suit)}</div>
    <div class="kind">${def.kind}</div><p>${def.text}</p>
    <div class="suit"><span>${s.name}</span>${tag}</div></div>`;
}
function panelHTML(side) {
  const d = S[side], isPlayer = side === 'player';
  const pips = Array.from({ length: d.maxEnergy }, (_, i) =>
    `<span class="${i < d.energy ? '' : 'off'}">◆</span>`).join('');
  return `<div class="who"><div class="avatar">${isPlayer ? '♞' : '☾'}</div>
    <div><b>${isPlayer ? 'You' : 'The Ashen Oracle'}</b>
    <small>${isPlayer ? 'Emberfall duelist' : diff.name + ' opponent'}</small></div></div>
    <div class="hpbar"><div class="hpfill" style="width:${(d.hp / d.maxHp) * 100}%"></div>
    <span>HP ${d.hp} / ${d.maxHp}</span></div>
    <div class="stats"><span>🛡 Shield <b>${d.shield}</b></span>
    <span>Energy <span class="pips">${pips}</span> <b>${d.energy}/${d.maxEnergy}</b></span></div>`;
}
function stanceHTML(side, label) {
  const suit = S.stance[side], s = SUITS[suit];
  return `<div class="stance"><div class="orb" style="background:radial-gradient(circle at 50% 75%, ${s.color}, ${s.deep} 80%)">
    ${suitIcon(suit)}</div><small>${label}<br>${s.name} stance</small></div>`;
}
function render(popLast = false) {
  if (!S) return;
  $('panel-ai').innerHTML = panelHTML('ai');
  $('panel-player').innerHTML = panelHTML('player');
  $('panel-ai').classList.toggle('turn-glow', S.turn === 'ai' && S.screen === 'battle');
  $('panel-player').classList.toggle('turn-glow', S.turn === 'player' && S.screen === 'battle');
  $('hand-ai').innerHTML = S.ai.hand.map(() => '<div class="back">✦</div>').join('');
  const myTurn = S.turn === 'player' && !S.busy && S.screen === 'battle';
  $('hand-player').innerHTML = S.player.hand.map((inst, i) => {
    const def = byId[inst.id];
    return cardHTML(def, {
      i, key: i + 1, adv: hasAdvantage('player', def), chain: chainBonus(def),
      cls: `${def.cost > S.player.energy || !myTurn ? 'unplayable' : ''} ${S.selected === i ? 'selected' : ''}`,
    });
  }).join('');
  $('centre').innerHTML =
    stanceHTML('ai', 'Oracle') +
    `<div id="vs">vs<small>ROUND ${S.round}</small></div>` +
    stanceHTML('player', 'You');
  $('last-played').innerHTML = S.lastPlayed ? cardHTML(byId[S.lastPlayed.id]) : '';
  if (popLast && S.lastPlayed) { $('last-played').classList.remove('pop'); void $('last-played').offsetWidth; $('last-played').classList.add('pop'); }
  $('banner').textContent = S.screen !== 'battle' ? ''
    : S.turn === 'player' ? `Your turn — counter the ${SUITS[S.stance.ai].name} stance`
    : 'The Oracle is thinking…';
  const combo = $('combo');
  if (S.chainCount >= 2 && S.screen === 'battle') {
    combo.hidden = false;
    combo.textContent = `🔥 ${SUITS[S.chainSuit].name.toUpperCase()} CHAIN ×${S.chainCount} — next ${SUITS[S.chainSuit].name} card +${S.chainCount}`;
  } else combo.hidden = true;
  $('log-lines').innerHTML = S.log.slice(0, 8).map((l) => `<div>${l}</div>`).join('');
  $('deck-info').innerHTML =
    `Deck <b>${S.player.deck.length}</b> · Discard <b>${S.player.discard.length}</b> | Oracle deck <b>${S.ai.deck.length}</b> · hand <b>${S.ai.hand.length}</b>`;
  $('end-turn').disabled = !myTurn;
  $('status').textContent = `Round ${S.round}. You ${S.player.hp} HP, Oracle ${S.ai.hp} HP.`;
}
function floatText(side, text, color) {
  const el = document.createElement('div');
  el.className = 'float'; el.textContent = text; el.style.color = color;
  el.style.left = '120px'; el.style.top = side === 'ai' ? '96px' : '318px';
  $('stage').appendChild(el);
  setTimeout(() => el.remove(), 1200);
}
function shake(id) { const el = $(id); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }

// ---------- sound: tiny WebAudio synth, no audio files ----------
let audio = null, muted = false;
function sound(kind) {
  if (muted || SHOT) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const notes = { strike: [220, 110], pierce: [330, 90], drain: [262, 196], guard: [392, 392],
      mend: [523, 784], draw: [440, 660], surge: [587, 880], win: [523, 659, 784, 1046], lose: [392, 330, 262, 196] };
    (notes[kind] || [440]).forEach((freq, i) => {
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.type = kind === 'strike' || kind === 'pierce' ? 'sawtooth' : 'sine';
      osc.frequency.value = freq;
      const t = audio.currentTime + i * 0.09;
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain).connect(audio.destination);
      osc.start(t); osc.stop(t + 0.25);
    });
  } catch { /* sound is decoration; never break the duel for it */ }
}

// ---------- input: mouse + keyboard ----------
function tryPlay(i) {
  if (!S || S.screen !== 'battle' || S.turn !== 'player' || S.busy) return;
  if (playCard('player', i)) S.selected = -1;
  render();
}
$('hand-player').addEventListener('click', (e) => {
  const card = e.target.closest('.card');
  if (card) tryPlay(Number(card.dataset.i));
});
$('end-turn').addEventListener('click', endPlayerTurn);
function endPlayerTurn() {
  if (!S || S.screen !== 'battle' || S.turn !== 'player' || S.busy) return;
  log('You end your turn.');
  beginTurn('ai');
  render();
  aiTurn();
}
$('start-btn').addEventListener('click', startDuel);
$('again-btn').addEventListener('click', startDuel);
$('menu-btn').addEventListener('click', () => {
  $('end-screen').hidden = true; $('title-screen').hidden = false;
});
addEventListener('keydown', (e) => {
  if (e.key === 'm' || e.key === 'M') { muted = !muted; return; }
  if (!$('title-screen').hidden && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); startDuel(); return; }
  if (!S) return;
  if (e.key === 'r' || e.key === 'R') { startDuel(); return; }
  if (S.screen !== 'battle' || S.turn !== 'player' || S.busy) return;
  const n = Number(e.key);
  if (n >= 1 && n <= S.player.hand.length) { S.selected = n - 1; render(); }
  else if (e.key === 'Enter' && S.selected >= 0) tryPlay(S.selected);
  else if (e.key === 'ArrowRight') { S.selected = Math.min(S.player.hand.length - 1, S.selected + 1); render(); }
  else if (e.key === 'ArrowLeft') { S.selected = Math.max(0, S.selected - 1); render(); }
  else if (e.key === ' ') { e.preventDefault(); endPlayerTurn(); }
});

// ---------- title screen dressing ----------
$('cycle').innerHTML = ['ember', 'grove', 'gale', 'tide', 'ember'].map((suit, i) =>
  `${i ? '<span class="arrow">beats →</span>' : ''}<span class="chip" style="background:${SUITS[suit].color}">${SUITS[suit].name}</span>`
).join('');
$('diffs').innerHTML = DIFFS.map((d, i) =>
  `<button data-i="${i}" class="${d === diff ? 'on' : ''}">${d.name}<small>${d.note}</small></button>`).join('');
$('diffs').addEventListener('click', (e) => {
  const btn = e.target.closest('button'); if (!btn) return;
  diff = DIFFS[Number(btn.dataset.i)];
  [...$('diffs').children].forEach((b, i) => b.classList.toggle('on', DIFFS[i] === diff));
});
// drifting embers over the table (pure CSS animation, seeded placement)
for (let i = 0; i < 22; i++) {
  const el = document.createElement('div');
  el.className = 'ember';
  const size = 3 + rng() * 6;
  el.style.cssText = `left:${180 + rng() * 920}px;top:${300 + rng() * 150}px;width:${size}px;height:${size}px;` +
    `animation-duration:${4 + rng() * 6}s;animation-delay:${-rng() * 8}s`;
  $('stage').appendChild(el);
}
// scale the fixed stage to any window
function fit() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 480);
  $('stage').style.transform = `scale(${scale})`;
}
addEventListener('resize', fit); fit();

// ---------- staged states for screenshots (?shot=…) ----------
// Same render path as real play; only the state is arranged: a mid-duel
// table with a live chain and an advantage on offer, then both endings.
function stagedBattle() {
  startDuel();
  S.round = 5;
  Object.assign(S.player, { hp: 23, shield: 5, energy: 4, maxEnergy: 5 });
  Object.assign(S.ai, { hp: 17, shield: 3, energy: 2, maxEnergy: 5 });
  const hand = (ids, base) => ids.map((id, i) => ({ uid: base + i, id }));
  S.player.hand = hand(['cinder-jab', 'riptide', 'barkwall', 'zephyr-cut', 'skyfall', 'moonwell'], 5000);
  S.ai.hand = hand(['thorn-lash', 'mist-veil', 'undertow', 'kindle', 'tailwind'], 6000);
  S.player.deck = S.player.deck.slice(0, 14); S.player.discard = hand(['kindle', 'ashen-aegis'], 7000);
  S.ai.deck = S.ai.deck.slice(0, 13);
  S.stance = { player: 'ember', ai: 'grove' };
  S.chainSuit = 'ember'; S.chainCount = 2; S.selected = 0;
  S.lastPlayed = { id: 'ashen-aegis', side: 'player' };
  S.log = [
    'You play Ashen Aegis (chain +1) — +6 Shield.',
    'You play Kindle — draw 1.',
    'Oracle plays Thorn Lash — 3 damage, +2 Shield.',
    'Oracle plays Barkwall — +9 Shield.',
    'Round 5 — your turn. Energy 5.',
    'You play Riptide (ADVANTAGE +2) — 8 damage.',
  ];
  render();
}
if (SHOT) {
  document.body.classList.add('no-anim');
  if (SHOT === 'battle') stagedBattle();
  else if (SHOT === 'win' || SHOT === 'lose') {
    stagedBattle();
    if (SHOT === 'win') { S.ai.hp = 0; S.ai.shield = 0; } else { S.player.hp = 0; S.player.shield = 0; }
    S.stats = { played: 14, damage: 41, biggest: 12, chains: 5 };
    S.round = 7;
    endDuel(SHOT === 'win');
  }
  // shot=title: the title screen over a fresh table
  else { startDuel(); $('title-screen').hidden = false; }
}
