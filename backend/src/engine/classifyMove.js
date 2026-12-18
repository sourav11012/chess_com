function classifyMove(best, played, uci, legalCount) {
  const result = (category, explanation, lossCp = null) => ({ category, explanation, lossCp });
  if (legalCount === 1) return result("forced", "This was the only legal move.");
  if ((best.mate == null && (best.scoreCp == null || best.depth < 8)) || (played.mate == null && (played.scoreCp == null || played.depth < 8))) {
    return result("unrated", "The engine needs a deeper search to rate this move reliably.");
  }
  if (best.bestMove === uci) return result("best", "Matches Stockfish’s first choice.", 0);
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

module.exports = { classifyMove };
