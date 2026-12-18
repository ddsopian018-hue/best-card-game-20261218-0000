# best-card-game-20261218-0000
[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/ddsopian018-hue/best-card-game-20261218-0000/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/ddsopian018-hue/best-card-game-20261218-0000/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

**Lantern Ledger v3 — Open-Ledger Counterplay vs the Three-Phase House.** The House plays **face up**: its whole hand is public and its intent is ringed in red on the felt. Once per turn, playing a card that matches the intent's suit or value (at least its value) **✂ snuffs it unplayed** — your counter cards wear a SNUFFS INTENT ribbon, so every hand asks whether to spend a strong card denying the House's best play or chain it for bonuses instead. You also build your rules as you play: draft 1 of 3 relics at the first lighting and again every third turn (Ember Heart, Tide Ward, Star Lens, Chain Oil, Wick Trimmer, and more), shown as a labeled relic bar. Both sides keep thirty lanterns (life bars under each portrait); four suits (◆ Ember burns, ● Tide shields, ▲ Grove mends and bites, ★ Star draws) chain into Kindle, Stair and Twin combos, tracked by a chain meter that banks each turn's bonuses. As the House weakens it changes the rules: at 20 lanterns **Phase II, The House Raises** (its first burn each turn +2), at 10 **Phase III, The House Collects** (every burn +2, your shield cools to nothing). Balance-checked headlessly (`simulateDuel` in `game/src/duel.js`): a greedy counter-aware policy wins 43.5% over 600 seeds, ~3.4 snuffs a game. Procedural WebAudio, drifting embers, keyboard (1–7, Enter, Space, D; 1–3 picks a relic) and mouse, seeded replays via `?seed=`.

## Run it
```sh
node serve.ts
```
Then open http://localhost:8080 — no build step, no network.
---
<sub>Entered on [make.fun](https://make.fun/?ref=15w4cn26&utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
