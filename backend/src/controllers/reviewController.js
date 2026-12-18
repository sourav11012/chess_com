const { Chess } = require("chess.js");
const stockfish = require("../engine/StockfishManager");
const { classifyMove } = require("../engine/classifyMove");

exports.reviewMove = async (req, res) => {
  const { fen, move: uci } = req.body || {};
  let move, legalCount;
  try {
    if (typeof fen !== "string" || typeof uci !== "string" || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) throw new Error();
    const chess = new Chess(fen);
    legalCount = chess.moves().length;
    move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch { return res.status(400).json({ error: "Provide a valid FEN and a legal UCI move" }); }
  const controller = new AbortController();
  res.on("close", () => controller.abort());
  try {
    // shortcut: FEN review cannot detect earlier repetition, pass move history when game-context evaluation is needed.
    const options = { depth: 16, timeLimitMs: 1200, multiPV: 1 };
    const best = await stockfish.analyze(move.before, options, undefined, controller.signal);
    const played = best.bestMove === uci || legalCount === 1 ? best
      : await stockfish.analyze(move.before, { ...options, searchMoves: [uci] }, undefined, controller.signal);
    const suggestion = new Chess(move.before).move({ from: best.bestMove?.slice(0, 2), to: best.bestMove?.slice(2, 4), promotion: best.bestMove?.[4] });
    if (!res.destroyed) res.json({
      move: uci, san: move.san, color: move.color, beforeFen: move.before, afterFen: move.after,
      bestMove: best.bestMove, bestSan: suggestion.san,
      bestEvaluation: { scoreCp: best.scoreCp, mate: best.mate, depth: best.depth },
      playedEvaluation: { scoreCp: played.scoreCp, mate: played.mate, depth: played.depth },
      ...classifyMove(best, played, uci, legalCount),
    });
  } catch (error) { if (!res.destroyed) res.status(503).json({ error: error.message }); }
};
