import { useEffect, useLayoutEffect, useState } from "react";
import { BookOpen, ChevronRight, Download, FileDown, FlaskConical, GraduationCap, HelpCircle, Lightbulb, Moon, MoveUpRight, Plus, RotateCcw, RotateCw, Sparkles, Sun, Target, Trophy, Volume2, VolumeX, X } from "lucide-react";
import { useChessGame } from "../hooks/useChessGame";
import { useLiveEval } from "../hooks/useLiveEval";
import { useGameReview } from "../hooks/useGameReview";
import { useChessSounds } from "../hooks/useChessSounds";
import { DEMO_PGN, parsePgnGames, uciToSan } from "../utils/chess";
import Board from "../components/Board";
import Controls from "../components/Controls";
import EvalPanel from "../components/EvalPanel";
import MoveHistory from "../components/MoveHistory";
import BestMovePanel from "../components/BestMovePanel";
import ImportGames from "../components/ImportGames";
import Dialog from "../components/Dialog";
import MoveReviewPanel from "../components/MoveReviewPanel";
import GameReviewPanel from "../components/GameReviewPanel";

export default function ChessAnalyzer() {
  const game = useChessGame();
  const sound = useChessSounds(game);
  const [practice, setPractice] = useState(null);
  const [lineCount, setLineCount] = useState(3);
  const engine = useLiveEval(game.fen, !practice, lineCount);
  const review = useGameReview(game.moveHistory, game.currentMoveIndex, !practice);
  const [showBestMove, setShowBestMove] = useState(false);
  const [isFlipped, setIsFlipped] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [isDark, setIsDark] = useState(() => {
    try { return localStorage.getItem("chesslab.theme") !== "light"; } catch { return true; }
  });
  const [arrows, setArrows] = useState([]);
  const [drawArrows, setDrawArrows] = useState(false);
  const headers = game.originalGame.headers;
  const evaluation = engine.evaluation;

  useEffect(() => { setShowBestMove(false); }, [game.fen]);
  useEffect(() => { setArrows([]); }, [game.fen, game.originalGame]);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = isDark ? "dark" : "light";
    try { localStorage.setItem("chesslab.theme", isDark ? "dark" : "light"); } catch { /* Storage is optional. */ }
  }, [isDark]);

  function drawArrow(from, to) {
    setArrows(previous => previous.some(arrow => arrow.from === from && arrow.to === to)
      ? previous.filter(arrow => arrow.from !== from || arrow.to !== to)
      : [...previous, { from, to }]);
  }
  useEffect(() => {
    function onKey(event) {
      if (importOpen || helpOpen || practice || game.promotion || event.ctrlKey || event.metaKey || event.altKey || /INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || event.target.closest?.(".engine-variation, .review-explanation, .evaluation-body") || event.target.classList?.contains("analysis-panels")) return;
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      if (event.key === "ArrowLeft") game.goToPreviousMove();
      if (event.key === "ArrowRight") game.goToNextMove();
      if (event.key === "Home") game.goToMove(-1);
      if (event.key === "End") game.goToMove(game.moveHistory.length - 1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [game, importOpen, helpOpen, practice]);

  function startPractice() {
    if (!engine.bestMove || engine.isStreaming) return;
    setPractice({ index: game.currentMoveIndex, fen: game.fen, bestMove: engine.bestMove, attempts: 0, solved: false, revealed: false, feedback: "" });
    setShowBestMove(false);
    game.clearSelection();
  }
  function endPractice() {
    game.restoreGame(practice.index);
    setPractice(null);
  }
  function playMove(from, to, promotion) {
    if (practice?.solved || practice?.revealed) return;
    const move = game.applyMove(from, to, promotion);
    if (!move || !practice) return;
    const uci = `${move.from}${move.to}${move.promotion || ""}`;
    // shortcut: practice checks Stockfish's top move only, compare alternatives when multi-move scoring is added.
    if (uci === practice.bestMove) {
      setPractice({ ...practice, attempts: practice.attempts + 1, solved: true, feedback: `${move.san} is Stockfish’s top move. Nicely found!` });
    } else {
      game.goToMove(practice.index);
      setPractice({ ...practice, attempts: practice.attempts + 1, feedback: `${move.san} is legal, but the engine prefers another move. Try again.` });
    }
  }
  function importGame(imported) {
    setPractice(null); game.importGame(imported); setShowBestMove(false); setNotice("Game loaded. Step through the moves or try your own continuation.");
    setIsFlipped(false);
  }
  function exportPgn() {
    const blob = new Blob([game.originalGame.pgn], { type: "application/x-chess-pgn" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a"); link.href = url; link.download = "chesslab-game.pgn"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function player(color) {
    const isWhite = color === "w";
    const captured = isWhite ? game.capturedBlack : game.capturedWhite;
    return <div className="player-row">
      <div className={`player-avatar ${isWhite ? "white-player" : "black-player"}`}>♟</div>
      <div className="player-info">
        <strong>{headers[isWhite ? "White" : "Black"] || (isWhite ? "White" : "Black")}</strong>
        <span>
          {headers[isWhite ? "WhiteElo" : "BlackElo"] || (isWhite ? "White pieces" : "Black pieces")}
          {captured.length > 0 && <span className="captured-inline">{captured.map((piece, index) => <img key={index} src={`/pieces/${isWhite ? "b" : "w"}${piece.toUpperCase()}.svg`} alt={`Captured ${piece}`} />)}</span>}
        </span>
      </div>
      {game.turn === color && <span className="turn-indicator">{game.status || "To move"}</span>}
    </div>;
  }
  const practiceBest = practice && (practice.revealed || practice.solved) ? uciToSan(practice.fen, [practice.bestMove])[0] : null;

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="/" aria-label="Chess Lab home">
        <span className="brand-mark">♞</span>
        <span>
          chess
          <span className="brand-light">lab</span>
          <small>YOUR PERSONAL CHESS STUDIO</small>
        </span>
      </a>
      <div className="sidebar-label">WORKSPACE</div>
      <nav aria-label="Main navigation">
        <button className={`nav-item ${!practice ? "active" : ""}`} onClick={() => { if (practice) endPractice(); }}>
          <FlaskConical size={20} />
          Analysis
          <span className="nav-dot" />
        </button>
        <button className="nav-item" onClick={() => setImportOpen(true)}>
          <BookOpen size={20} />
          Import games
        </button>
        <button className={`nav-item ${practice ? "active" : ""}`} disabled={!practice && (!engine.bestMove || engine.isStreaming)} title="Wait for analysis, then practice finding the best move" onClick={() => { if (!practice) startPractice(); }}>
          <Target size={20} />
          Practice
        </button>
      </nav>
      <div className="sidebar-tip">
        <div className="tip-icon"><GraduationCap size={22} /></div>
        <strong>A little better, every game.</strong>
        <p>Find a position that challenged you. Try the best move yourself before revealing the answer.</p>
        <button className="text-button" onClick={() => setHelpOpen(true)}>
          How it works
          <ChevronRight size={15} />
        </button>
      </div>
      <div className="sidebar-bottom">
        <span className="personal-avatar">S</span>
        <div>
          <strong>Your chess journey</strong>
          <span>A space to learn & improve</span>
        </div>
      </div>
    </aside>
    <main className="workspace">
      {notice && <div className="success-notice" role="status">
        {notice}
        <button className="icon-button" aria-label="Dismiss notification" onClick={() => setNotice("")}><X size={15} /></button>
      </div>}
      <div className="analysis-layout">
        <section className="board-column" aria-label="Game board">
          {player(isFlipped ? "w" : "b")}
          <div className="board-with-eval">
            <div className="vertical-eval" aria-label={practice ? "Evaluation hidden in practice" : evaluation.description} aria-busy={!practice && engine.isStreaming}>
              <span>{practice ? "?" : evaluation.text}</span>
              <div className="vertical-eval-track" style={{ flexDirection: isFlipped ? "column-reverse" : "column" }}>
                <div className="black-eval" style={{ height: `${practice ? 50 : 100 - evaluation.percent}%` }} />
                <div className="white-eval" style={{ height: `${practice ? 50 : evaluation.percent}%` }} />
              </div>
            </div>
            <Board board={game.board} selectedSquare={game.selectedSquare} legalMoves={game.legalMoves} lastMove={game.lastMove} bestMove={practice ? practice.revealed ? practice.bestMove : null : showBestMove ? engine.bestMove : null} isFlipped={isFlipped} onSquareClick={square => game.handleSquareClick(square, playMove)} onDragEnd={playMove} disabled={practice?.solved || practice?.revealed} arrows={arrows} drawArrows={drawArrows} onDrawArrow={drawArrow} moveReview={practice ? null : review.currentReview} />
            <div className="board-toolbar" role="group" aria-label="Board actions">
              <div>
                <button className="icon-button" title="Flip board" onClick={() => setIsFlipped(value => !value)}>
                  <RotateCw size={16} />
                  <span className="sr-only">Flip board</span>
                </button>
                <button className={`icon-button draw-arrows-toggle ${drawArrows ? "active" : ""}`} title="Draw arrows" aria-pressed={drawArrows} onClick={() => { game.clearSelection(); setDrawArrows(value => !value); }}>
                  <MoveUpRight size={16} />
                  <span className="sr-only">Draw arrows</span>
                </button>
                <button className="icon-button" title="Clear arrows" disabled={!arrows.length && !drawArrows} onClick={() => setArrows([])}>
                  <X size={15} />
                  <span className="sr-only">Clear arrows</span>
                </button>
              </div>
              <div>
                {game.isVariation && !practice && <button className="icon-button" title="Return to game" onClick={() => game.restoreGame()}>
                  <RotateCcw size={15} />
                  <span className="sr-only">Return to game</span>
                </button>}
                <button className="icon-button" title="New board" disabled={!!practice} onClick={() => { game.resetBoard(); setNotice("Fresh board ready. Play either side to explore."); }}>
                  <Plus size={16} />
                  <span className="sr-only">New board</span>
                </button>
                <button className="icon-button" disabled={!game.originalGame.pgn} aria-label="Download original PGN" title="Download original PGN" onClick={exportPgn}><FileDown size={17} /></button>
              </div>
            </div>
          </div>
          {player(isFlipped ? "b" : "w")}
        </section>
        <aside className="analysis-column" aria-label={practice ? "Practice feedback" : "Engine analysis"}>
          <div className="analysis-actions">
            <button className="icon-button" aria-label="How analysis works" onClick={() => setHelpOpen(true)}><HelpCircle size={19} /></button>
            <button className="icon-button" aria-label="Sound effects" aria-pressed={sound.enabled} title={sound.enabled ? "Mute sound effects" : "Enable sound effects"} onClick={sound.toggle}>{sound.enabled ? <Volume2 size={19} /> : <VolumeX size={19} />}</button>
            <button className="icon-button theme-toggle" aria-label="Dark mode" aria-pressed={isDark} title={isDark ? "Switch to light mode" : "Switch to dark mode"} onClick={() => setIsDark(value => !value)}>{isDark ? <Sun size={19} /> : <Moon size={19} />}</button>
            <button className="primary-button import-trigger" onClick={() => setImportOpen(true)}>
              <Download size={17} />
              Import game
            </button>
          </div>
          <div className="board-tools" role="group" aria-label="Move navigation">
            <Controls currentMoveIndex={game.currentMoveIndex} lastMove={game.lastMove} moveHistoryLength={game.moveHistory.length} onPrev={game.goToPreviousMove} onNext={game.goToNextMove} onSelectMove={game.goToMove} disabled={!!practice} />
            <div className="board-note">
              <span>
                <span className="keycap">←</span>
                <span className="keycap">→</span>
                {' '}
                to navigate moves
              </span>
              <span>{drawArrows ? "Choose two squares, or drag, to draw" : "Right-drag to draw arrows"}</span>
            </div>
          </div>
          <div className="mode-tabs">
            <button className={!practice ? "active" : ""} onClick={() => { if (practice) endPractice(); }}>
              <Sparkles size={16} />
              Analysis
            </button>
            <button className={practice ? "active" : ""} disabled={!practice && (!engine.bestMove || engine.isStreaming)} onClick={() => { if (!practice) startPractice(); }}>
              <Target size={16} />
              Practice
            </button>
          </div>
          <div className="analysis-panels" role="region" aria-label={practice ? "Practice feedback panels" : "Analysis panels"} tabIndex={0}>
            {practice ? <>
              <section className="panel practice-panel">
                <div className="panel-heading">
                  <h2>
                    <Target size={18} />
                    Find the best move
                  </h2>
                  <span className="badge purple">YOUR TURN</span>
                </div>
                <div className="practice-symbol">{practice.solved ? <Trophy size={42} /> : <Lightbulb size={42} />}</div>
                <h3>{practice.solved ? "You found it!" : practice.revealed ? "Learn the continuation" : `${game.turn === "w" ? "White" : "Black"} to move`}</h3>
                <p className="muted">{practice.solved ? "Take a moment to understand why this move works." : practice.revealed ? "Follow the arrow on the board and consider the opponent’s reply." : "Look for checks, captures, and threats. Play your candidate on the board."}</p>
                {practice.feedback && <p className={practice.solved ? "practice-feedback correct" : "practice-feedback"} role="status">{practice.feedback}</p>}
                {practiceBest && <div className="practice-answer">{practiceBest}</div>}
                <span className="small muted">
                  {practice.attempts}
                  {' '}
                  {practice.attempts === 1 ? "attempt" : "attempts"}
                  {' '}
                  · Match Stockfish’s top choice
                </span>
                <div className="practice-actions">
                  {!practice.solved && !practice.revealed && <button className="secondary-button" onClick={() => setPractice({ ...practice, revealed: true })}>Reveal answer</button>}
                  <button className="primary-button" onClick={endPractice}>
                    Back to analysis
                    <ChevronRight size={16} />
                  </button>
                </div>
              </section>
              <section className="learning-note">
                <GraduationCap size={20} />
                <div>
                  <strong>Think first, reveal second.</strong>
                  <p>The move list and evaluation are hidden so you can work this position out yourself.</p>
                </div>
              </section>
            </> : <>
              <BestMovePanel bestMove={engine.bestMove} pvLine={engine.pvLine} lines={engine.lines} lineCount={lineCount} onLineCount={setLineCount} fen={game.fen} showBestMove={showBestMove} onToggle={() => setShowBestMove(value => !value)} onPlay={uci => playMove(uci.slice(0, 2), uci.slice(2, 4), uci[4])} isAnalyzing={engine.isStreaming} status={game.status} error={engine.error} />
              <MoveHistory gameTitle={headers.Event} moveHistory={game.moveHistory} currentMoveIndex={game.currentMoveIndex} onSelectMove={game.goToMove} reviews={review.reviews} />
              <EvalPanel analysis={engine.analysis} evaluation={evaluation} isAnalyzing={engine.isStreaming} error={engine.error} onRetry={engine.retryAnalysis} />
              <MoveReviewPanel move={game.lastMove} review={review.currentReview} isLoading={review.isLoading || review.isReviewing} error={review.error} onRetry={review.retryMove} onBefore={() => game.goToMove(game.currentMoveIndex - 1)} />
              <GameReviewPanel moves={game.moveHistory} reviews={review.reviews} currentIndex={game.currentMoveIndex} isReviewing={review.isReviewing} error={review.error} onReview={review.reviewGame} onStop={review.stopReview} onSelectMove={game.goToMove} />
              <section className="learning-note">
                <GraduationCap size={20} />
                <div>
                  <strong>Turn analysis into practice.</strong>
                  <p>Go to a position, switch to Practice, and find the engine’s top move without hints.</p>
                </div>
              </section>
            </>}
          </div>
        </aside>
      </div>
      <footer className="workspace-footer">
        <span>
          <FlaskConical size={14} />
          Made for your next better move.
        </span>
        <button className="text-button" onClick={() => { importGame(parsePgnGames(DEMO_PGN)[0]); }}>
          Explore the Opera Game
          <ChevronRight size={14} />
        </button>
      </footer>
    </main>
    {importOpen && <ImportGames onImport={importGame} onClose={() => setImportOpen(false)} />}
    {game.promotion && <Dialog titleId="promotion-title" onClose={game.clearSelection}>
      <h2 id="promotion-title">Promote your pawn</h2>
      <p>Choose your new piece.</p>
      <div className="promotion-options">{["q", "r", "b", "n"].map(piece => <button key={piece} aria-label={`Promote to ${{ q: "queen", r: "rook", b: "bishop", n: "knight" }[piece]}`} onClick={() => playMove(game.promotion.from, game.promotion.to, piece)}><img alt="" src={`/pieces/${game.promotion.color}${piece.toUpperCase()}.svg`} /></button>)}</div>
      <button className="text-button" onClick={game.clearSelection}>Cancel</button>
    </Dialog>}
    {helpOpen && <Dialog titleId="help-title" onClose={() => setHelpOpen(false)}>
      <div className="dialog-heading">
        <h2 id="help-title">A better way to review</h2>
        <button className="icon-button" aria-label="Close help" onClick={() => setHelpOpen(false)}><X size={19} /></button>
      </div>
      <ol className="help-steps">
        <li>
          <strong>Bring a game.</strong>
          <p>Use your Chess.com username, upload a PGN, or explore the demo.</p>
        </li>
        <li>
          <strong>Explore a position.</strong>
          <p>Click a move or use the arrow keys. Positive evaluation favors White; negative favors Black.</p>
        </li>
        <li>
          <strong>Try another idea.</strong>
          <p>Move pieces to explore a variation. Return to game restores the original moves.</p>
        </li>
        <li>
          <strong>Practice your thinking.</strong>
          <p>Wait for Stockfish, then switch to Practice. Find its top move before revealing the answer.</p>
        </li>
      </ol>
      <button className="primary-button" onClick={() => setHelpOpen(false)}>
        Got it
        <ChevronRight size={16} />
      </button>
    </Dialog>}
  </div>;
}
