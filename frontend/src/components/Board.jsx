import { useEffect, useRef, useState } from "react";
import MoveBadge from "./MoveBadge";

const pieceNames = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const pieceImage = piece => `/pieces/${piece === piece.toUpperCase() ? "w" : "b"}${piece.toUpperCase()}.svg`;

export default function Board({ board, selectedSquare, legalMoves, lastMove, bestMove, isFlipped, onSquareClick, onDragEnd, disabled, arrows, drawArrows, onDrawArrow, moveReview }) {
  const boardRef = useRef(null);
  const dragRef = useRef(null);
  const arrowRef = useRef(null);
  const suppressClick = useRef(false);
  const [drag, setDrag] = useState(null);
  const [drawFrom, setDrawFrom] = useState(null);
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    arrowRef.current = null;
    dragRef.current = null;
    setDrag(null);
    setDrawFrom(null);
    setPreview(null);
  }, [board, drawArrows, arrows]);

  function squareAtPointer(event) {
    const rect = boardRef.current.getBoundingClientRect();
    const col = Math.floor((event.clientX - rect.left) / (rect.width / 8));
    const row = Math.floor((event.clientY - rect.top) / (rect.height / 8));
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    return `${"abcdefgh"[isFlipped ? 7 - col : col]}${isFlipped ? row + 1 : 8 - row}`;
  }

  function pointerDown(event, square, piece) {
    if (event.button === 2 || (event.button === 0 && (drawArrows || event.ctrlKey))) {
      event.preventDefault();
      arrowRef.current = { from: drawFrom || square };
      setPreview({ from: drawFrom || square, to: square });
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    if (disabled || !piece || event.button !== 0) return;
    dragRef.current = { square, piece, x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function pointerMove(event) {
    if (arrowRef.current) {
      const to = squareAtPointer(event);
      setPreview(to ? { from: arrowRef.current.from, to } : null);
      return;
    }
    const current = dragRef.current;
    if (!current) return;
    if (Math.hypot(event.clientX - current.x, event.clientY - current.y) < 5 && !current.moved) return;
    current.moved = true;
    const rect = boardRef.current.getBoundingClientRect();
    setDrag({ ...current, x: event.clientX - rect.left, y: event.clientY - rect.top });
  }
  function pointerUp(event) {
    if (arrowRef.current) {
      const { from } = arrowRef.current;
      const to = squareAtPointer(event);
      if (to && from !== to) {
        onDrawArrow(from, to);
        suppressClick.current = event.button === 0;
        setDrawFrom(null);
      }
      arrowRef.current = null;
      setPreview(null);
      return;
    }
    const current = dragRef.current;
    if (!current) return;
    if (current.moved) {
      suppressClick.current = true;
      const to = squareAtPointer(event);
      if (to) onDragEnd(current.square, to);
    }
    dragRef.current = null;
    setDrag(null);
  }
  function arrowCoords(square) {
    const col = square.charCodeAt(0) - 97;
    const row = 8 - Number(square[1]);
    return { x: ((isFlipped ? 7 - col : col) + 0.5) * 100, y: ((isFlipped ? 7 - row : row) + 0.5) * 100 };
  }
  const arrow = bestMove && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(bestMove) ? { from: arrowCoords(bestMove.slice(0, 2)), to: arrowCoords(bestMove.slice(2, 4)) } : null;

  function squareClick(square) {
    if (suppressClick.current) { suppressClick.current = false; return; }
    if (drawArrows) {
      if (drawFrom) {
        if (drawFrom !== square) onDrawArrow(drawFrom, square);
        setDrawFrom(null);
      } else setDrawFrom(square);
    } else if (!disabled) onSquareClick(square);
  }

  function annotationLine({ from, to }, isPreview = false) {
    const start = arrowCoords(from), end = arrowCoords(to);
    return <line key={`${from}${to}`} data-annotation={isPreview ? undefined : `${from}${to}`} x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke="#ef9d35" strokeWidth="14" opacity={isPreview ? 0.5 : 0.88} strokeLinecap="round" markerEnd="url(#annotation-head)" />;
  }

  return (
    <div ref={boardRef} className={`chess-board ${drawArrows ? "drawing-arrows" : ""}`} aria-label="Chess board" onContextMenu={event => event.preventDefault()} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={() => { dragRef.current = null; arrowRef.current = null; setDrag(null); setPreview(null); setDrawFrom(null); suppressClick.current = false; }}>
      {Array.from({ length: 64 }, (_, index) => {
        const row = Math.floor(index / 8), col = index % 8;
        const modelRow = isFlipped ? 7 - row : row, modelCol = isFlipped ? 7 - col : col;
        const square = `${"abcdefgh"[modelCol]}${8 - modelRow}`;
        const piece = board[modelRow][modelCol];
        const name = piece ? `${piece === piece.toUpperCase() ? "White" : "Black"} ${pieceNames[piece.toLowerCase()]}` : "empty";
        return <button key={square} type="button" data-square={square} className={`board-square ${(row + col) % 2 === 0 ? "light" : "dark"} ${selectedSquare === square ? "selected" : ""} ${square === (drawFrom || preview?.from) ? "arrow-origin" : ""} ${lastMove && (lastMove.from === square || lastMove.to === square) ? "last-move" : ""}`} aria-label={`${square}, ${name}`} aria-pressed={drawArrows ? drawFrom === square : selectedSquare === square} disabled={disabled && !drawArrows} onPointerDown={event => pointerDown(event, square, piece)} onClick={() => squareClick(square)}>
          {col === 0 && <span className="rank-coordinate">{8 - modelRow}</span>}
          {row === 7 && <span className="file-coordinate">{"abcdefgh"[modelCol]}</span>}
          {piece && <img className="board-piece" src={pieceImage(piece)} alt="" draggable={false} style={{ opacity: drag?.square === square ? 0 : 1 }} />}
          {legalMoves.includes(square) && <span className={piece ? "legal-capture" : "legal-dot"} />}
          {lastMove?.to === square && moveReview && <span className="board-move-rating"><MoveBadge compact review={moveReview} /></span>}
        </button>;
      })}
      {drag && <img className="dragging-piece" src={pieceImage(drag.piece)} alt="" style={{ left: drag.x, top: drag.y }} />}
      {arrow && <svg className="board-arrow" viewBox="0 0 800 800" aria-label="Best move arrow">
        <defs><marker id="best-arrow" markerWidth="4" markerHeight="4" refX="2.8" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 Z" fill="#7560ce" /></marker></defs>
        <line x1={arrow.from.x} y1={arrow.from.y} x2={arrow.to.x} y2={arrow.to.y} stroke="#7560ce" strokeWidth="14" opacity="0.85" strokeLinecap="round" markerEnd="url(#best-arrow)" />
      </svg>}
      {(arrows.length > 0 || (preview && preview.from !== preview.to)) && <svg className="board-arrow annotation-arrows" viewBox="0 0 800 800" role="img" aria-label="Your board arrows">
        <defs><marker id="annotation-head" markerWidth="4" markerHeight="4" refX="2.8" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 Z" fill="#ef9d35" /></marker></defs>
        {arrows.map(arrow => annotationLine(arrow))}
        {preview && preview.from !== preview.to && annotationLine(preview, true)}
      </svg>}
    </div>
  );
}
