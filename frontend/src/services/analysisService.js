import { MOVE_RATINGS } from "../utils/chess";

export const API_URL = process.env.REACT_APP_API_URL || `http://${window.location.hostname || "localhost"}:3000/api`;

export async function analyzePosition(fen) {
  const response = await fetch(`${API_URL}/analyze-position`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fen,
      options: { depth: 25 },
    }),
  });

  if (!response.ok) {
    throw new Error(`Engine returned status ${response.status}`);
  }

  return response.json();
}

export async function reviewMove(move, signal, background = false) {
  let response;
  try {
    response = await fetch(`${API_URL}/review-move`, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal,
      body: JSON.stringify({ fen: move.before, move: `${move.from}${move.to}${move.promotion || ""}`, background }),
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("Cannot connect to move review. Start the analysis server and retry.");
  }
  let result;
  try { result = await response.json(); } catch { throw new Error("Move review returned an invalid response. Retry this move."); }
  if (!result || typeof result !== "object" || Array.isArray(result)) throw new Error("Move review returned an invalid response. Retry this move.");
  if (!response.ok) throw new Error(result.error || "Could not review this move. Check the analysis server.");
  if (result.beforeFen !== move.before || result.afterFen !== move.after) throw new Error("The review does not match this move. Try again.");
  if (!MOVE_RATINGS[result.category] || typeof result.explanation !== "string" || typeof result.bestSan !== "string" || [result.bestEvaluation, result.playedEvaluation].some(score => !score || !Number.isInteger(score.depth) || score.depth < 0 || (score.scoreCp != null && !Number.isFinite(score.scoreCp)) || (score.mate != null && !Number.isFinite(score.mate)))) {
    throw new Error("Move review returned an invalid rating. Retry this move.");
  }
  return result;
}
