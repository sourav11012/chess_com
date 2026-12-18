import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";

export default function Controls({ currentMoveIndex, lastMove, moveHistoryLength, onPrev, onNext, onSelectMove, disabled }) {
  return <div className="board-controls">
    <button className="icon-button" aria-label="First position" title="First position (Home)" onClick={() => onSelectMove(-1)} disabled={disabled || currentMoveIndex < 0}><ChevronsLeft size={20} /></button>
    <button className="icon-button" aria-label="Previous move" title="Previous move (Left arrow)" onClick={onPrev} disabled={disabled || currentMoveIndex < 0}><ChevronLeft size={22} /></button>
    <span className="move-counter">
      {currentMoveIndex < 0 ? "Starting position" : `Move ${lastMove.before.split(" ")[5]}${lastMove.color === "b" ? "..." : "."}`}
      <small>
        {currentMoveIndex + 1}
        {' '}
        /
        {' '}
        {moveHistoryLength}
        {' '}
        half-moves
      </small>
    </span>
    <button className="icon-button" aria-label="Next move" title="Next move (Right arrow)" onClick={onNext} disabled={disabled || currentMoveIndex >= moveHistoryLength - 1}><ChevronRight size={22} /></button>
    <button className="icon-button" aria-label="Last position" title="Last position (End)" onClick={() => onSelectMove(moveHistoryLength - 1)} disabled={disabled || currentMoveIndex >= moveHistoryLength - 1}><ChevronsRight size={20} /></button>
  </div>;
}
