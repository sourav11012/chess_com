import { Activity, Play, Square } from "lucide-react";
import { MOVE_RATINGS, moveKey, positionEvaluation } from "../utils/chess";
import MoveBadge from "./MoveBadge";

export default function GameReviewPanel({ moves, reviews, currentIndex, isReviewing, error, onReview, onStop, onSelectMove }) {
  const reviewed = moves.map((move, index) => ({ move, index, review: reviews[moveKey(move)] })).filter(item => item.review);
  const points = reviewed.filter(({ review }) => review.playedEvaluation.scoreCp != null || review.playedEvaluation.mate != null).map(item => {
    const { scoreCp, mate } = item.review.playedEvaluation;
    const score = (mate != null ? (mate > 0 ? 800 : -800) : scoreCp) * (item.move.color === "w" ? 1 : -1);
    // A positive mate count includes the move just played.
    const afterScore = { scoreCp: scoreCp == null ? null : -scoreCp, mate: mate == null ? null : mate > 0 ? 1 - mate : -mate };
    const evaluation = positionEvaluation(afterScore, item.move.color === "w" ? "b" : "w");
    return { ...item, evaluation, x: 10 + item.index / Math.max(1, moves.length - 1) * 280, y: 45 - Math.max(-800, Math.min(800, score)) / 800 * 35 };
  });
  const path = points.map((point, index) => `${index > 0 && points[index - 1].index === point.index - 1 ? "L" : "M"}${point.x},${point.y}`).join(" ");
  const complete = moves.length > 0 && reviewed.length === moves.length && reviewed.every(item => item.review.category !== "unrated");
  return <section className="panel game-review-panel">
    <div className="panel-heading">
      <h2>
        <Activity size={17} />
        Game review
      </h2>
      {isReviewing ? <button className="secondary-button" onClick={onStop}>
        <Square size={12} />
        Stop review
      </button> : <button className="secondary-button" disabled={!moves.length || complete} onClick={onReview}>
        <Play size={13} />
        {complete ? "Review complete" : "Review game"}
      </button>}
    </div>
    <div className="review-progress" role="status">
      {reviewed.length}
      {' '}
      /
      {' '}
      {moves.length}
      {' '}
      half-moves reviewed
      {isReviewing ? " · Analyzing..." : ""}
      <span>Stockfish estimates</span>
    </div>
    <div className="review-graph">
      <span>White</span>
      <svg viewBox="0 0 300 90" aria-label="Evaluation after each reviewed move">
        <line x1="10" y1="45" x2="290" y2="45" className="graph-zero" />
        <path d={path} className="graph-line" />
        {points.map(point => <circle key={point.index} className={`graph-point rating-${point.review.category} ${currentIndex === point.index ? "selected-point" : ""}`} cx={point.x} cy={point.y} r={currentIndex === point.index ? 5 : 3.5} role="button" tabIndex={0} aria-label={`Go to ${point.move.san}, ${MOVE_RATINGS[point.review.category]?.label || "Unrated"}, evaluation ${point.evaluation.text}`} onClick={() => onSelectMove(point.index)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelectMove(point.index); } }}>
          <title>
            {point.move.before.split(" ")[5]}
            .
            {' '}
            {point.move.san}
            :
            {' '}
            {point.evaluation.text}
          </title>
        </circle>)}
      </svg>
      <span>Black</span>
    </div>
    {!reviewed.length && <p className="empty-state">Visit individual moves, or review the game to fill its ratings and evaluation graph.</p>}
    {reviewed.length > 0 && <div className="review-player-counts">
      {["w", "b"].map(color => <div key={color}>
        <strong>{color === "w" ? "White" : "Black"}</strong>
        <div className="rating-counts">
          {Object.entries(MOVE_RATINGS).map(([category, rating]) => <span className="rating-count" key={category} title={rating.label}>
            <MoveBadge compact review={{ category }} />
            <span>{reviewed.filter(item => item.move.color === color && item.review.category === category).length}</span>
          </span>)}
        </div>
      </div>)}
    </div>}
    {error && <p className="error-notice" role="alert">{error}</p>}
    <p className="review-note">Great marks a crucial best move. Brilliant marks a verified sacrifice. Labels are Stockfish estimates and may differ from Chess.com.</p>
  </section>;
}
