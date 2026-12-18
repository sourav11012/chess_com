const stockfish = require("../engine/StockfishManager");
const { Chess } = require("chess.js");

exports.analyzePosition = async (req, res) => {
  try {
    const { fen, options } = req.body || {};
    if (!fen) {
      return res.status(400).json({ error: "FEN string is required" });
    }
    let normalizedFen;
    try { normalizedFen = new Chess(fen).fen(); } catch {
      return res.status(400).json({ error: "A valid FEN position is required" });
    }
    if (options && (typeof options !== "object" || Array.isArray(options))) return res.status(400).json({ error: "Options must be an object" });
    const controller = new AbortController();
    res.on("close", () => controller.abort());
    const result = await stockfish.analyze(normalizedFen, { depth: options?.depth, timeLimitMs: options?.timeLimitMs, multiPV: options?.multiPV }, undefined, controller.signal);
    if (res.destroyed) return;
    res.json(result);
  } catch (error) {
    if (!res.destroyed) res.status(503).json({ error: error.message });
  }
};
