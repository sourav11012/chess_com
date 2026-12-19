const { Chess } = require("chess.js");

const pieceValues = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function material(chess, color) {
  return chess.board().flat().reduce((total, piece) => total + (piece ? pieceValues[piece.type] * (piece.color === color ? 1 : -1) : 0), 0);
}

function isSacrifice(fen, uci, pvLine = []) {
  if (!fen || pvLine.length < 3 || pvLine[0] !== uci) return false;
  try {
    const chess = new Chess(fen);
    const color = chess.turn(), before = material(chess, color);
    let reply;
    for (const [index, move] of pvLine.slice(0, 3).entries()) {
      const played = chess.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
      if (index === 1) reply = played;
    }
    // shortcut: recognizes sacrifices accepted on the next reply, extend the continuation check for delayed sacrifices.
    return pieceValues[reply.captured] >= 3 && material(chess, color) <= before - 2;
  } catch { return false; }
}

function isNearBest(best, played) {
  if (best.mate != null || played.mate != null) return played.mate > 0 && (best.mate == null || best.mate > 0);
  return best.scoreCp != null && played.scoreCp != null && best.scoreCp - played.scoreCp <= 25;
}

function scoreValue(score) {
  return score.mate != null ? score.mate > 0 ? 10000 : -10000 : score.scoreCp;
}

function classifyMove(best, played, uci, legalCount, fen) {
  const result = (category, explanation, lossCp = null) => ({ category, explanation, lossCp });
  if (legalCount === 1) return result("forced", "This was the only legal move.");
  if ((best.mate == null && (best.scoreCp == null || best.depth < 8)) || (played.mate == null && (played.scoreCp == null || played.depth < 8))) {
    return result("unrated", "The engine needs a deeper search to rate this move reliably.");
  }
  if (best.depth >= 12 && played.depth >= 18 && isNearBest(best, played)
    && (played.mate > 0 || (played.mate == null && played.scoreCp >= -50)) && isSacrifice(fen, uci, played.pvLine)) {
    return result("brilliant", "A sound material sacrifice, confirmed against the engine’s best reply.", best.scoreCp != null && played.scoreCp != null ? Math.max(0, best.scoreCp - played.scoreCp) : null);
  }
  if (best.bestMove === uci && isNearBest(best, played)) {
    const alternative = best.lines?.[1];
    if (best.depth >= 12 && alternative?.depth >= 12) {
      const top = scoreValue(best), second = scoreValue(alternative);
      // shortcut: fixed score thresholds identify crucial moves, calibrate against real games before matching another app's labels.
      if (top != null && second != null && top - second >= 150
        && ((top >= 150 && second <= 50) || (top >= -50 && second <= -150))) {
        return result("great", "The crucial best move: the next-best alternative gives up the win or risks losing.", 0);
      }
    }
    return result("best", "Matches Stockfish’s first choice.", 0);
  }
  if (best.mate != null || played.mate != null) {
    if (best.mate > 0 && !(played.mate > 0)) {
      return played.mate != null || played.scoreCp < 0
        ? result("blunder", "Gives up a forced mate and leaves a losing position.")
        : result("mistake", "The engine found a forced mate that this move misses.");
    }
    if (best.mate == null && played.mate <= 0 && played.mate != null) return result("blunder", "Allows a forced mate against you.");
    if (best.mate <= 0 && played.mate <= 0 && played.mate != null) return result("good", "Both continuations still lead to a forced mate against you.");
    return result("excellent", "Preserves or improves the result of the position.");
  }
  const loss = Math.max(0, best.scoreCp - played.scoreCp);
  // shortcut: fixed evaluation-loss thresholds approximate move quality, use a calibrated model for Chess.com-style accuracy scores.
  if (loss <= 25) return result("excellent", "Keeps almost all of the position’s value.", loss);
  if (loss <= 75) return result("good", "A sound move with a small evaluation loss.", loss);
  if (loss <= 150) return result("inaccuracy", "There was a stronger continuation available.", loss);
  if (loss <= 300) return result("mistake", "Gives up a meaningful advantage or worsens the position.", loss);
  return result("blunder", "Significantly worsens the position compared with the best move.", loss);
}

module.exports = { classifyMove, isSacrifice, isNearBest };
