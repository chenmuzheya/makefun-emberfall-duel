# makefun-emberfall-duel

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/chenmuzheya/makefun-emberfall-duel/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/chenmuzheya/makefun-emberfall-duel/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

Emberfall Duel is a complete original card game that plays offline in a desktop browser from static files (game/index.html, keyboard and mouse, no network requests). Four suits cycle Ember > Grove > Gale > Tide > Ember: the last card played sets the table stance, and striking with the countering suit deals +2 ADVANTAGE damage. Same-suit plays build a Chain (+1, +2, ...), energy refills and grows each turn (3 to 6), and 16 original cards (strike/guard/trick/finisher per suit) cover shield, heal, draw, lifesteal, pierce and energy gain. The AI opponent, the Ashen Oracle, evaluates lethal, advantage, chains, heal timing, shield value and card efficiency before each play, across three difficulties. Title screen with rules, full battle table with both hands, HP, shield, energy and log, and victory/defeat screens with match statistics. main.ts hands the game in: it copies game/ and screenshots/ to /output and writes dossier.json with the kit's buildDossier.

The stance orb in the middle of the table makes every play a counter-pick: you are not just spending energy, you are choosing which suit your opponent gets to punish next — and chains reward setting up cheap cards before the finisher.

## Run it

```sh
node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=8t912238&utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
