import { MOVE_RATINGS } from "../utils/chess";

export default function MoveBadge({ review, compact = false }) {
  const rating = MOVE_RATINGS[review?.category];
  if (!rating) return null;
  return <span className={`move-rating rating-${review.category} ${compact ? "compact" : ""}`} aria-label={rating.label} title={`${rating.label}: ${review.explanation || "Stockfish move rating"}`}>
    <span aria-hidden="true">{rating.symbol}</span>
    {!compact && rating.label}
  </span>;
}
