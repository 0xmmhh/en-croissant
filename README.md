<br />
<div align="center">
  <img width="104" height="104" src="./public/logo-mono.png" alt="En Croissant fork logo">

<h3 align="center">En Croissant — Personal Redesigned Fork</h3>

  <p align="center">
    <strong>personal redesigned build by 0xmmhh (Maciej Hawrot)</strong>
    <br />
    Based on <a href="https://github.com/franciscoBSalgueiro/en-croissant"><strong>En Croissant</strong></a> by <a href="https://github.com/franciscoBSalgueiro"><strong>Francisco B. Salgueiro</strong></a>
    <br /><br />
    <a href="https://github.com/0xmmhh/en-croissant">Fork repository</a>
    ·
    <a href="https://github.com/franciscoBSalgueiro/en-croissant">Original repository</a>
    ·
    <a href="https://www.encroissant.org/docs">Original documentation</a>
  </p>
</div>

> **About this fork:** This is an independent, personal modification and UI redesign of En Croissant (based on upstream `v0.16.2`). It is not affiliated with or endorsed by the original author. All rights and credit for the original chess toolkit go to [Francisco B. Salgueiro](https://github.com/franciscoBSalgueiro) and the upstream contributors.

## What's different in this fork

### Local games: Live analysis & move grading
- **Live analysis panel in local games** with three switchable sources:
  - **Stockfish** — incremental live engine analysis on a single persistent process (depth 12, lines, WDL, board arrows and eval bar).
  - **Database** — live opening statistics from a local database (defaults to your local/reference database such as *Lumbra's Gigabase*) or Lichess explorers. The openings table is **read-only**, so clicking moves never mutates the live game tree, and Stockfish stays off in this mode.
  - **Auto** — shows database statistics while a position has enough games and automatically falls back to Stockfish below a configurable minimum-game threshold (default 50). Waits for database queries to finish before deciding, so Stockfish is not started prematurely.
- **Move quality indicators for human moves:**
  - With full Stockfish live analysis on, grades are computed from its analysis (depth 12).
  - When Live analysis is off, a **lightweight background Stockfish (depth 8)** grades moves incrementally in one shared process — and only when at most one Stockfish process would run. Can be toggled on/off both from the icon rail in `Moves` and in **Settings → Live analysis**, where the grader depth is configurable (4–20).
  - Against a bot, **only human moves** receive grade badges (on the board square and next to moves in notation); bot moves are not graded.

### Cleaner local game layout (`BoardGame`)
- **Single right-hand panel (`Details`)** with `Moves` as the default view — the duplicate bottom-right move list is removed in play tabs.
- **Left icon rail** inside `Moves`: standard board controls (snapshot, take back, magnifier `Analyze game`, clear drawings, flip board), plus:
  - **`Info`** icon — toggles the classic `GameInfo` panel (players, Elo, result, event, date, site) without hiding the icon rail.
  - **Grader toggle** icon — enables/disables background move grading on the fly.
  - **`Engine Logs`** icon — moved from the bottom button row into this rail; opens logs inside `Details` with a close button.
- **Bottom actions adapted to game state:**
  - **While playing:** `Resign` + `Live analysis`.
    - **`Resign` uses hold-to-confirm (800 ms)** with a thin progress bar on the bottom edge and a `Hold to resign` label shown already on hover (sticky hint after an early click). Single clicks never resign accidentally. Hover uses a subtle red wash accent. (`Abort` for engine-vs-engine matches stays a normal click.)
    - **`Live analysis`** at the bottom is a direct on/off switch for Stockfish live analysis (opens the panel and starts Stockfish immediately; becomes `Stop live` while active). Stockfish live keeps its board arrows and eval bar when switching back to the `Moves` tab.
  - **After game over (resignation, etc.):**
    - **`New Game`** is a prominent white (`filled`) button that resets cleanly to setup.
    - **`Analyze game`** (with magnifier icon) replaces `Live analysis` and opens the **classic analysis view** (`Analysis / Database / Annotate / Info` with `Moves` panel below), preserving the played game.
    - `Live analysis` is unavailable after game over (neither in the bottom bar nor in the top tabs) and Stockfish live stops.
- **`Analyze game` magnifier** in the icon rail still switches to the full analysis tab on demand, without adding a confusing middle button next to `Resign`.

### Classic analysis view improvements
- **`New Game` button below move navigation (`Moves` panel, full width, white):** opens a **new `Play Chess` tab** so you can start another game while keeping your current analysis open in its original tab.
- **Opening book clarity:** labels and hints explain that `.pgn` / `.epd` books pre-play one random game mainline at game start (ply limit applies only to Polyglot `.bin` books), with translated labels and Polish descriptions. Includes Rust unit tests for PGN opening book loading and pre-play.

### Settings, appearance, language & privacy
- **Live analysis settings tab** in Settings: default live source (`Stockfish` / `Database` / `Auto`), background move grading toggle, background grader depth and `Auto` minimum-games threshold.
- **Aligned Settings controls** (fixed 200 px selects and right-aligned control column, including Repertoire settings); clearer labels (`Minimum relevant games` instead of misleading `Repertoire Depth`, corrected `LAN (Long Algebraic Notation)` label, notation persistence key fixed).
- **Left indicator vertical tabs** restored (`Engines / Report / Logs` and `Stats / Games / Options` — thin left accent line instead of pill backgrounds).
- **Monochrome fork logo** in the sidebar, a slightly taller native macOS title bar (~40 pt, without overlay chrome), an **Info** tab at the end of Settings with full fork credits and links, and `Based on En Croissant v...` in the footer.
- **Privacy by default:** anonymous telemetry is **disabled by default** — PostHog is not even initialized unless you explicitly enable telemetry in Settings.
- **Default language: English (US)** (`en-US`).

### Faster local game startup
- Parallel engine prewarming and startup improvements for local games (biggest gains with multiple Maia bots: two-bot game start measured ~47% faster in benchmarks).
- Submitted separately to upstream as PR [#1218](https://github.com/franciscoBSalgueiro/en-croissant/pull/1218) (game startup optimizations without preloading).

### UI consistency E2E test
- Repeatable end-to-end browser test (`scripts/e2e-local-game.mjs`) that runs the app against a mocked Tauri bridge in headless Chromium via raw CDP (no Playwright or extra npm packages required — auto-detects Brave, Chrome or Chromium).
- Verifies 41 assertions across setup, playing, Live analysis toggling, `Resign` hover/hold behavior, game-over layout, resetting to a new game, opening classic analysis with moves preserved, opening a new `Play Chess` tab from analysis without losing analysis, vertical tab styling, divider order, default `en-US` language and default-off telemetry.

```bash
node scripts/e2e-local-game.mjs
```

## Building from source (this fork)

Follow the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your platform and install [pnpm](https://pnpm.io/installation).

```bash
git clone https://github.com/0xmmhh/en-croissant.git
cd en-croissant
pnpm install
pnpm build
```

The built binary is in `src-tauri/target/release` (macOS app bundle is in `src-tauri/target/release/bundle/macos` when building with `--bundles app`).

For a local unsigned macOS `.app` bundle without updater signing keys:

```bash
pnpm tauri build --bundles app --config '{"bundle":{"createUpdaterArtifacts":false}}'
```

Unit tests and type checking:

```bash
pnpm exec tsc --noEmit
pnpm test
cargo test --release --manifest-path src-tauri/Cargo.toml
```

## Upstream project and features

Original **En Croissant** — *The Ultimate Chess Toolkit* by [Francisco B. Salgueiro](https://github.com/franciscoBSalgueiro):

- Store and analyze your games from [lichess.org](https://lichess.org) and [chess.com](https://chess.com)
- Multi-engine analysis (supports all UCI engines)
- Prepare a repertoire and train it with spaced repetition
- Simple engine and database installation and management
- Create, manage and search databases containing millions of games with advanced filtering and fast position search

Upstream links: [Website](https://www.encroissant.org) · [Docs](https://www.encroissant.org/docs) · [Discord](https://discord.gg/tdYzfDbSSW) · [Support the original developer](https://encroissant.org/support) · [Original README](https://github.com/franciscoBSalgueiro/en-croissant/blob/master/README.md)

## License

This fork is distributed under the same **GPL-3.0** license as upstream En Croissant. Some bundled chess piece sets are distributed under separate licenses. Copyright for original code belongs to Francisco B. Salgueiro and upstream contributors; fork modifications by Maciej Hawrot (`0xmmhh`).
