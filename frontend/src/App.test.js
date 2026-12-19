/* eslint-disable testing-library/no-unnecessary-act, testing-library/no-render-in-setup -- Direct React DOM tests require act and render during setup. */
import { act } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { Chess } from "chess.js";

class MockEventSource {
  static instances = [];
  constructor(url) { this.url = url; this.events = {}; this.close = jest.fn(); MockEventSource.instances.push(this); }
  addEventListener(name, listener) { this.events[name] = listener; }
  result(bestMove = "e2e4", lines = []) {
    this.onmessage({ data: JSON.stringify({ depth: 18, scoreCp: 25, mate: null, pvLine: [bestMove], lines }) });
    this.events.bestmove({ data: JSON.stringify({ bestMove, pvLine: [bestMove], lines }) });
  }
}
let root, container;
const click = button => act(() => button.click());
const button = text => [...container.querySelectorAll("button")].find(node => node.textContent.includes(text));
const byLabel = text => container.querySelector(`button[aria-label="${text}"]`);
function setValue(element, value) {
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value").set.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const advance = () => act(() => jest.advanceTimersByTime(200));
const finishAnalysis = (move, lines) => act(() => MockEventSource.instances.at(-1).result(move, lines));
function importPgn(pgn) {
  click(button("Import game")); click(button("PGN file or text"));
  setValue(container.querySelector("textarea"), pgn); click(button("Load PGN"));
}

function dragArrow(square, start, end, mouseButton = 2) {
  container.querySelector(".chess-board").getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 400 });
  const from = container.querySelector(`[data-square=${square}]`);
  from.setPointerCapture = jest.fn();
  for (const [type, point] of [["pointerdown", start], ["pointermove", end], ["pointerup", end]]) {
    act(() => from.dispatchEvent(new MouseEvent(type, { bubbles: true, button: mouseButton, clientX: point[0], clientY: point[1] })));
  }
  if (mouseButton === 0) click(from);
}

function mockReviewResponse(options, category = "best") {
  const request = JSON.parse(options.body);
  const chess = new Chess(request.fen);
  const move = chess.move({ from: request.move.slice(0, 2), to: request.move.slice(2, 4), promotion: request.move[4] });
  return { ok: true, json: async () => ({ move: request.move, category, san: move.san, color: move.color, beforeFen: move.before, afterFen: move.after, bestMove: request.move, bestSan: move.san, explanation: "Matches Stockfish’s first choice.", lossCp: 0, bestEvaluation: { depth: 16, scoreCp: 35, mate: null }, playedEvaluation: { depth: 16, scoreCp: 35, mate: null } }) };
}

beforeEach(() => {
  localStorage.clear(); jest.useFakeTimers(); MockEventSource.instances = []; global.EventSource = MockEventSource;
  global.fetch = jest.fn().mockImplementation((url, options) => new Promise((resolve, reject) => {
    options?.signal?.addEventListener("abort", () => reject(new DOMException("Cancelled", "AbortError")));
  }));
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
  act(() => root.render(<App />));
});
afterEach(() => { act(() => root.unmount()); container.remove(); jest.useRealTimers(); delete global.EventSource; delete global.fetch; });

test("renders a usable demo and analyzes the starting position", () => {
  expect(container.querySelector(".workspace-header")).toBeNull();
  expect(container.querySelector(".move-game-title").textContent).toBe("The Opera Game");
  expect(container.querySelector('.analysis-actions [aria-label="Dark mode"]')).not.toBeNull();
  expect(container.querySelector(".analysis-actions .import-trigger").textContent).toContain("Import game");
  expect(container.querySelectorAll("[data-square]")).toHaveLength(64);
  expect(container.textContent).toContain("The Opera Game");
  advance(); expect(MockEventSource.instances[0].url).toContain("?fen=");
  finishAnalysis("e2e4"); expect(container.textContent).toContain("Engine’s best move");
  click(button("Show hint on board")); expect(container.querySelector(".board-arrow")).not.toBeNull();
  click(button("Hide board hint")); expect(container.querySelector(".board-arrow")).toBeNull();
});

test("navigation stays above analysis and board actions are attached to the board", () => {
  const board = container.querySelector(".board-column");
  expect(board.querySelector('[aria-label="Next move"]')).toBeNull();
  const tools = container.querySelector(".analysis-column .board-tools");
  expect(tools.querySelector('[aria-label="Next move"]')).toBe(byLabel("Next move"));
  const actions = board.querySelector(".board-with-eval .board-toolbar");
  expect(actions.contains(button("Flip board"))).toBe(true);
  expect(actions.contains(button("New board"))).toBe(true);
  expect(actions.contains(byLabel("Download original PGN"))).toBe(true);
  expect(tools.querySelector(".board-toolbar")).toBeNull();
  expect(tools.compareDocumentPosition(container.querySelector(".best-panel")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  click(byLabel("Next move"));
  expect(container.querySelector("[data-square=e4] img")).not.toBeNull();
  click(button("Flip board"));
  expect(container.querySelector(".chess-board [data-square]").dataset.square).toBe("h1");
  click(button("New board"));
  expect(container.querySelector("[data-square=e2] img")).not.toBeNull();
  expect(byLabel("Next move").disabled).toBe(true);
});

test("analysis cards scroll in their own area below move navigation", () => {
  const panels = container.querySelector(".analysis-column .analysis-panels");
  expect(panels).not.toBeNull();
  expect(panels.contains(byLabel("Next move"))).toBe(false);
  for (const selector of [".best-panel", ".moves-panel", ".evaluation-panel", ".move-review-panel"]) {
    expect(panels.querySelector(selector)).not.toBeNull();
  }
  click(byLabel("Next move"));
  const event = new KeyboardEvent("keydown", { key: "Home", bubbles: true, cancelable: true });
  act(() => panels.dispatchEvent(event));
  expect(event.defaultPrevented).toBe(false);
  expect(container.querySelector("[data-square=e4] img")).not.toBeNull();
});

test("imports a PGN, navigates with controls and keyboard, and keeps original moves", () => {
  importPgn('[Event "My game"]\n[White "Sourav"]\n[Black "Opponent"]\n\n1. e4 e5 2. Nf3 Nc6 *');
  expect(container.querySelector("dialog")).toBeNull();
  expect(container.textContent).toContain("Sourav");
  click(byLabel("Next move")); expect(container.querySelector("[data-square=e4] img")).not.toBeNull();
  act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
  expect(container.querySelector("[data-square=e5] img")).not.toBeNull();
  expect(container.querySelectorAll(".move-table tbody tr")).toHaveLength(2);
  click(byLabel("First position")); expect(container.querySelector("[data-square=e2] img")).not.toBeNull();
  expect(localStorage.getItem("chesslab.pgn")).toContain("My game");
});

test("invalid PGN explains the problem and preserves the current game", () => {
  importPgn("1. e4 e5 2. Qh8 *");
  expect(container.querySelector("[role=alert]").textContent).toContain("invalid moves");
  expect(container.textContent).toContain("The Opera Game");
  expect(container.querySelector("dialog")).not.toBeNull();
});

test("practice hides answers, allows retry, recognizes the top move, and restores the game", () => {
  importPgn("1. e4 e5 2. Nf3 Nc6 *"); advance(); finishAnalysis("e2e4");
  click([...container.querySelectorAll(".mode-tabs button")][1]);
  expect(container.querySelector(".best-panel")).toBeNull(); expect(container.querySelector(".move-table")).toBeNull();
  click(container.querySelector("[data-square=d2]")); click(container.querySelector("[data-square=d4]"));
  expect(container.textContent).toContain("d4 is legal");
  expect(container.querySelector("[data-square=d2] img")).not.toBeNull();
  click(container.querySelector("[data-square=e2]")); click(container.querySelector("[data-square=e4]"));
  expect(container.textContent).toContain("You found it!");
  click(button("Back to analysis")); expect(container.querySelectorAll(".move-table tbody tr")).toHaveLength(2);
  expect(container.querySelector("[data-square=e2] img")).not.toBeNull();
});

test("changing position closes the previous analysis and clears its best move", () => {
  advance(); const first = MockEventSource.instances.at(-1); finishAnalysis("e2e4");
  click(byLabel("Next move"));
  expect(first.close).toHaveBeenCalled();
  act(() => first.result("e2e4"));
  expect(container.querySelector(".best-move-san")).toBeNull();
  advance(); const second = MockEventSource.instances.at(-1);
  act(() => second.events["engine-error"]({ data: JSON.stringify({ error: "Stockfish is not installed." }) }));
  expect(container.textContent).toContain("Stockfish is not installed.");
  expect(second.close).toHaveBeenCalled();
});

test("streamed suggestions can be shown and played before the final result", () => {
  advance();
  const stream = MockEventSource.instances.at(-1);
  act(() => stream.onmessage({ data: JSON.stringify({ depth: 10, scoreCp: 25, pvLine: ["e2e4", "e7e5"], lines: [{ rank: 1, depth: 10, scoreCp: 25, pvLine: ["e2e4", "e7e5"] }] }) }));
  expect(container.querySelector(".best-move-san").textContent).toBe("e4");
  expect(container.querySelector(".variations-note").textContent).toContain("Early suggestion");
  expect(container.querySelector(".best-move-summary").getAttribute("aria-busy")).toBe("true");
  expect(button("Play move").disabled).toBe(false);
  click(button("Show hint on board"));
  expect(container.querySelector('[aria-label="Best move arrow"]')).not.toBeNull();
  click(button("Play move"));
  expect(container.querySelector("[data-square=e4] img")).not.toBeNull();
  expect(stream.close).toHaveBeenCalled();
  act(() => stream.result("d2d4"));
  expect(container.querySelector(".best-move-san")).toBeNull();
});

test("sound effects can be muted from the analysis toolbar", () => {
  const toggle = byLabel("Sound effects");
  expect(toggle.getAttribute("aria-pressed")).toBe("true");
  click(toggle);
  expect(toggle.getAttribute("aria-pressed")).toBe("false");
  expect(localStorage.getItem("chesslab.sound")).toBe("off");
});

test("revisiting a completed position reuses its analysis and line-count changes still search", () => {
  advance(); finishAnalysis("e2e4");
  click(byLabel("Next move")); advance(); finishAnalysis("e7e5");
  const count = MockEventSource.instances.length;
  click(byLabel("Previous move")); advance();
  expect(MockEventSource.instances).toHaveLength(count);
  expect(container.querySelector(".best-move-san").textContent).toBe("e4");
  expect(container.querySelector(".best-move-summary").getAttribute("aria-busy")).toBe("false");
  const select = container.querySelector('[aria-label="Engine line count"]');
  act(() => { select.value = "2"; select.dispatchEvent(new Event("change", { bubbles: true })); });
  advance();
  expect(MockEventSource.instances).toHaveLength(count + 1);
  expect(MockEventSource.instances.at(-1).url).toContain("multiPV=2");
});

test.each(["great", "brilliant"])("%s ratings reach the move review, board, history, and game counts", async category => {
  global.fetch = jest.fn().mockImplementation(async (url, options) => mockReviewResponse(options, category));
  click(byLabel("Next move"));
  await act(async () => jest.advanceTimersByTime(300));
  expect(container.querySelector(`.move-review-panel .rating-${category}`)).not.toBeNull();
  expect(container.querySelector(`.board-move-rating .rating-${category}`)).not.toBeNull();
  expect(container.querySelector(`.move-table .rating-${category}`)).not.toBeNull();
  expect(container.querySelector(`.graph-point.rating-${category}`)).not.toBeNull();
  expect(container.querySelector(`.review-player-counts .rating-${category}`).parentElement.textContent).toContain("1");
});

test("individual move reviews stay interactive while the game review runs in the background", async () => {
  importPgn("1. e4 e5 2. Nf3 Nc6 *");
  click(button("Review game"));
  expect(JSON.parse(global.fetch.mock.calls[0][1].body).background).toBe(true);
  click(byLabel("Last position"));
  await act(async () => jest.advanceTimersByTime(300));
  const requests = global.fetch.mock.calls.map(([, options]) => JSON.parse(options.body));
  expect(requests.some(request => request.move === "b8c6" && request.background === false)).toBe(true);
  await act(async () => button("Stop review").click());
});

test("both evaluation bars hold their score while a new move is being analyzed", () => {
  advance();
  const first = MockEventSource.instances.at(-1);
  act(() => first.onmessage({ data: JSON.stringify({ depth: 18, scoreCp: 250, mate: null }) }));
  const white = container.querySelector(".horizontal-eval .white-eval").style.width;
  expect(white).not.toBe("50%");
  click(container.querySelector("[data-square=e2]")); click(container.querySelector("[data-square=e4]"));
  expect(container.querySelector("[data-square=e4] img")).not.toBeNull();
  expect(container.querySelector(".horizontal-eval .white-eval").style.width).toBe(white);
  expect(container.querySelector(".vertical-eval .white-eval").style.height).toBe(white);
  expect(container.querySelector(".evaluation-score").textContent).toBe("+2.50");
  expect(container.querySelector(".eval-legend").textContent).toContain("Updating evaluation...");
  expect(container.querySelector(".horizontal-eval").getAttribute("aria-busy")).toBe("true");
  advance();
  act(() => MockEventSource.instances.at(-1).onmessage({ data: JSON.stringify({ depth: 1, pvLine: [] }) }));
  expect(container.querySelector(".horizontal-eval .white-eval").style.width).toBe(white);
  act(() => MockEventSource.instances.at(-1).onmessage({ data: JSON.stringify({ depth: 18, scoreCp: -100, mate: null }) }));
  expect(container.querySelector(".evaluation-score").textContent).toBe("+1.00");
  expect(container.querySelector(".horizontal-eval .white-eval").style.width).toBe(container.querySelector(".vertical-eval .white-eval").style.height);
});

test("moving a piece preserves the engine rows and controls while analysis is pending", () => {
  advance();
  finishAnalysis("e2e4", [
    { rank: 1, scoreCp: 25, depth: 18, pvLine: ["e2e4", "e7e5"] },
    { rank: 2, scoreCp: 15, depth: 18, pvLine: ["d2d4", "d7d5"] },
    { rank: 3, scoreCp: 10, depth: 18, pvLine: ["g1f3", "g8f6"] },
  ]);
  const rows = [...container.querySelectorAll(".engine-variation")];
  const play = button("Play move"), hint = button("Show hint on board");
  click(container.querySelector("[data-square=e2]")); click(container.querySelector("[data-square=e4]"));
  expect(container.querySelector("[data-square=e4] img")).not.toBeNull();
  expect([...container.querySelectorAll(".engine-variation")]).toEqual(rows);
  expect(button("Play move")).toBe(play); expect(play.disabled).toBe(true);
  expect(button("Show hint on board")).toBe(hint); expect(hint.disabled).toBe(true);
  expect(container.querySelector(".engine-variations").getAttribute("aria-busy")).toBe("true");
});

test("move navigation scrolls only within the move list", () => {
  const list = container.querySelector(".move-table");
  list.getBoundingClientRect = () => ({ top: 200, bottom: 447 });
  list.querySelector("thead").getBoundingClientRect = () => ({ height: 25 });
  const move = list.querySelector("tbody button");
  move.getBoundingClientRect = () => ({ top: 460, bottom: 490 });
  move.scrollIntoView = jest.fn();
  click(byLabel("Next move"));
  expect(move.scrollIntoView).not.toHaveBeenCalled();
  expect(list.scrollTop).toBe(43);
  const next = list.querySelectorAll("tbody button")[1];
  next.getBoundingClientRect = () => ({ top: 210, bottom: 240 });
  next.scrollIntoView = jest.fn();
  click(byLabel("Next move"));
  expect(list.scrollTop).toBe(28);
  expect(next.scrollIntoView).not.toHaveBeenCalled();
});

test("the review slots stay mounted through loading, long reviews, and errors", async () => {
  importPgn("1. e4 e5 *");
  const body = container.querySelector(".move-review-body");
  const comparison = body.querySelector(".review-comparison");
  global.fetch = jest.fn().mockImplementation(async (url, options) => {
    const response = mockReviewResponse(options, "good");
    const result = await response.json();
    return { ok: true, json: async () => ({ ...result, lossCp: 31, explanation: "A sound move with a small evaluation loss. ".repeat(10) }) };
  });
  click(byLabel("Next move"));
  expect(container.querySelector(".move-review-body")).toBe(body);
  expect(body.querySelector(".review-comparison")).toBe(comparison);
  expect(body.getAttribute("aria-busy")).toBe("true");
  await act(async () => jest.advanceTimersByTime(300));
  expect(body.textContent).toContain("Evaluation loss: 0.31 pawns");
  expect(body.querySelector(".review-comparison")).toBe(comparison);
  global.fetch.mockRejectedValue(new Error("Offline"));
  click(byLabel("Next move"));
  await act(async () => jest.advanceTimersByTime(300));
  expect(container.querySelector(".move-review-body")).toBe(body);
  expect(body.querySelector(".review-comparison")).toBe(comparison);
  expect(body.querySelector('[role="alert"]')).not.toBeNull();
  expect(button("Retry move review")).toBeDefined();
  expect(body.getAttribute("aria-busy")).toBe("false");
});

test("arrow keys within an engine continuation do not navigate the board", () => {
  advance(); finishAnalysis("e2e4", [{ rank: 1, depth: 18, scoreCp: 25, pvLine: ["e2e4", "e7e5", "g1f3"] }]);
  const line = container.querySelector(".variation-continuation");
  const event = new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true });
  act(() => line.dispatchEvent(event));
  expect(event.defaultPrevented).toBe(false);
  expect(container.querySelector("[data-square=e2] img")).not.toBeNull();
});

test("rapid navigation ignores cancelled scores and the final result updates both bars", () => {
  advance();
  const first = MockEventSource.instances.at(-1);
  act(() => first.onmessage({ data: JSON.stringify({ depth: 18, scoreCp: 250, mate: null }) }));
  click(byLabel("Next move")); advance();
  const second = MockEventSource.instances.at(-1);
  click(byLabel("Next move"));
  act(() => second.onmessage({ data: JSON.stringify({ depth: 18, scoreCp: 900, mate: null }) }));
  expect(container.querySelector(".evaluation-score").textContent).toBe("+2.50");
  expect(container.querySelector(".vertical-eval .white-eval").style.height).toBe("75%");
  advance();
  const third = MockEventSource.instances.at(-1);
  act(() => third.events.bestmove({ data: JSON.stringify({ bestMove: "g1f3", depth: 18, scoreCp: null, mate: 3 }) }));
  expect(container.querySelector(".evaluation-score").textContent).toBe("+M3");
  expect(container.querySelector(".vertical-eval .white-eval").style.height).toBe("100%");
  expect(container.querySelector(".horizontal-eval .white-eval").style.width).toBe("100%");
  expect(container.querySelector(".horizontal-eval").getAttribute("aria-busy")).toBe("false");
});

test("loads public Chess.com archives and imports the selected game", async () => {
  global.fetch = jest.fn().mockImplementation(async url => ({ ok: true, json: async () => url.endsWith("archives") ? { archives: ["https://api.chess.com/pub/player/sourav/games/2025/01"] } : { games: [{ rules: "chess", white: { username: "Sourav", rating: 1200 }, black: { username: "Opponent", rating: 1250 }, pgn: '[Event "Live Chess"]\n[White "Sourav"]\n[Black "Opponent"]\n\n1. e4 e5 *', time_class: "rapid", end_time: 1 }] } }));
  click(button("Import game")); setValue(container.querySelector("#chess-username"), "sourav");
  await act(async () => button("Find games").click());
  expect(container.textContent).toContain("1 games · choose one");
  click(container.querySelector(".import-game"));
  expect(container.querySelector("dialog")).toBeNull();
  expect(container.textContent).toContain("Live Chess");
  expect(container.querySelectorAll(".move-table tbody tr")).toHaveLength(1);
  click(button("Import game"));
  expect(container.querySelector("#chess-username").value).toBe("sourav");
  expect(localStorage.getItem("chesslab.username")).toBe("sourav");
  act(() => root.unmount()); root = createRoot(container); act(() => root.render(<App />));
  click(button("Import game"));
  expect(container.querySelector("#chess-username").value).toBe("sourav");
});

test.each(["JoJuGaMa", "shubhamidekar"])("loads %s's games with one click and remembers the username", async name => {
  const archive = `https://api.chess.com/pub/player/${name.toLowerCase()}/games/2025/01`;
  global.fetch = jest.fn().mockImplementation(async url => ({ ok: true, json: async () => url.endsWith("archives") ? { archives: [archive] } : { games: [{ rules: "chess", white: { username: name }, black: { username: "Opponent" }, pgn: `[White "${name}"]\n[Black "Opponent"]\n\n1. e4 e5 *` }] } }));
  click(button("Import game"));
  expect(container.querySelector("#chess-username").value).toBe("JoJuGaMa");
  expect(button("JoJuGaMa").type).toBe("button");
  expect(button("shubhamidekar").type).toBe("button");
  await act(async () => button(name).click());
  expect(global.fetch).toHaveBeenCalledWith(`${archive.slice(0, -8)}/archives`, expect.any(Object));
  expect(global.fetch).toHaveBeenCalledWith(archive, expect.any(Object));
  expect(button(name).getAttribute("aria-pressed")).toBe("true");
  expect(container.querySelector("#chess-username").value).toBe(name);
  click(container.querySelector(".import-game"));
  click(button("Import game"));
  expect(container.querySelector("#chess-username").value).toBe(name);
});

test("changing usernames clears the previous account's games and a failed search preserves the saved username", async () => {
  global.fetch = jest.fn().mockImplementation(async url => ({ ok: true, json: async () => url.endsWith("archives") ? { archives: ["https://api.chess.com/pub/player/jojugama/games/2025/01"] } : { games: [{ rules: "chess", white: { username: "JoJuGaMa" }, black: { username: "Opponent" }, pgn: "1. e4 e5 *" }] } }));
  click(button("Import game"));
  await act(async () => button("JoJuGaMa").click());
  expect(container.querySelector("#archive-month")).not.toBeNull();
  expect(container.querySelector(".import-game")).not.toBeNull();
  setValue(container.querySelector("#chess-username"), "missing-user");
  expect(container.querySelector("#archive-month")).toBeNull();
  expect(container.querySelector(".import-game")).toBeNull();
  global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 404 });
  await act(async () => button("Find games").click());
  expect(container.querySelector("[role=alert]").textContent).toContain("not found");
  expect(localStorage.getItem("chesslab.username")).toBe("JoJuGaMa");
  click(byLabel("Close import")); click(button("Import game"));
  expect(container.querySelector("#chess-username").value).toBe("JoJuGaMa");
});

test("default username choices and game loading work when browser storage is unavailable", async () => {
  const read = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("Storage unavailable"); });
  const write = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Storage unavailable"); });
  global.fetch = jest.fn().mockImplementation(async url => ({ ok: true, json: async () => url.endsWith("archives") ? { archives: ["https://api.chess.com/pub/player/shubhamidekar/games/2025/01"] } : { games: [] } }));
  try {
    click(button("Import game"));
    expect(container.querySelector("#chess-username").value).toBe("JoJuGaMa");
    await act(async () => button("shubhamidekar").click());
    expect(container.querySelector("#chess-username").value).toBe("shubhamidekar");
    expect(container.querySelector("[role=alert]")).toBeNull();
    expect(container.querySelector("#archive-month")).not.toBeNull();
  } finally { read.mockRestore(); write.mockRestore(); }
});

test("dragging on a flipped board moves to the correct square and suppresses the extra click", () => {
  click(button("Flip board"));
  const board = container.querySelector(".chess-board");
  board.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 400 });
  const from = container.querySelector("[data-square=e2]"); from.setPointerCapture = jest.fn();
  act(() => from.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 175, clientY: 75 })));
  act(() => from.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 175, clientY: 175 })));
  act(() => from.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: 175, clientY: 175 })));
  click(from);
  expect(container.querySelector("[data-square=e4] img")).not.toBeNull();
  expect(container.querySelector("[data-square=e2] img")).toBeNull();
  expect(container.querySelector(".board-square.selected")).toBeNull();
});

test("shows the correct move number for a PGN starting with Black to move", () => {
  importPgn('[Event "Custom position"]\n[SetUp "1"]\n[FEN "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 12"]\n\n12... e5 13. Nf3 *');
  click(byLabel("Next move"));
  expect(container.querySelector(".move-counter").textContent).toContain("Move 12...");
  expect(container.querySelector(".move-table tbody tr").textContent).toContain("12.");
});

test("defaults to dark mode and remembers the user's theme across reloads", () => {
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(byLabel("Dark mode").getAttribute("aria-pressed")).toBe("true");
  click(byLabel("Dark mode"));
  expect(document.documentElement.dataset.theme).toBe("light");
  expect(localStorage.getItem("chesslab.theme")).toBe("light");
  act(() => root.unmount()); root = createRoot(container); act(() => root.render(<App />));
  expect(document.documentElement.dataset.theme).toBe("light");
  click(byLabel("Dark mode"));
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(localStorage.getItem("chesslab.theme")).toBe("dark");
});

test("right-drag draws and toggles an arrow without moving a piece or hiding the engine hint", () => {
  advance(); finishAnalysis("e2e4"); click(button("Show hint on board"));
  dragArrow("e2", [225, 325], [225, 225]);
  const arrow = container.querySelector('[data-annotation="e2e4"]');
  expect(arrow.getAttribute("x1")).toBe("450");
  expect(arrow.getAttribute("y1")).toBe("650");
  expect(arrow.getAttribute("y2")).toBe("450");
  expect(container.querySelector('[aria-label="Best move arrow"]')).not.toBeNull();
  expect(container.querySelector("[data-square=e2] img")).not.toBeNull();
  expect(container.querySelector("[data-square=e4] img")).toBeNull();
  const contextMenu = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 });
  act(() => container.querySelector(".chess-board").dispatchEvent(contextMenu));
  expect(contextMenu.defaultPrevented).toBe(true);
  dragArrow("e2", [225, 325], [225, 225]);
  expect(container.querySelector("[data-annotation]")).toBeNull();
  expect(container.querySelector('[aria-label="Best move arrow"]')).not.toBeNull();
});

test("flipping preserves arrows on their squares and Clear arrows removes them", () => {
  dragArrow("e2", [225, 325], [225, 225]);
  click(button("Flip board"));
  const arrow = container.querySelector('[data-annotation="e2e4"]');
  expect(arrow.getAttribute("x1")).toBe("350");
  expect(arrow.getAttribute("y1")).toBe("150");
  expect(arrow.getAttribute("y2")).toBe("350");
  click(button("Clear arrows"));
  expect(container.querySelector("[data-annotation]")).toBeNull();
  expect(container.querySelector("[data-square=e2] img")).not.toBeNull();
});

test("draw mode supports two selected squares and normal moves work after leaving it", () => {
  click(button("Draw arrows"));
  click(container.querySelector("[data-square=e2]"));
  expect(container.querySelector("[data-square=e2]").getAttribute("aria-pressed")).toBe("true");
  click(container.querySelector("[data-square=e4]"));
  expect(container.querySelector('[data-annotation="e2e4"]')).not.toBeNull();
  expect(container.querySelector("[data-square=e2] img")).not.toBeNull();
  click(button("Draw arrows"));
  click(container.querySelector("[data-square=e2]")); click(container.querySelector("[data-square=e4]"));
  expect(container.querySelector("[data-square=e4] img")).not.toBeNull();
  expect(container.querySelector("[data-annotation]")).toBeNull();
});

test("draw mode can drag from an empty square without leaving an accidental selection", () => {
  click(button("Draw arrows"));
  dragArrow("e3", [225, 275], [225, 125], 0);
  expect(container.querySelector('[data-annotation="e3e6"]')).not.toBeNull();
  expect(container.querySelector(".arrow-origin")).toBeNull();
  expect(container.querySelector(".move-counter").textContent).toContain("Starting position");
  click(container.querySelector("[data-square=e2]"));
  click(button("Clear arrows"));
  expect(container.querySelector(".arrow-origin")).toBeNull();
});

test("off-board and cancelled drawing gestures do not create arrows", () => {
  dragArrow("e2", [225, 325], [425, 225]);
  expect(container.querySelector("[data-annotation]")).toBeNull();
  const from = container.querySelector("[data-square=e2]"); from.setPointerCapture = jest.fn();
  act(() => from.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 2, clientX: 225, clientY: 325 })));
  act(() => from.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, button: 2, clientX: 225, clientY: 225 })));
  expect(container.querySelector(".annotation-arrows")).not.toBeNull();
  expect(container.querySelector("[data-annotation]")).toBeNull();
  act(() => from.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true })));
  expect(container.querySelector(".annotation-arrows")).toBeNull();
});

test("navigation and importing another game clear arrows", () => {
  dragArrow("e2", [225, 325], [225, 225]);
  click(byLabel("Next move"));
  expect(container.querySelector("[data-annotation]")).toBeNull();
  click(byLabel("First position"));
  dragArrow("e2", [225, 325], [225, 225]);
  importPgn("1. d4 d5 *");
  expect(container.querySelector("[data-annotation]")).toBeNull();
});

test("shows multiple scored lines, plays an alternative, and restarts when the line count changes", () => {
  advance();
  const lines = [{ rank: 1, depth: 18, scoreCp: 25, mate: null, pvLine: ["e2e4", "e7e5"] }, { rank: 2, depth: 18, scoreCp: 15, mate: null, pvLine: ["d2d4", "d7d5"] }, { rank: 3, depth: 18, scoreCp: 10, mate: null, pvLine: ["g1f3", "g8f6"] }];
  finishAnalysis("e2e4", lines);
  expect(container.querySelectorAll(".engine-variation")).toHaveLength(3);
  expect(container.querySelectorAll(".variation-heading strong")[1].textContent).toBe("+0.15");
  const secondLine = container.querySelectorAll(".engine-variation")[1];
  expect(secondLine.open).toBe(false);
  click(secondLine.querySelector("summary"));
  expect(secondLine.open).toBe(true);
  expect(secondLine.querySelector(".variation-expanded").textContent).toContain("d4 d5");
  click(byLabel("Play line 2: d4"));
  expect(container.querySelector("[data-square=d4] img")).not.toBeNull();
  advance(); finishAnalysis("e7e5", [{ rank: 1, depth: 18, scoreCp: 15, mate: null, pvLine: ["e7e5"] }]);
  expect(container.querySelector(".variation-heading strong").textContent).toBe("-0.15");
  const old = MockEventSource.instances.at(-1);
  const select = container.querySelector('[aria-label="Engine line count"]');
  act(() => { select.value = "5"; select.dispatchEvent(new Event("change", { bubbles: true })); });
  expect(old.close).toHaveBeenCalled(); expect(container.querySelectorAll(".engine-variation")).toHaveLength(5);
  expect(container.querySelector(".engine-variations button").disabled).toBe(true);
  advance(); expect(MockEventSource.instances.at(-1).url).toContain("multiPV=5");
});

test("engine lines and moves precede evaluation and review beside the board", () => {
  const panels = [...container.querySelectorAll(".analysis-panels > section")];
  expect(panels.slice(0, 5).map(panel => [...panel.classList].find(name => name.endsWith("-panel")))).toEqual([
    "best-panel", "moves-panel", "evaluation-panel", "move-review-panel", "game-review-panel",
  ]);
  expect(container.querySelector(".board-column .game-review-panel")).toBeNull();
});

test("rates a visited move, adds badges and graph points, and reuses its cached review", async () => {
  global.fetch = jest.fn().mockImplementation(async (url, options) => mockReviewResponse(options));
  importPgn("1. e4 e5 *"); click(byLabel("Next move"));
  await act(async () => jest.advanceTimersByTime(300));
  expect(container.querySelector(".move-review-panel .move-rating").getAttribute("aria-label")).toBe("Best");
  expect(container.querySelector("[data-square=e4] .move-rating").getAttribute("aria-label")).toBe("Best");
  expect(container.querySelectorAll(".move-table .move-rating")).toHaveLength(1);
  expect(container.querySelectorAll(".graph-point")).toHaveLength(1);
  click(byLabel("First position")); click(byLabel("Next move"));
  await act(async () => jest.advanceTimersByTime(300));
  expect(global.fetch).toHaveBeenCalledTimes(1);
  finishAnalysis("e7e5"); click([...container.querySelectorAll(".mode-tabs button")][1]);
  expect(container.querySelector(".move-review-panel")).toBeNull();
  expect(container.querySelector(".game-review-panel")).toBeNull();
  expect(container.querySelector(".board-move-rating")).toBeNull();
});

test("reviews an entire game and graph points navigate to the corresponding move", async () => {
  global.fetch = jest.fn().mockImplementation(async (url, options) => mockReviewResponse(options));
  importPgn("1. e4 e5 *");
  await act(async () => button("Review game").click());
  expect(container.querySelector(".review-progress").textContent).toContain("2 / 2");
  expect(container.querySelectorAll(".move-table .move-rating")).toHaveLength(2);
  const points = container.querySelectorAll(".graph-point");
  expect(points).toHaveLength(2);
  act(() => points[1].dispatchEvent(new MouseEvent("click", { bubbles: true })));
  expect(container.querySelector("[data-square=e5] img")).not.toBeNull();
  expect(container.querySelector(".move-review-panel").textContent).toContain("e5");
});

test("stops a running game review without recording unfinished results", async () => {
  importPgn("1. e4 e5 *"); click(button("Review game"));
  expect(button("Stop review")).toBeDefined();
  await act(async () => button("Stop review").click());
  expect(container.querySelector(".review-progress").textContent).toContain("0 / 2");
  expect(button("Review game")).toBeDefined();
  expect(container.querySelector(".error-notice")).toBeNull();
});

test("rejects a mismatched move review and allows retrying it", async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ beforeFen: "wrong", afterFen: "wrong" }) });
  importPgn("1. e4 e5 *"); click(byLabel("Next move"));
  await act(async () => jest.advanceTimersByTime(300));
  expect(container.querySelector(".move-review-panel").textContent).toContain("does not match");
  expect(container.querySelector(".board-move-rating")).toBeNull();
  global.fetch.mockImplementation(async (url, options) => mockReviewResponse(options));
  click(button("Retry move review"));
  await act(async () => jest.advanceTimersByTime(300));
  expect(container.querySelector(".move-review-panel .move-rating").getAttribute("aria-label")).toBe("Best");
});

test("the graph advances a mating move's evaluation to checkmate", async () => {
  global.fetch = jest.fn().mockImplementation(async (url, options) => {
    const response = mockReviewResponse(options);
    const result = await response.json();
    if (result.move === "d8h4") result.playedEvaluation = { depth: 16, scoreCp: null, mate: 1 };
    return { ok: true, json: async () => result };
  });
  importPgn("1. f3 e5 2. g4 Qh4# 0-1");
  await act(async () => button("Review game").click());
  expect(container.querySelectorAll(".graph-point")[3].getAttribute("aria-label")).toContain("-M0");
});
