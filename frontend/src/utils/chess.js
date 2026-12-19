import { Chess } from "chess.js";

export const DEMO_PGN = `[Event "The Opera Game"]
[Site "Paris"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Duke of Brunswick & Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5
6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5
11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6
15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

export function parsePgnGames(text) {
  if (typeof text !== "string" || !text.trim()) throw new Error("Paste a PGN or choose a .pgn file first.");
  if (text.length > 2 * 1024 * 1024) throw new Error("Choose a PGN smaller than 2 MB. Export fewer games at a time.");
  const games = text.replace(/^\uFEFF/, "").trim().split(/\r?\n\s*(?=\[Event\s)/);
  return games.map((pgn, index) => {
    const chess = new Chess();
    try { chess.loadPgn(pgn); } catch {
      throw new Error(`Game ${index + 1} contains invalid moves. Check that you copied the complete PGN.`);
    }
    const moves = chess.history({ verbose: true });
    if (!moves.length) throw new Error(`Game ${index + 1} has no moves to review.`);
    return { pgn, headers: chess.getHeaders(), moves, initialFen: moves[0].before };
  });
}

export function uciToSan(fen, moves = []) {
  const chess = new Chess(fen);
  const line = [];
  for (const uci of moves) {
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) break;
    try { line.push(chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san); } catch { break; }
  }
  return line;
}

export function positionEvaluation(analysis, turn) {
  const sign = turn === "w" ? 1 : -1;
  if (analysis?.mate != null) {
    const whiteWins = analysis.mate === 0 ? turn === "b" : analysis.mate * sign > 0;
    return { text: `${whiteWins ? "+" : "-"}M${Math.abs(analysis.mate)}`, percent: whiteWins ? 100 : 0, description: `${whiteWins ? "White" : "Black"} has a forced mate` };
  }
  if (analysis?.scoreCp == null) return { text: "...", percent: 50, description: "Waiting for evaluation" };
  const score = analysis.scoreCp * sign / 100;
  return {
    text: `${score > 0 ? "+" : ""}${score.toFixed(2)}`,
    percent: Math.max(4, Math.min(96, 50 + score * 10)),
    description: Math.abs(score) < 0.3 ? "An equal position" : `${score > 0 ? "White" : "Black"} is better`,
  };
}

export const MOVE_RATINGS = {
  brilliant: { label: "Brilliant", symbol: "!!" },
  great: { label: "Great", symbol: "!" },
  best: { label: "Best", symbol: "★" },
  excellent: { label: "Excellent", symbol: "!" },
  good: { label: "Good", symbol: "✓" },
  inaccuracy: { label: "Inaccuracy", symbol: "?!" },
  mistake: { label: "Mistake", symbol: "?" },
  blunder: { label: "Blunder", symbol: "??" },
  forced: { label: "Forced", symbol: "→" },
  unrated: { label: "Unrated", symbol: "…" },
};

export function moveKey(move) {
  return `${move.before}|${move.from}${move.to}${move.promotion || ""}`;
}
