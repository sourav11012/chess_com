import { Activity, ChevronLeft, RefreshCw } from "lucide-react";
import MoveBadge from "./MoveBadge";

export default function MoveReviewPanel({ move, review, isLoading, error, onRetry, onBefore }) {
  return <section className="panel move-review-panel">
    <div className="panel-heading">
      <h2>
        <Activity size={17} />
        Move review
      </h2>
      <span className="badge neutral">STOCKFISH ESTIMATE</span>
    </div>
    <div className="move-review-body" aria-busy={!!move && !review && !error}>
      <div className="reviewed-move">
        <strong>
          {move ? `${move.before.split(" ")[5]}${move.color === "b" ? "..." : "."} ${move.san}` : "Starting position"}
        </strong>
        {review ? <MoveBadge review={review} /> : <span className="muted small">{move ? error ? "Unavailable" : "Pending" : ""}</span>}
      </div>
      <p className={`review-explanation ${error && !review ? "engine-error" : ""}`} role={error && !review ? "alert" : undefined} tabIndex={0}>
        {review ? review.explanation : !move ? "Choose a move to see how well it was played." : error || (isLoading ? `Reviewing ${move.san}...` : `Waiting to review ${move.san}...`)}
      </p>
      <p className="muted small">Evaluation loss: {review?.lossCp != null ? `${(review.lossCp / 100).toFixed(2)} pawns` : review ? "unavailable" : "..."}</p>
      <div className="review-comparison">
        <span>
          Best was
          {' '}
          <strong>{review?.bestSan || "..."}</strong>
        </span>
        <span>
          Depth
          {' '}
          {review ? Math.min(review.bestEvaluation.depth, review.playedEvaluation.depth) : "..."}
        </span>
      </div>
      <div className="review-actions">
        <button className="text-button" disabled={!move} aria-label="View position before move" onClick={onBefore}>
          <ChevronLeft size={15} />
          Before move
        </button>
        {(review?.category === "unrated" || (move && error && !review)) && <button className="secondary-button" onClick={onRetry}>
          <RefreshCw size={14} />
          {review ? "Retry rating" : "Retry move review"}
        </button>}
      </div>
    </div>
  </section>;
}
