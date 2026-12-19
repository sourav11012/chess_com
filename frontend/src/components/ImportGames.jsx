import { useEffect, useRef, useState } from "react";
import { Download, FileText, Upload, X, ChevronRight } from "lucide-react";
import { parsePgnGames } from "../utils/chess";
import { fetchArchives, fetchArchiveGames } from "../services/chessComService";

const DEFAULT_USERNAMES = ["JoJuGaMa", "shubhamidekar"];

function monthLabel(url) {
  const [year, month] = url.split("/").slice(-2);
  return new Date(Number(year), Number(month) - 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

export default function ImportGames({ onImport, onClose }) {
  const dialogRef = useRef(null);
  const requestRef = useRef(null);
  const [tab, setTab] = useState("chesscom");
  const [username, setUsername] = useState(() => {
    try { return localStorage.getItem("chesslab.username") || DEFAULT_USERNAMES[0]; }
    catch { return DEFAULT_USERNAMES[0]; }
  });
  const [pgn, setPgn] = useState("");
  const [archives, setArchives] = useState([]);
  const [archive, setArchive] = useState("");
  const [games, setGames] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    dialogRef.current.showModal();
    return () => requestRef.current?.abort();
  }, []);

  function changeUsername(name) {
    requestRef.current?.abort();
    setUsername(name); setArchives([]); setArchive(""); setGames([]);
    setError(""); setBusy(false); setSearched(false);
  }

  async function loadChessCom(url, name = username) {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setBusy(true);
    setError("");
    setGames([]);
    setSearched(false);
    try {
      let selected = url;
      if (!selected) {
        setArchives([]);
        setArchive("");
        const months = await fetchArchives(name, controller.signal);
        if (controller.signal.aborted) return;
        try { localStorage.setItem("chesslab.username", name.trim()); } catch { /* Storage is optional. */ }
        setArchives(months);
        selected = months[0];
      }
      setArchive(selected);
      const results = await fetchArchiveGames(selected, controller.signal);
      if (!controller.signal.aborted) {
        setGames(results.map(game => ({ pgn: game.pgn, headers: { White: game.white?.username, Black: game.black?.username }, date: game.end_time ? new Date(game.end_time * 1000).toLocaleDateString() : "", detail: `${game.time_class || "Chess"} · ${game.white?.rating || "?"} vs ${game.black?.rating || "?"}` })));
        setSearched(true);
      }
    } catch (err) { if (!controller.signal.aborted) setError(err.message); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }

  function loadPgn() {
    setError("");
    try {
      const imported = parsePgnGames(pgn);
      if (imported.length === 1) { onImport(imported[0]); onClose(); }
      else { setGames(imported); setSearched(true); }
    } catch (err) { setError(err.message); }
  }

  async function readFile(event) {
    const file = event.target.files[0];
    if (!file) return;
    setError("");
    setGames([]);
    setSearched(false);
    if (file.size > 2 * 1024 * 1024) { setError("Choose a PGN file smaller than 2 MB."); return; }
    try { setPgn(await file.text()); } catch { setError("This file could not be read. Try pasting the PGN instead."); }
  }

  function selectGame(game) {
    try { onImport(game.moves ? game : parsePgnGames(game.pgn)[0]); onClose(); }
    catch (err) { setError(err.message); }
  }

  function changeTab(next) {
    requestRef.current?.abort();
    setTab(next); setGames([]); setError(""); setBusy(false); setSearched(false);
  }

  return (
    <dialog ref={dialogRef} className="import-dialog" aria-labelledby="import-title" onCancel={onClose} onClick={event => { if (event.target === dialogRef.current) onClose(); }}>
      <div className="dialog-heading">
        <div>
          <span className="eyebrow">YOUR GAMES, YOUR PROGRESS</span>
          <h2 id="import-title">Bring your games to the board</h2>
        </div>
        <button className="icon-button" aria-label="Close import" onClick={onClose}><X size={20} /></button>
      </div>
      <p className="muted">Review what you played. Discover what you could play next.</p>
      <div className="segmented" role="tablist" aria-label="Import method">
        <button role="tab" aria-selected={tab === "chesscom"} className={tab === "chesscom" ? "active" : ""} onClick={() => changeTab("chesscom")}>
          <Download size={16} />
          {' '}
          Chess.com
        </button>
        <button role="tab" aria-selected={tab === "pgn"} className={tab === "pgn" ? "active" : ""} onClick={() => changeTab("pgn")}>
          <FileText size={16} />
          {' '}
          PGN file or text
        </button>
      </div>
      {tab === "chesscom" ? (
        <form onSubmit={event => { event.preventDefault(); loadChessCom(); }}>
          <label htmlFor="chess-username">Chess.com username</label>
          <div className="username-presets" role="group" aria-label="Quick usernames">
            {DEFAULT_USERNAMES.map(name => <button key={name} type="button" className="secondary-button" disabled={busy} aria-pressed={username.toLowerCase() === name.toLowerCase()} onClick={() => { changeUsername(name); loadChessCom(undefined, name); }}>{name}</button>)}
          </div>
          <div className="input-action">
            <input id="chess-username" value={username} disabled={busy} onChange={event => changeUsername(event.target.value)} placeholder="Your username" autoComplete="off" required maxLength={50} />
            <button className="primary-button" disabled={busy}>
              {busy ? "Loading..." : "Find games"}
              <ChevronRight size={16} />
            </button>
          </div>
          <p className="field-help">Public, completed games only. No login or password needed.</p>
          {archives.length > 0 && <>
            <label htmlFor="archive-month">Game archive</label>
            <select id="archive-month" value={archive} disabled={busy} onChange={event => loadChessCom(event.target.value)}>{archives.map(url => <option key={url} value={url}>{monthLabel(url)}</option>)}</select>
          </>}
        </form>
      ) : (
        <div>
          <label className="file-drop" htmlFor="pgn-file">
            <Upload size={24} />
            <strong>Choose a PGN file</strong>
            <span>One game or a whole collection · up to 2 MB</span>
            <input id="pgn-file" type="file" accept=".pgn,.txt" onChange={readFile} />
          </label>
          <label htmlFor="pgn-text">Or paste your PGN</label>
          <textarea id="pgn-text" value={pgn} onChange={event => { setPgn(event.target.value); setGames([]); setSearched(false); }} placeholder={'[Event "My Chess.com game"]\n[White "You"]\n[Black "Opponent"]\n\n1. e4 e5 2. Nf3 Nc6 ...'} rows={6} />
          <div className="pgn-footer">
            <a href="https://www.chess.com/games/archive" target="_blank" rel="noreferrer">Export games from Chess.com ↗</a>
            <button className="primary-button" onClick={loadPgn}>
              Load PGN
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
      {error && <p className="error-notice" role="alert">{error}</p>}
      {searched && <div className="import-results">
        <div className="section-label">{games.length ? `${games.length} games · choose one to analyze` : "No standard chess games in this month. Try another month."}</div>
        {games.map((game, index) => <button className="import-game" key={index} onClick={() => selectGame(game)}>
          <div>
            <strong>
              {game.headers.White || "White"}
              {' '}
              <span className="muted">vs</span>
              {' '}
              {game.headers.Black || "Black"}
            </strong>
            <span>
              {game.detail || `${game.moves.length} half-moves · ${game.headers.Result || "*"}`}
              {' '}
              {game.date || game.headers.Date || ""}
            </span>
          </div>
          <ChevronRight size={18} />
        </button>)}
      </div>}
    </dialog>
  );
}
