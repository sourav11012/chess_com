import { Activity, RefreshCw } from "lucide-react";

export default function EvalPanel({ analysis, evaluation: score, isAnalyzing, error, onRetry }) {
  return <section className="panel evaluation-panel">
    <div className="panel-heading">
      <h2>
        <Activity size={17} />
        Position evaluation
      </h2>
      <span className={`badge ${error ? "error" : "green"}`}>
        <span className={`status-dot ${isAnalyzing ? "pulse" : ""}`} />
        {error ? "Offline" : isAnalyzing ? "Thinking" : "Stockfish"}
      </span>
    </div>
    <div className="evaluation-body" tabIndex={error ? 0 : undefined}>
    {error ? <div className="engine-error" role="alert">
      <strong>Let’s get your engine connected</strong>
      <p>{error}</p>
      <p>
        In
        <code>backend</code>
        , run
        <code>npm run setup-engine</code>
        , then
        <code>npm start</code>
        .
      </p>
      <button className="secondary-button" onClick={onRetry}>
        <RefreshCw size={14} />
        {' '}
        Retry analysis
      </button>
    </div> : <>
      <div className="score-row">
        <div className="evaluation-score">{score.text}</div>
        <div>
          <strong>{score.description}</strong>
          <span>From White’s perspective</span>
        </div>
      </div>
      <div className="horizontal-eval" aria-label={score.description} aria-busy={isAnalyzing}>
        <div className="black-eval" style={{ width: `${100 - score.percent}%` }} />
        <div className="white-eval" style={{ width: `${score.percent}%` }} />
      </div>
      <div className="eval-legend">
        <span>Black</span>
        <span>{isAnalyzing ? score.text === "..." ? "Analyzing position..." : "Updating evaluation..." : analysis ? `Depth ${analysis.depth || 0}` : "Analyzing position..."}</span>
        <span>White</span>
      </div>
    </>}
    </div>
  </section>;
}
