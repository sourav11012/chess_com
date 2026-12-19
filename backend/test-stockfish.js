const assert = require("node:assert/strict");
const stockfish = require("./src/engine/StockfishManager");
const { Chess } = require("chess.js");
const { classifyMove } = require("./src/engine/classifyMove");

(async () => {
  try {
    const initial = await stockfish.analyze(new Chess().fen(), { multiPV: 3, depth: 12, timeLimitMs: 1000 });
    assert.equal(initial.lines.length, 3, "Stockfish should return three ranked continuations");
    assert.ok(initial.lines.every(line => line.depth === initial.depth), "Continuations should have matching depths");
    assert.equal(initial.lines[0].pvLine[0], initial.bestMove);
    console.log(`MultiPV works: ${initial.lines.map(line => line.pvLine[0]).join(", ")}`);
    const chess = new Chess();
    chess.move("f3"); chess.move("e5");
    const best = await stockfish.analyze(chess.fen(), { depth: 12, timeLimitMs: 1000 });
    const played = await stockfish.analyze(chess.fen(), { depth: 12, timeLimitMs: 1000, searchMoves: ["g2g4"] });
    assert.equal(classifyMove(best, played, "g2g4", chess.moves().length).category, "blunder", "g4 should be a blunder because it allows Fool's Mate");
    console.log("Move review works: g4 allows forced mate and is classified as a blunder.");
    chess.move("g4");
    const result = await stockfish.analyze(chess.fen(), { depth: 12, timeLimitMs: 2000 });
    assert.equal(result.bestMove, "d8h4", "Stockfish should find Qh4# in Fool's Mate");
    assert.ok(result.depth > 0, "Stockfish should return a searched depth");
    console.log(`Stockfish works: ${result.bestMove} (Qh4#), depth ${result.depth}`);
    const opera = new Chess();
    opera.loadPgn("1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8#");
    const sacrifice = opera.history({ verbose: true }).find(move => move.san === "Qb8+");
    const comparison = await stockfish.analyze(sacrifice.before, { multiPV: 2, depth: 16, timeLimitMs: 1200 });
    const verified = await stockfish.analyze(sacrifice.before, { searchMoves: ["b3b8"], depth: 20, timeLimitMs: 1800 });
    assert.equal(classifyMove(comparison, verified, "b3b8", new Chess(sacrifice.before).moves().length, sacrifice.before).category, "brilliant", "The Opera Game queen sacrifice should earn brilliant after deeper verification");
    console.log("Brilliant review works: Qb8+ sacrifices the queen and forces mate.");
  } catch (error) { console.error(error.message); process.exitCode = 1; }
  finally { stockfish.close(); }
})();
