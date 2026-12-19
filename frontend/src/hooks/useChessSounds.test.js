/* eslint-disable testing-library/no-unnecessary-act -- Direct React DOM tests require act. */
import { act } from "react";
import { createRoot } from "react-dom/client";
import { useChessSounds } from "./useChessSounds";

let root, current, game, contexts;
class MockAudioContext {
  state = "running";
  destination = {};
  sources = [];
  resume = jest.fn().mockResolvedValue();
  close = jest.fn().mockResolvedValue();
  decodeAudioData = jest.fn(async buffer => buffer);
  constructor() { contexts.push(this); }
  createBufferSource() {
    const source = { start: jest.fn(), stop: jest.fn(), connect: jest.fn(), disconnect: jest.fn() };
    this.sources.push(source); return source;
  }
  createGain() { return { gain: {}, connect: jest.fn(), disconnect: jest.fn() }; }
}
function Harness() { current = useChessSounds(game); return null; }
const render = async changes => {
  game = { ...game, ...changes };
  await act(async () => root.render(<Harness />));
};
beforeEach(() => {
  localStorage.clear(); contexts = [];
  window.AudioContext = MockAudioContext;
  global.fetch = jest.fn(async url => ({ ok: true, arrayBuffer: async () => url }));
  game = { fen: "initial", currentMoveIndex: -1, originalGame: {}, lastMove: null, status: null };
  root = createRoot(document.createElement("div"));
});
afterEach(() => { act(() => root.unmount()); delete window.AudioContext; delete global.fetch; });
const unlock = () => act(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));

test("records play for moves, captures, check, and game end after a user gesture", async () => {
  await render({});
  expect(contexts).toHaveLength(0); expect(global.fetch).not.toHaveBeenCalled();
  unlock();
  await render({ fen: "e4", currentMoveIndex: 0 });
  expect(contexts[0].sources.at(-1).buffer).toBe("/sounds/move.wav");
  await render({ fen: "capture", currentMoveIndex: 1, lastMove: { captured: "p" } });
  expect(contexts[0].sources.at(-1).buffer).toBe("/sounds/capture.wav");
  await render({ fen: "check", currentMoveIndex: 2, status: "Check" });
  expect(contexts[0].sources.at(-1).buffer).toBe("/sounds/check.wav");
  await render({ fen: "mate", currentMoveIndex: 3, status: "Checkmate" });
  expect(contexts[0].sources.at(-1).buffer).toBe("/sounds/end.wav");
  await render({ fen: "draw", currentMoveIndex: 4, status: "Draw" });
  expect(contexts[0].sources.at(-1).buffer).toBe("/sounds/end.wav");
  expect(global.fetch).toHaveBeenCalledTimes(4);
});

test("imports, resets, and repeated positions are silent, while backward navigation clicks", async () => {
  await render({}); unlock();
  await render({ fen: "imported", originalGame: {} });
  expect(contexts[0].sources).toHaveLength(0);
  await render({ fen: "forward", currentMoveIndex: 1, status: "Check" });
  const source = contexts[0].sources.at(-1);
  await render({});
  expect(contexts[0].sources).toHaveLength(1);
  await render({ fen: "backward", currentMoveIndex: 0, status: "Check" });
  expect(contexts[0].sources.at(-1).buffer).toBe("/sounds/move.wav");
  expect(source.stop).toHaveBeenCalled();
  await render({ fen: "reset", currentMoveIndex: -1, originalGame: {} });
  expect(contexts[0].sources).toHaveLength(2);
});

test("muting stops playback, prevents later sounds, and survives a reload", async () => {
  await render({}); unlock();
  await render({ fen: "e4", currentMoveIndex: 0 });
  const source = contexts[0].sources[0];
  act(() => current.toggle());
  expect(source.stop).toHaveBeenCalled();
  expect(localStorage.getItem("chesslab.sound")).toBe("off");
  await render({ fen: "e5", currentMoveIndex: 1 });
  expect(contexts[0].sources).toHaveLength(1);
  act(() => root.unmount()); root = createRoot(document.createElement("div"));
  await render({}); expect(current.enabled).toBe(false);
});

test("unavailable recordings do not break navigation or leave rejected promises", async () => {
  global.fetch.mockRejectedValue(new Error("Offline"));
  await render({}); unlock();
  await render({ fen: "e4", currentMoveIndex: 0 });
  expect(contexts[0].sources).toHaveLength(0);
  expect(current.enabled).toBe(true);
});

test("rapid navigation cancels sounds that are still loading", async () => {
  let release;
  const loading = new Promise(resolve => { release = resolve; });
  global.fetch = jest.fn(async url => ({ ok: true, arrayBuffer: async () => { await loading; return url; } }));
  await render({}); unlock();
  await render({ fen: "e4", currentMoveIndex: 0 });
  await render({ fen: "e5", currentMoveIndex: 1, status: "Check" });
  expect(contexts[0].sources).toHaveLength(0);
  await act(async () => release());
  expect(contexts[0].sources).toHaveLength(1);
  expect(contexts[0].sources[0].buffer).toBe("/sounds/check.wav");
});
