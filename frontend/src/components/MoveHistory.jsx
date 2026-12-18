import { useEffect, useRef } from "react";
import { ListOrdered } from "lucide-react";
import { moveKey } from "../utils/chess";
import MoveBadge from "./MoveBadge";

export default function MoveHistory({ gameTitle, moveHistory, currentMoveIndex, onSelectMove, disabled, reviews = {} }) {
  const scrollRef = useRef(null);
  useEffect(() => {
    const list = scrollRef.current;
    const active = list?.querySelector('[aria-current="step"]');
    if (!active) return;
    const bounds = list.getBoundingClientRect(), target = active.getBoundingClientRect();
    const top = bounds.top + (list.querySelector("thead")?.getBoundingClientRect().height || 0);
    if (target.top < top) list.scrollTop += target.top - top;
    else if (target.bottom > bounds.bottom) list.scrollTop += target.bottom - bounds.bottom;
  }, [currentMoveIndex]);
  const rows = [];
  for (let index = 0; index < moveHistory.length; index++) {
    const move = moveHistory[index];
    const number = Number(move.before.split(" ")[5]);
    let row = rows[rows.length - 1];
    if (!row || row.number !== number) { row = { number }; rows.push(row); }
    row[move.color] = { san: move.san, index, move };
  }
  return <section className="panel moves-panel">
    <div className="panel-heading">
      <div>
        <h2>
          <ListOrdered size={17} />
          Game moves
        </h2>
        <p className="move-game-title" title={gameTitle}>{gameTitle || "Free analysis"}</p>
      </div>
      <span className="badge neutral">
        {moveHistory.length}
        {' '}
        half-moves
      </span>
    </div>
    <div className="move-table" ref={scrollRef}>
      {!rows.length ? <p className="empty-state">
        Your moves will appear here.
        <br />
        Play on the board or import a game.
      </p> : <table>
        <thead>
          <tr>
            <th scope="col">Move</th>
            <th scope="col">White</th>
            <th scope="col">Black</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => <tr key={row.number}>
            <td className="move-number">
              {row.number}
              .
            </td>
            {["w", "b"].map(color => <td key={color}>
              {row[color] && <button disabled={disabled} aria-current={currentMoveIndex === row[color].index ? "step" : undefined} onClick={() => onSelectMove(row[color].index)}>
                <span>{row[color].san}</span>
                <MoveBadge compact review={reviews[moveKey(row[color].move)]} />
              </button>}
            </td>)}
          </tr>)}
        </tbody>
      </table>}
    </div>
    <div className="panel-footer">{disabled ? "Moves hidden while you practice" : "Click any move to explore that position"}</div>
  </section>;
}
