const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { Chess } = require("chess.js");
const { StockfishManager } = require("../src/engine/StockfishManager");
const command = [process.execPath, path.join(__dirname, "fixtures/uci-engine.js")];

test("parses complete UCI lines, resets centipawn scores on mate, and returns the final move", async t => {
  const engine = new StockfishManager(command); t.after(() => engine.close());
  const updates = [];
  const result = await engine.analyze(new Chess().fen(), {}, data => updates.push(data));
  assert.equal(result.bestMove, "e2e4"); assert.equal(result.depth, 2);
  assert.equal(result.scoreCp, null); assert.equal(result.mate, 3);
  assert.deepEqual(result.pvLine, ["e2e4"]); assert.equal(updates.length, 2);
});

test("serializes positions and aborting an old search does not stop the next one", async t => {
  const engine = new StockfishManager(command); t.after(() => engine.close());
  const chess = new Chess();
  const controller = new AbortController();
  const first = engine.analyze(chess.fen(), {}, () => controller.abort(), controller.signal);
  chess.move("e4");
  const second = engine.analyze(chess.fen());
  await assert.rejects(first, /cancelled/);
  assert.equal((await second).bestMove, "e7e5");
  assert.equal(engine.isAnalyzing, false);
});

test("a dead engine rejects promptly and can be restarted", async t => {
  const engine = new StockfishManager(command); t.after(() => engine.close());
  await assert.rejects(engine.analyze(new Chess().fen().replace(/1$/, "999")), /unexpectedly/);
  assert.equal((await engine.analyze(new Chess().fen())).bestMove, "e2e4");
});

test("missing engine files produce an actionable error instead of crashing the server", async t => {
  const engine = new StockfishManager(["/tmp/chesslab-no-such-engine"]); t.after(() => engine.close());
  await assert.rejects(engine.analyze(new Chess().fen()), /setup-engine/);
});

test("MultiPV returns ranked lines at a shared completed depth and keeps rank one as the evaluation", async t => {
  const engine = new StockfishManager(command); t.after(() => engine.close());
  const updates = [];
  const result = await engine.analyze(new Chess().fen(), { multiPV: 3 }, data => updates.push(data));
  assert.equal(result.lines.length, 3);
  assert.deepEqual(result.lines.map(line => line.rank), [1, 2, 3]);
  assert.ok(result.lines.every(line => line.depth === 2));
  assert.equal(result.depth, 2); assert.equal(result.scoreCp, null); assert.equal(result.mate, 3);
  assert.deepEqual(result.lines.map(line => line.pvLine[0]), ["e2e4", "d2d4", "g1f3"]);
  assert.equal(updates.length, 2, "partial depth-three lines should not replace completed depth-two lines");
});

test("restricted searches honor a legal move and MultiPV resets between searches", async t => {
  const engine = new StockfishManager(command); t.after(() => engine.close());
  await engine.analyze(new Chess().fen(), { multiPV: 3 });
  const result = await engine.analyze(new Chess().fen(), { searchMoves: ["d2d4"], multiPV: 1 });
  assert.equal(result.bestMove, "d2d4"); assert.equal(result.lines.length, 1);
  await assert.rejects(engine.analyze(new Chess().fen(), { searchMoves: ["d2d4\nquit"] }), /legal moves/);
  assert.equal((await engine.analyze(new Chess().fen())).bestMove, "e2e4");
});
