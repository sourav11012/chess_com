import { useState, useRef, useMemo, useCallback } from "react";
import { Chess } from "chess.js";
import { DEMO_PGN, parsePgnGames } from "../utils/chess";

function savedGame() {
  try {
    const pgn = localStorage.getItem("chesslab.pgn");
    if (pgn) return parsePgnGames(pgn)[0];
  } catch { /* The app also works when browser storage is unavailable. */ }
  return parsePgnGames(DEMO_PGN)[0];
}

export function useChessGame() {
  const [originalGame, setOriginalGame] = useState(savedGame);
  const gameRef = useRef(null);
  if (!gameRef.current) gameRef.current = new Chess(originalGame.initialFen);
  const [fen, setFen] = useState(gameRef.current.fen());
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [legalMoves, setLegalMoves] = useState([]);
  const [moveHistory, setMoveHistory] = useState(originalGame.moves);
  const [currentMoveIndex, setCurrentMoveIndex] = useState(-1);
  const [promotion, setPromotion] = useState(null);

  const clearSelection = useCallback(() => {
    setSelectedSquare(null);
    setLegalMoves([]);
    setPromotion(null);
  }, []);

  const goToMove = useCallback((index, history = moveHistory, initialFen = originalGame.initialFen) => {
    if (index < -1 || index >= history.length) return;
    const chess = new Chess(initialFen);
    for (const move of history.slice(0, index + 1)) chess.move(move);
    gameRef.current = chess;
    setFen(chess.fen());
    setCurrentMoveIndex(index);
    clearSelection();
  }, [moveHistory, originalGame.initialFen, clearSelection]);

  const importGame = useCallback((game) => {
    setOriginalGame(game);
    setMoveHistory(game.moves);
    goToMove(-1, game.moves, game.initialFen);
    try { localStorage.setItem("chesslab.pgn", game.pgn); } catch { /* Storage is optional. */ }
  }, [goToMove]);

  const applyMove = useCallback((from, to, promoteTo) => {
    const chess = gameRef.current;
    const candidates = chess.moves({ square: from, verbose: true }).filter(move => move.to === to);
    if (!candidates.length) return null;
    if (candidates.some(move => move.promotion) && !promoteTo) {
      setPromotion({ from, to, color: chess.turn() });
      return null;
    }
    let move;
    try { move = chess.move({ from, to, promotion: promoteTo }); } catch { return null; }
    const next = moveHistory[currentMoveIndex + 1];
    if (!next || next.from !== move.from || next.to !== move.to || next.promotion !== move.promotion) {
      setMoveHistory([...moveHistory.slice(0, currentMoveIndex + 1), move]);
    }
    setCurrentMoveIndex(currentMoveIndex + 1);
    setFen(chess.fen());
    clearSelection();
    return move;
  }, [currentMoveIndex, moveHistory, clearSelection]);

  const handleSquareClick = useCallback((square, onMove = applyMove) => {
    const chess = gameRef.current;
    if (selectedSquare && legalMoves.includes(square)) return onMove(selectedSquare, square);
    const piece = chess.get(square);
    if (piece?.color === chess.turn() && selectedSquare !== square) {
      setSelectedSquare(square);
      setLegalMoves(chess.moves({ square, verbose: true }).map(move => move.to));
    } else clearSelection();
    return null;
  }, [selectedSquare, legalMoves, applyMove, clearSelection]);

  const restoreGame = useCallback((index = currentMoveIndex) => {
    setMoveHistory(originalGame.moves);
    goToMove(Math.min(index, originalGame.moves.length - 1), originalGame.moves);
  }, [originalGame.moves, currentMoveIndex, goToMove]);

  const resetBoard = useCallback(() => {
    const chess = new Chess();
    const game = { headers: { White: "White", Black: "Black", Result: "*" }, initialFen: chess.fen(), moves: [], pgn: "" };
    setOriginalGame(game);
    setMoveHistory([]);
    goToMove(-1, [], game.initialFen);
    try { localStorage.removeItem("chesslab.pgn"); } catch { /* Storage is optional. */ }
  }, [goToMove]);

  const board = useMemo(() => new Chess(fen).board().map(row => row.map(piece => piece ? piece.color === "w" ? piece.type.toUpperCase() : piece.type : null)), [fen]);
  const captured = useMemo(() => {
    const white = [], black = [];
    for (const move of moveHistory.slice(0, currentMoveIndex + 1)) {
      if (move.captured) (move.color === "w" ? black : white).push(move.captured);
    }
    return { white, black };
  }, [moveHistory, currentMoveIndex]);
  const isVariation = moveHistory.length !== originalGame.moves.length || moveHistory.some((move, index) => move.san !== originalGame.moves[index]?.san);

  return {
    board, fen, turn: gameRef.current.turn(), selectedSquare, legalMoves,
    moveHistory, currentMoveIndex, lastMove: moveHistory[currentMoveIndex] || null,
    capturedWhite: captured.white, capturedBlack: captured.black,
    originalGame, isVariation, promotion, clearSelection,
    status: gameRef.current.isCheckmate() ? "Checkmate" : gameRef.current.isDraw() ? "Draw" : gameRef.current.isCheck() ? "Check" : null,
    applyMove, handleSquareClick, handleDragMove: applyMove, importGame, restoreGame,
    resetBoard, goToMove,
    goToPreviousMove: () => goToMove(currentMoveIndex - 1),
    goToNextMove: () => goToMove(currentMoveIndex + 1),
  };
}
