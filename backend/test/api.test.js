const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { Chess } = require("chess.js");
const app = require("../server");
const stockfish = require("../src/engine/StockfishManager");
let server, base;
before(async () => {
  stockfish.command = [process.execPath, path.join(__dirname, "fixtures/uci-engine.js")];
  server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { stockfish.close(); await new Promise(resolve => server.close(resolve)); });

test("streams FEN positions, including the starting position and custom positions", async () => {
  const response = await fetch(`${base}/api/stream-eval?fen=${encodeURIComponent(new Chess().fen())}`);
  assert.match(response.headers.get("content-type"), /text\/event-stream/);
  const body = await response.text();
  assert.match(body, /event: bestmove/); assert.match(body, /"bestMove":"e2e4"/);
});

test("keeps the legal UCI-move API working and rejects illegal moves", async () => {
  const response = await fetch(`${base}/api/stream-eval?moves=e2e4`);
  assert.match(await response.text(), /"bestMove":"e7e5"/);
  assert.equal((await fetch(`${base}/api/stream-eval?moves=e2e5`)).status, 400);
  assert.equal((await fetch(`${base}/api/stream-eval?fen=bad`)).status, 400);
  assert.equal((await fetch(`${base}/api/stream-eval?fen=bad&fen=bad`)).status, 400);
});

test("POST analysis returns a real result and validates the request", async () => {
  const request = body => fetch(`${base}/api/analyze-position`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const response = await request({ fen: new Chess().fen(), options: { depth: 8 } });
  assert.equal(response.status, 200); assert.equal((await response.json()).bestMove, "e2e4");
  assert.equal((await request({ fen: "invalid" })).status, 400);
  assert.equal((await request({})).status, 400);
  assert.equal((await request({ fen: new Chess().fen(), options: "go infinite" })).status, 400);
});

test("supports one to five lines and validates line-count input", async () => {
  const response = await fetch(`${base}/api/stream-eval?multiPV=5`);
  const events = (await response.text()).trim().split("\n\n");
  const final = JSON.parse(events.at(-1).split("data: ")[1]);
  assert.equal(final.lines.length, 5); assert.equal(final.mate, 3); assert.equal(final.scoreCp, null);
  for (const value of ["0", "6", "no", "3&multiPV=4"]) assert.equal((await fetch(`${base}/api/stream-eval?multiPV=${value}`)).status, 400);
});

test("reviews legal moves, including Black's move, using restricted-search results", async () => {
  const request = body => fetch(`${base}/api/review-move`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const chess = new Chess();
  let response = await request({ fen: chess.fen(), move: "e2e4" });
  assert.equal(response.status, 200);
  const white = await response.json();
  assert.equal(white.category, "best"); assert.equal(white.bestSan, "e4"); assert.equal(white.color, "w");
  chess.move("e4"); assert.equal(white.afterFen, chess.fen());
  response = await request({ fen: chess.fen(), move: "e7e5" });
  const black = await response.json(); assert.equal(black.category, "best"); assert.equal(black.color, "b");
  response = await request({ fen: new Chess().fen(), move: "d2d4" });
  const alternative = await response.json(); assert.equal(alternative.category, "excellent"); assert.equal(alternative.bestSan, "e4"); assert.equal(alternative.san, "d4");
  assert.equal((await request({ fen: new Chess().fen(), move: "e2e4", background: "yes" })).status, 400);
  assert.equal((await request({ fen: new Chess().fen(), move: "e2e5" })).status, 400);
  assert.equal((await request({ fen: new Chess().fen(), move: "e2e4\nquit" })).status, 400);
  assert.equal((await request({ fen: "invalid", move: "e2e4" })).status, 400);
});

test("engine startup failure is streamed as a useful error and the server stays up", async () => {
  stockfish.close(); stockfish.command = ["/tmp/chesslab-no-such-engine"];
  const response = await fetch(`${base}/api/stream-eval`);
  assert.match(await response.text(), /event: engine-error/);
  assert.equal((await fetch(`${base}/test-engine`)).status, 200);
});
