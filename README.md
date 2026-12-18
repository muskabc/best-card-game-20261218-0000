# Seasonfall Court

[![make.fun competition](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/c/best-card-game-20261218-0000)
[![make.fun rank](https://make.fun/badge/best-card-game-20261218-0000/muskabc/best-card-game-20261218-0000/rank.svg)](https://make.fun/c/best-card-game-20261218-0000)
[![make.fun reward](https://make.fun/badge/best-card-game-20261218-0000/muskabc/best-card-game-20261218-0000/reward.svg)](https://make.fun/c/best-card-game-20261218-0000)

An original elemental trick-taking card game, built for the
[make.fun "Make the best card game" bounty](https://make.fun/c/best-card-game-20261218-0000).
The Hollow Gardener has pruned the Court of Seasons into silence. Challenge him trick by
trick through **Spring, Summer, Autumn and Winter** — master the elemental cycle, wield
each suit's power, choose a blessing every season, and wither his Bloom to nothing before
the year turns against you.

![Seasonfall Court title screen](screenshots/1-title.jpg)
![A Summer trick in progress, the Gardener's hand revealed](screenshots/2-table.jpg)

## How to play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and visit
http://localhost:8080). The game is static files only: no build step, no network
requests, no external assets. Mouse or keyboard — click a glowing card, press `1`–`7`,
or use `←`/`→` + `Enter`. `H` rules, `P` pause, `M` sound, `R` restart.

### The duel

- Four seasons, seven tricks each. Both duelists hold 7 cards from a 48-card court deck:
  four suits (**Ember, Thorn, Gale, Tide**), ranks **1 (Seed)** to **12 (Sovereign)**,
  with Herald (10) and Warden (11) completing each court.
- Each season crowns a trump suit: Spring → Thorn, Summer → Ember, Autumn → Gale,
  Winter → Tide.
- The leader plays any card; the follower **must follow suit** if they can. Strength is
  rank, **+7 for trump**, and **+4** if your suit overcomes the led suit in the elemental
  cycle (**Ember burns Thorn snags Gale scatters Tide quenches Ember**). Ties go to the
  leader. The trick winner banks both ranks as points and leads next.
- **Suit powers** fire for the winning card: Ember *Kindling* burns the loser for
  1 Bloom, Thorn *Tithe* gathers +2 bonus points, Gale *Second Sight* reveals the
  Gardener's hand, Tide *Renewal* restores 1 Bloom.
- At each season's end the lower scorer **withers**: Bloom loss is the point gap divided
  by five, rounded up. Before each season the Court offers you one of three **blessings**
  (Heartwood, Kindled Court, Gale Sigil, Iron Bark, …).
- Win by reducing the Gardener's Bloom (life, starting at 24) to 0, or by holding more
  Bloom when Winter ends. Lose the same way.
- The Gardener is no pushover: drowsy in Spring, he counts fallen cards, remembers your
  void suits and prices every trick by Winter.

## What's inside

| Path | What it is |
| --- | --- |
| `game/index.html`, `game/style.css` | The table: a fixed 1280×800 court, scaled to any desktop window |
| `game/src/cards.js` | The deck, seasons, blessings, and the hand-drawn SVG suit emblems/portraits |
| `game/src/game.js` | DOM-free match rules and state (tricks, powers, withering, seasons) |
| `game/src/ai.js` | The Hollow Gardener's mind — trick pricing, card counting, void tracking |
| `game/src/render.js` | Cards, panels, overlays, floaters and the petal shower |
| `game/src/audio.js` | A synthesized WebAudio court orchestra (no audio files) |
| `game/src/main.js` | Boot, input, match choreography, and the `?shot=` screenshot scenes |
| `main.ts` | make.fun hand-in: copies `game/` + `screenshots/` to `/output`, writes `dossier.json` |
| `vendor/makefun-game.ts` | The kit's dossier library, copied unchanged |
| `serve.ts` | Zero-dependency local server for play-testing |
| `screenshots/` | Title, table, victory and defeat — real renders of the game's own code |

Screenshot scenes are staged through the game's own rules (`?shot=title|play|win|loss&seed=7`,
listed in `shots.json`), the same pattern the kit starter uses.

## Handing in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

Requires Node 22.18+ for `main.ts`/`serve.ts`; the game itself needs only a browser.

## License

MIT — see [LICENSE](LICENSE).
