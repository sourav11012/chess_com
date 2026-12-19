const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Chess } = require("chess.js");
const { classifyMove, isSacrifice } = require("../src/engine/classifyMove");
const score = scoreCp => ({ scoreCp, mate: null, depth: 16 });

test("best and forced moves are recognized without classifying search noise as a mistake", () => {
  assert.equal(classifyMove({ ...score(30), bestMove: "e2e4" }, score(20), "e2e4", 20).category, "best");
  assert.equal(classifyMove(score(0), score(0), "a1a2", 1).category, "forced");
});

test("evaluation-loss boundaries classify alternatives and clamp search noise", () => {
  for (const [loss, expected] of [[-10, "excellent"], [25, "excellent"], [26, "good"], [75, "good"], [76, "inaccuracy"], [150, "inaccuracy"], [151, "mistake"], [300, "mistake"], [301, "blunder"]]) {
    const rating = classifyMove(score(100), score(100 - loss), "d2d4", 20);
    assert.equal(rating.category, expected, `loss ${loss}`);
    assert.equal(rating.lossCp, Math.max(0, loss));
  }
});

test("mate transitions distinguish missing a mate, allowing mate, and already losing", () => {
  const mate = number => ({ mate: number, scoreCp: null, depth: 12 });
  assert.equal(classifyMove(mate(2), score(400), "a2a3", 10).category, "mistake");
  assert.equal(classifyMove(mate(2), score(-100), "a2a3", 10).category, "blunder");
  assert.equal(classifyMove(score(20), mate(-1), "a2a3", 10).category, "blunder");
  assert.equal(classifyMove(mate(-4), mate(-2), "a2a3", 10).category, "good");
  assert.equal(classifyMove(mate(3), mate(2), "a2a3", 10).category, "excellent");
  assert.equal(classifyMove(score(20), mate(-1), "a2a3", 10).lossCp, null);
});

test("incomplete and shallow evaluations are left unrated", () => {
  assert.equal(classifyMove({ ...score(100), depth: 3 }, score(0), "a2a3", 20).category, "unrated");
  assert.equal(classifyMove(score(100), { ...score(0), scoreCp: null }, "a2a3", 20).category, "unrated");
});

test("great moves preserve a meaningful result when the next-best move cannot", () => {
  const rate = (top, second, depth = 16) => classifyMove({ ...score(top), bestMove: "e2e4", depth, lines: [score(top), { ...score(second), depth }] }, score(top), "e2e4", 20).category;
  assert.equal(rate(200, 20), "great");
  assert.equal(rate(0, -200), "great");
  assert.equal(rate(200, 100), "best", "Other winning continuations do not deserve special recognition");
  assert.equal(rate(-300, -600), "best", "A less bad move in a losing position is not great");
  assert.equal(rate(500, 20, 8), "best", "A shallow comparison cannot establish a crucial move");
  const mate = { depth: 16, scoreCp: null, mate: 3, bestMove: "e2e4" };
  assert.equal(classifyMove({ ...mate, lines: [mate, { ...score(0), mate: 5, scoreCp: null }] }, mate, "e2e4", 20).category, "best");
  assert.equal(classifyMove({ ...mate, lines: [mate, score(0)] }, mate, "e2e4", 20).category, "great");
  assert.equal(classifyMove({ ...mate, lines: [mate, score(-200)] }, mate, "e2e4", 1).category, "forced");
});

const opera = "1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8#";

test("a verified Opera Game queen sacrifice is brilliant and outranks great", () => {
  const chess = new Chess(); chess.loadPgn(opera);
  const moves = chess.history({ verbose: true });
  const queenSacrifice = moves.find(move => move.san === "Qb8+");
  const pvLine = moves.slice(moves.indexOf(queenSacrifice)).map(move => `${move.from}${move.to}`);
  const uci = pvLine[0];
  const best = { depth: 18, mate: 2, scoreCp: null, bestMove: uci, lines: [{ depth: 18, mate: 2, scoreCp: null }, score(-200)] };
  const played = { ...best, pvLine };
  assert.equal(isSacrifice(queenSacrifice.before, uci, pvLine), true);
  assert.equal(classifyMove(best, played, uci, 20, queenSacrifice.before).category, "brilliant");
  assert.equal(classifyMove(best, { ...played, depth: 12 }, uci, 20, queenSacrifice.before).category, "great", "An unverified sacrifice keeps its ordinary rating");
  assert.equal(classifyMove(best, { ...played, mate: -2 }, uci, 20, queenSacrifice.before).category, "blunder", "A deeper search disproving a sacrifice must override its earlier best-move status");
  assert.equal(isSacrifice(queenSacrifice.before, uci, [uci, "a1a8", pvLine[2]]), false);
  const mirror = square => `${"hgfedcba"["abcdefgh".indexOf(square[0])]}${9 - Number(square[1])}`;
  const [board, , , , halfmove, fullmove] = queenSacrifice.before.split(" ");
  const mirroredBoard = board.split("/").reverse().map(rank => rank.split("").reverse().map(piece => piece === piece.toUpperCase() ? piece.toLowerCase() : piece.toUpperCase()).join("")).join("/");
  const blackFen = `${mirroredBoard} b - - ${halfmove} ${fullmove}`;
  const blackLine = pvLine.map(move => `${mirror(move.slice(0, 2))}${mirror(move.slice(2, 4))}`);
  assert.equal(classifyMove({ ...best, bestMove: blackLine[0] }, { ...played, pvLine: blackLine }, blackLine[0], 20, blackFen).category, "brilliant", "Sacrifice detection uses the mover's perspective for Black too");
});

test("ordinary exchanges, pawn losses, and incomplete continuations are not sacrifices", () => {
  const chess = new Chess(); chess.loadPgn("1. e4 d5 2. exd5 Qxd5 3. Nc3 Qe5+ 4. Be2 *");
  const moves = chess.history({ verbose: true });
  const capture = moves[2];
  const pvLine = moves.slice(2, 5).map(move => `${move.from}${move.to}`);
  assert.equal(isSacrifice(capture.before, pvLine[0], pvLine), false);
  const exchange = new Chess("4k3/8/3p4/4r3/4R3/8/8/4K3 w - - 0 1");
  assert.equal(isSacrifice(exchange.fen(), "e4e5", ["e4e5", "d6e5", "e1d2"]), false);
  assert.equal(isSacrifice(capture.before, pvLine[0], pvLine.slice(0, 2)), false);
});
