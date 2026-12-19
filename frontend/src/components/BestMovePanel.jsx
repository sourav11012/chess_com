import { Lightbulb, ArrowUpRight, ChevronDown, Eye, EyeOff } from "lucide-react";
import { positionEvaluation, uciToSan } from "../utils/chess";

export default function BestMovePanel({ bestMove, pvLine, lines = [], lineCount, onLineCount, fen, showBestMove, onToggle, onPlay, isAnalyzing, status, error }) {
  const best = bestMove ? uciToSan(fen, [bestMove])[0] : null;
  const variations = lines.length ? lines : best && pvLine.length ? [{ rank: 1, pvLine }] : [];
  const message = status === "Checkmate" || status === "Draw" ? "Game over. Go back a move to explore." : error ? "Connect Stockfish to see the best move." : isAnalyzing ? "Analyzing this position..." : "No legal continuation available.";
  return <section className="panel best-panel">
    <div className="panel-heading">
      <h2>
        <Lightbulb size={17} />
        Engine’s best move
      </h2>
      <label className="line-count-label">
        Lines
        <select aria-label="Engine line count" value={lineCount} onChange={event => onLineCount(Number(event.target.value))}>{[1, 2, 3, 4, 5].map(count => <option key={count} value={count}>{count}</option>)}</select>
      </label>
    </div>
    <div className="best-move-summary" aria-busy={isAnalyzing}>
      <div className="best-move-row">
        <span className={best ? "best-move-san" : "best-move-placeholder"} title={best}>{best || "..."}</span>
        <button className="secondary-button" disabled={!best} onClick={() => onPlay(bestMove)}>
          Play move
          <ArrowUpRight size={15} />
        </button>
      </div>
      <button className="text-button" disabled={!best} aria-pressed={showBestMove} onClick={onToggle}>
        {showBestMove ? <EyeOff size={15} /> : <Eye size={15} />}
        {showBestMove ? "Hide board hint" : "Show hint on board"}
      </button>
    </div>
    <div className="engine-variations" aria-label="Engine variations" aria-busy={isAnalyzing} style={{ "--line-count": lineCount }}>
      {Array.from({ length: lineCount }, (_, index) => {
        const candidate = variations[index];
        const moves = uciToSan(fen, candidate?.pvLine || []);
        const score = positionEvaluation(moves.length ? candidate : null, fen.split(" ")[1]);
        return <details className="engine-variation" key={index + 1}>
          <summary className="variation-row">
            <span className="variation-heading">
              <span className="variation-rank">#{index + 1}</span>
              <strong>{score.text}</strong>
            </span>
            <span className="variation-continuation" aria-label={`Continuation for line ${index + 1}`} title={moves.join(" ")}>{moves.length ? moves.join(" ") : isAnalyzing ? "Calculating..." : "No continuation"}</span>
            <span className="variation-depth">{moves.length && candidate.depth ? `D${candidate.depth}` : ""}</span>
            <ChevronDown className="variation-toggle" size={14} />
          </summary>
          <div className="variation-expanded">
            <p>{moves.length ? moves.join(" ") : message}</p>
            <button className="secondary-button" disabled={!moves.length} aria-label={moves.length ? `Play line ${index + 1}: ${moves[0]}` : `Line ${index + 1} unavailable`} onClick={() => onPlay(candidate.pvLine[0])}>
              Play this line
              <ArrowUpRight size={14} />
            </button>
          </div>
        </details>;
      })}
    </div>
    <span className="variations-note" title={best ? undefined : message}>{best ? isAnalyzing ? "Early suggestion. The engine is still checking." : "Positive scores favor White. Expand a line to explore." : message}</span>
  </section>;
}
