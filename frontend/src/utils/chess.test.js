import { parsePgnGames, DEMO_PGN, uciToSan, positionEvaluation } from "./chess";
import { Chess } from "chess.js";

test("imports Chess.com clock comments and multiple complete games", () => {
  const pgn = '[Event "Live Chess"]\n[White "You"]\n[Black "Opponent"]\n[Result "*"]\n\n1. e4 {[%clk 0:04:59]} e5 2. Nf3 Nc6 *';
  const games = parsePgnGames(`\uFEFF${pgn}\r\n\r\n${DEMO_PGN}`);
  expect(games).toHaveLength(2);
  expect(games[0].moves.map(move => move.san)).toEqual(["e4", "e5", "Nf3", "Nc6"]);
  expect(games[1].moves.at(-1).san).toBe("Rd8#");
});

test("preserves an imported custom starting position and underpromotion", () => {
  const fen = "4k3/P7/8/8/8/8/8/4K3 w - - 0 1";
  const game = parsePgnGames(`[Event "Promotion"]\n[SetUp "1"]\n[FEN "${fen}"]\n\n1. a8=N *`)[0];
  expect(game.initialFen).toBe(fen);
  expect(game.moves[0].promotion).toBe("n");
  expect(uciToSan(fen, ["a7a8n"])).toEqual(["a8=N"]);
});

test("rejects invalid, empty, and oversized PGN", () => {
  expect(() => parsePgnGames(" ")).toThrow("Paste a PGN");
  expect(() => parsePgnGames('[Event "Empty"]')).toThrow("no moves");
  expect(() => parsePgnGames("1. e4 e5 2. Qh8 *")).toThrow("invalid moves");
  expect(() => parsePgnGames("x".repeat(2 * 1024 * 1024 + 1))).toThrow("2 MB");
});

test("converts engine continuations into chess notation and stops at invalid moves", () => {
  expect(uciToSan(new Chess().fen(), ["e2e4", "e7e5", "g1f3", "a1a8"])).toEqual(["e4", "e5", "Nf3"]);
  expect(uciToSan(new Chess().fen(), ["(none)"])).toEqual([]);
});

test("evaluates scores and mate from White's perspective, including mate zero", () => {
  expect(positionEvaluation({ scoreCp: 125 }, "b").text).toBe("-1.25");
  expect(positionEvaluation({ mate: -2 }, "b").text).toBe("+M2");
  expect(positionEvaluation({ mate: 0 }, "w").text).toBe("-M0");
  expect(positionEvaluation({ mate: 0 }, "b").percent).toBe(100);
  expect(positionEvaluation(null, "w").text).toBe("...");
});
