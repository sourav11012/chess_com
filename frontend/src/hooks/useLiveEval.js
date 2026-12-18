import { useEffect, useState } from "react";
import { API_URL } from "../services/analysisService";
import { positionEvaluation } from "../utils/chess";

function emptyResult(fen, multiPV, enabled) {
  return { fen, multiPV, analysis: null, evaluation: positionEvaluation(null, "w"), bestMove: null, pvLine: [], lines: [], isStreaming: enabled, error: null };
}

export function useLiveEval(fen, enabled = true, multiPV = 3) {
  const [result, setResult] = useState(() => emptyResult(null, multiPV, false));
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    setResult(prev => ({ ...emptyResult(fen, multiPV, enabled), evaluation: prev.evaluation }));
    if (!enabled || !fen) return;
    let es, active = true;
    const fail = message => {
      if (!active) return;
      setResult(prev => ({ ...prev, bestMove: null, pvLine: [], lines: [], isStreaming: false, error: message }));
      es?.close();
    };
    const timer = setTimeout(() => {
      es = new EventSource(`${API_URL}/stream-eval?fen=${encodeURIComponent(fen)}&multiPV=${multiPV}`);
      es.onmessage = event => {
        if (!active) return;
        try {
          const analysis = JSON.parse(event.data);
          // Keep the last score in White's perspective while the next position is pending.
          setResult(prev => ({ ...prev, analysis, evaluation: analysis.scoreCp != null || analysis.mate != null ? positionEvaluation(analysis, fen.split(" ")[1]) : prev.evaluation, pvLine: analysis.pvLine || [], lines: analysis.lines || [] }));
        } catch { fail("The engine returned an invalid response. Try again."); }
      };
      es.addEventListener("bestmove", event => {
        if (!active) return;
        try {
          const data = JSON.parse(event.data);
          const bestMove = /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(data.bestMove) ? data.bestMove : null;
          setResult(prev => {
            const analysis = { ...prev.analysis, ...data };
            return { ...prev, analysis, evaluation: analysis.scoreCp != null || analysis.mate != null ? positionEvaluation(analysis, fen.split(" ")[1]) : prev.evaluation, bestMove, pvLine: data.pvLine || prev.pvLine, lines: data.lines || prev.lines, isStreaming: false };
          });
          es.close();
        } catch { fail("The engine returned an invalid move. Try again."); }
      });
      es.addEventListener("engine-error", event => {
        try { fail(JSON.parse(event.data).error); } catch { fail("Stockfish is unavailable. Check the analysis server."); }
      });
      es.onerror = () => fail("Cannot connect to Stockfish. Start the analysis server and try again.");
    }, 180);
    return () => { active = false; clearTimeout(timer); es?.close(); };
  }, [fen, enabled, retry, multiPV]);

  const current = result.fen === fen && result.multiPV === multiPV && enabled ? result : emptyResult(fen, multiPV, enabled);
  return { ...current, evaluation: result.evaluation, retryAnalysis: () => setRetry(value => value + 1) };
}
