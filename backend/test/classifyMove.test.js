const { test } = require("node:test");
const assert = require("node:assert/strict");
const { classifyMove } = require("../src/engine/classifyMove");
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
