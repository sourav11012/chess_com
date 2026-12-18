const express = require("express");
const { Chess } = require("chess.js");
const { startEvalStream } = require("../engine/StockfishSSE");
const router = express.Router();

router.get("/stream-eval", (req, res) => {
  let chess;
  let multiPV = 3;
  try {
    if (req.query.multiPV !== undefined) {
      if (typeof req.query.multiPV !== "string" || !/^[1-5]$/.test(req.query.multiPV)) throw new Error();
      multiPV = Number(req.query.multiPV);
    }
    if (req.query.fen !== undefined && typeof req.query.fen !== "string") throw new Error();
    chess = new Chess(req.query.fen);
    if (req.query.fen === undefined && req.query.moves !== undefined) {
      if (typeof req.query.moves !== "string" || req.query.moves.length > 6000) throw new Error();
      const moves = req.query.moves.split(",").map(move => move.trim()).filter(Boolean);
      for (const move of moves) {
        if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)) throw new Error();
        chess.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
      }
    }
  } catch { return res.status(400).json({ error: "Provide a valid position and a line count from 1 to 5" }); }
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();
  startEvalStream(chess.fen(), res, multiPV);
});

module.exports = router;
