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

test("completed searches are reused, including deeper results with more lines", async t => {
  const engine = new StockfishManager(command); t.after(() => engine.close());
  let searches = 0;
  const search = engine.search.bind(engine);
  engine.search = (...args) => { searches++; return search(...args); };
  const fen = new Chess().fen();
  const first = await engine.analyze(fen, { multiPV: 3, depth: 1 });
  const updates = [];
  assert.deepEqual(await engine.analyze(fen, { multiPV: 3, depth: 1 }, result => updates.push(result)), first);
  const smaller = await engine.analyze(fen, { multiPV: 2, depth: 1 });
  assert.equal(smaller.lines.length, 2);
  assert.equal(searches, 1); assert.equal(updates.length, 1);
  await engine.analyze(fen, { depth: 1, searchMoves: ["d2d4"] });
  assert.equal(searches, 2, "Restricted searches cannot reuse an unrestricted best-move score");
  const controller = new AbortController(); controller.abort();
  await assert.rejects(engine.analyze(fen, { multiPV: 3, depth: 1 }, undefined, controller.signal), /cancelled/);
});

test("interactive positions run before pending background reviews", async t => {
  const engine = new StockfishManager(command); t.after(() => engine.close());
  const positions = [1, 2, 3].map(index => new Chess().fen().replace(/1$/, String(index)));
  const order = [];
  const search = engine.search.bind(engine);
  engine.search = (fen, ...args) => { order.push(fen); return search(fen, ...args); };
  let started;
  const ready = new Promise(resolve => { started = resolve; });
  const active = engine.analyze(positions[0], {}, started);
  await ready;
  const background = engine.analyze(positions[1], { priority: -1 });
  const interactive = engine.analyze(positions[2], { priority: 1 });
  await Promise.all([active, background, interactive]);
  assert.deepEqual(order, [positions[0], positions[2], positions[1]]);
});

test("cancelling a queued position removes it without searching or blocking later work", async t => {
  const engine = new StockfishManager(command); t.after(() => engine.close());
  const positions = [1, 2, 3].map(index => new Chess().fen().replace(/1$/, String(index)));
  const searched = [];
  const search = engine.search.bind(engine);
  engine.search = (fen, ...args) => { searched.push(fen); return search(fen, ...args); };
  let started;
  const ready = new Promise(resolve => { started = resolve; });
  const active = engine.analyze(positions[0], {}, started);
  await ready;
  const controller = new AbortController();
  const cancelled = engine.analyze(positions[1], {}, undefined, controller.signal);
  const rejection = assert.rejects(cancelled, /cancelled/);
  controller.abort();
  await rejection;
  await Promise.all([active, engine.analyze(positions[2])]);
  assert.deepEqual(searched, [positions[0], positions[2]]);
});
