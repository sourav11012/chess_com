/* eslint-disable testing-library/no-unnecessary-act, testing-library/no-render-in-setup -- Direct React DOM tests require act and render during setup. */
import { act } from "react";
import { createRoot } from "react-dom/client";
import { useChessGame } from "./useChessGame";
import { parsePgnGames } from "../utils/chess";

let root, current;
function Harness() { current = useChessGame(); return null; }
beforeEach(() => { localStorage.clear(); root = createRoot(document.createElement("div")); act(() => root.render(<Harness />)); });
afterEach(() => act(() => root.unmount()));

test("following imported moves keeps the rest of the game; a variation can be restored", () => {
  act(() => current.importGame(parsePgnGames("1. e4 e5 2. Nf3 Nc6 *")[0]));
  act(() => current.applyMove("e2", "e4"));
  expect(current.moveHistory).toHaveLength(4);
  expect(current.isVariation).toBe(false);
  act(() => current.applyMove("c7", "c5"));
  expect(current.moveHistory.map(move => move.san)).toEqual(["e4", "c5"]);
  expect(current.isVariation).toBe(true);
  act(() => current.restoreGame());
  expect(current.moveHistory).toHaveLength(4);
  expect(current.lastMove.san).toBe("e5");
  expect(current.isVariation).toBe(false);
});

test("invalid moves leave the position unchanged", () => {
  const fen = current.fen;
  act(() => current.applyMove("e2", "e5"));
  expect(current.fen).toBe(fen);
  expect(current.currentMoveIndex).toBe(-1);
});

test("custom positions navigate correctly and ask for promotion before moving", () => {
  const fen = "4k3/P7/8/8/8/8/8/4K3 w - - 0 1";
  act(() => current.importGame(parsePgnGames(`[Event "Promotion"]\n[SetUp "1"]\n[FEN "${fen}"]\n\n1. a8=Q+ *`)[0]));
  act(() => current.goToNextMove());
  expect(current.board[0][0]).toBe("Q");
  act(() => current.goToPreviousMove());
  expect(current.fen).toBe(fen);
  act(() => current.applyMove("a7", "a8"));
  expect(current.promotion).toEqual({ from: "a7", to: "a8", color: "w" });
  expect(current.fen).toBe(fen);
  act(() => current.applyMove("a7", "a8", "n"));
  expect(current.board[0][0]).toBe("N");
});

test("navigation recomputes captures and returning to the game discards branch captures", () => {
  act(() => current.importGame(parsePgnGames("1. e4 d5 2. exd5 Qxd5 *")[0]));
  act(() => current.goToMove(3));
  expect(current.capturedWhite).toEqual(["p"]);
  expect(current.capturedBlack).toEqual(["p"]);
  act(() => current.goToMove(1));
  expect(current.capturedWhite).toEqual([]);
  expect(current.capturedBlack).toEqual([]);
});
