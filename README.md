# Chess Lab

A personal chess studio for reviewing your Chess.com games and practicing better moves with Stockfish.

## Run locally

Use Node.js 22 and pnpm 10.
In one terminal, start the analysis server:

```sh
cd backend
npm ci
npm start
```

In another terminal, start the app:

```sh
cd frontend
pnpm install --frozen-lockfile
pnpm start
```

Open http://localhost:3001.
The analysis API runs on port 3000.
The included native Stockfish binary works on Apple Silicon Macs.
For another platform, or if that binary is missing, install the portable engine after installing backend dependencies:

```sh
cd backend
npm run setup-engine
npm run test-engine
```

The portable Stockfish package takes priority over the bundled native binary.
You can also point to an existing native engine with `STOCKFISH_PATH=/absolute/path/to/stockfish npm start`.
Engine setup needs internet access; reviewing PGN files does not.

## Import and review

- Dark mode is on by default.
  Use the sun/moon button next to **Import game** to switch themes; the app remembers your choice.
- Click **Import game**, choose **JoJuGaMa** or **shubhamidekar** to load games, or enter another Chess.com username and click **Find games**.
  Your last successfully searched username is remembered in this browser, including after a refresh.
  Choose a month and a completed game to import.
  This uses Chess.com's public API, with no password or API key.
- Alternatively, export a PGN from your [Chess.com game archive](https://www.chess.com/games/archive), then upload the file or paste its text into **PGN file or text**.
  Files can contain multiple standard chess games, up to 2 MB.
- Click a move or use Left/Right, Home, and End to navigate.
  The engine evaluates the position currently shown on the board, including custom starting positions.
- Read the suggested move and continuation in normal chess notation, show its arrow, or play it on the board.
  Positive scores favor White; negative scores favor Black.
  The **Lines** selector shows one to five ranked continuations, with three by default.
  Each continuation has its own evaluation and search depth.
  Use its arrow button to play its first move as a variation.
- Click or drag pieces to try a variation.
  **Return to game** restores the imported moves.
  Pawn promotion lets you choose a queen, rook, bishop, or knight.
- Right-click and drag between squares to draw an arrow.
  On touch screens or with a keyboard, enable **Draw arrows**, then tap or select two squares, or drag between them.
  Drawing the same arrow again removes it.
  **Clear arrows** removes all annotations, and moving to a new position clears them automatically.
- Switch to **Practice** after analysis finishes.
  Moves and evaluation stay hidden while you try to find Stockfish's top choice.
  Retry a legal alternative, reveal the answer, or return to analysis.

The last imported game is saved in this browser's local storage.
Trying variations does not overwrite its PGN.
**Download original PGN** exports the imported game.
**New board** clears the saved game and starts free analysis.
The Opera Game is included as a working demo.

## Move ratings and game review

Moves are rated when you visit them.
**Review game** analyzes every move and fills the move badges, White/Black counts, and clickable evaluation graph.
You can stop a review and resume it later without repeating completed ratings.
The move review card explains the rating and lets you return to the position before the move.
Ratings stay hidden during Practice.

The engine compares the top two continuations from the same position and player's perspective.
It reuses completed analysis and only runs a separate restricted search when the played move is outside those continuations.
These are Stockfish estimates, using these rules:

| Rating | Rule |
| --- | --- |
| Brilliant | A near-best, non-losing material sacrifice confirmed by a deeper search |
| Great | The crucial best move when the next-best alternative gives up a meaningful result |
| Best | Matches Stockfish's first choice |
| Excellent | Up to 0.25 pawns lost |
| Good | Up to 0.75 pawns lost |
| Inaccuracy | Up to 1.50 pawns lost |
| Mistake | Up to 3.00 pawns lost |
| Blunder | More than 3.00 pawns lost |
| Forced | The only legal move |

Forced-mate transitions are handled separately, and shallow or incomplete searches remain **Unrated**.
Retry an unrated move to let the engine search it again.
The graph displays evaluations after the played moves, capped at eight pawns in either direction.
Completed searches are cached in memory, and interactive requests run before pending whole-game review work.
Best-move suggestions appear while the engine is still searching and may change before analysis finishes.
Brilliant detection currently requires the opponent to accept a sacrifice on the next reply, with a material deficit still present after the player's response.
Delayed sacrifices may keep an ordinary rating.
Reviews evaluate positions independently and do not account for earlier repetition or clock pressure.
Whole-game review can take a few minutes depending on game length and hardware.

Chess.com's exact Brilliant, Great, and accuracy rules are not reproduced.
Book labels need an opening database and are not included.

Sound effects use freely reusable CC0 chess recordings for moves, captures, check, and game end.
The sound button beside the theme button remembers whether sounds are enabled.
Imports and fresh boards stay silent, and audio starts after a user interaction.
Recording credits and license links are in [frontend/public/sounds/SOURCES.md](frontend/public/sounds/SOURCES.md).

Practice currently checks Stockfish's first choice, so another equally strong move may ask you to try again.
Chess.com imports support completed standard chess games, excluding Chess960 and other variants.

## Checks

```sh
cd frontend
CI=true pnpm test --watchAll=false --runInBand
pnpm build
```

```sh
cd backend
npm test
npm run test-engine
```

The backend tests use a deterministic UCI fixture to test parsing, cancellation, restart, validation, and streaming.
`test-engine` separately verifies the actual Stockfish installation using Fool's Mate.

## Docker

`docker compose up --build` starts both services on the same ports.
The backend image installs portable Stockfish, so it also works on Linux.
Downloads are required when building the images.

To use a different API host, copy `frontend/.env.example` to `frontend/.env` and change `REACT_APP_API_URL`.
Restart the frontend after changing its environment.
