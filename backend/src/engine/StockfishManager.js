const { spawn } = require("node:child_process");
const { existsSync, readdirSync } = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");
const EventEmitter = require("node:events");
const { Chess } = require("chess.js");

class StockfishManager extends EventEmitter {
  constructor(command) {
    super();
    this.command = command;
    this.engine = null;
    this.isReady = false;
    this.isAnalyzing = false;
    this.readyPromise = null;
    this.pending = [];
    this.running = false;
    this.cache = new Map();
  }

  engineCommand() {
    if (this.command) return this.command;
    if (process.env.STOCKFISH_PATH) return [process.env.STOCKFISH_PATH];
    const root = path.join(__dirname, "../../node_modules/stockfish");
    for (const dir of [path.join(root, "src"), path.join(root, "bin"), root]) {
      if (!existsSync(dir)) continue;
      const files = readdirSync(dir);
      const file = files.find(name => /^stockfish.*lite.*single.*\.js$/.test(name)) || files.find(name => name === "stockfish.js");
      if (file) return [process.execPath, path.join(dir, file)];
    }
    const native = path.join(__dirname, "../../stockfish/stockfish");
    if (existsSync(native)) return [native];
    throw new Error("Stockfish is not installed. Run npm run setup-engine in backend, then retry analysis.");
  }

  isAvailable() {
    try { const [command] = this.engineCommand(); return !path.isAbsolute(command) || existsSync(command); } catch { return false; }
  }

  sendCommand(command) {
    if (this.engine?.stdin.writable) this.engine.stdin.write(`${command}\n`);
  }

  initialize() {
    if (this.isReady) return Promise.resolve();
    if (this.readyPromise) return this.readyPromise;
    const [command, ...args] = this.engineCommand();
    const engine = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] });
    this.engine = engine;
    const lines = readline.createInterface({ input: engine.stdout });
    lines.on("line", line => this.emit("line", line));
    let stderr = "";
    engine.stderr.on("data", data => { stderr = (stderr + data).slice(-500); });
    const failed = error => {
      if (this.engine !== engine) return;
      this.engine = null;
      this.isReady = false;
      this.readyPromise = null;
      lines.close();
      engine.kill();
      this.emit("engine-failure", error);
    };
    engine.on("error", () => failed(new Error("Stockfish could not start. Check STOCKFISH_PATH or run npm run setup-engine.")));
    engine.stdin.on("error", () => failed(new Error("Stockfish disconnected. Retry analysis.")));
    engine.on("exit", () => failed(new Error(`Stockfish stopped unexpectedly. Retry analysis.${stderr ? ` ${stderr.trim()}` : ""}`)));
    this.readyPromise = new Promise((resolve, reject) => {
      const cleanup = () => { clearTimeout(timer); this.off("line", onLine); this.off("engine-failure", onFailure); };
      const onFailure = error => { cleanup(); reject(error); };
      const onLine = line => {
        if (line === "uciok") {
          this.sendCommand("setoption name Threads value 1");
          this.sendCommand("setoption name Hash value 64");
          this.sendCommand("isready");
        }
        if (line === "readyok") { this.isReady = true; cleanup(); resolve(); }
      };
      const timer = setTimeout(() => failed(new Error("Stockfish took too long to start. Retry analysis.")), 15000);
      this.on("line", onLine);
      this.on("engine-failure", onFailure);
      this.sendCommand("uci");
    });
    return this.readyPromise;
  }

  analyze(fen, options = {}, onUpdate, signal) {
    if (signal?.aborted) return Promise.reject(new Error("Analysis cancelled"));
    options = options || {};
    try {
      const chess = new Chess(fen);
      fen = chess.fen();
      const legalMoves = chess.moves({ verbose: true }).map(move => `${move.from}${move.to}${move.promotion || ""}`);
      if (options.searchMoves && (!Array.isArray(options.searchMoves) || !options.searchMoves.length || options.searchMoves.some(move => !legalMoves.includes(move)))) {
        throw new Error("Search moves must be legal moves in this position");
      }
      options = {
        ...options,
        depth: Number.isInteger(options.depth) ? Math.max(1, Math.min(30, options.depth)) : 20,
        timeLimitMs: Number.isInteger(options.timeLimitMs) ? Math.max(100, Math.min(5000, options.timeLimitMs)) : 2500,
        multiPV: Number.isInteger(options.multiPV) ? Math.max(1, Math.min(5, options.multiPV)) : 1,
        searchMoves: options.searchMoves ? [...new Set(options.searchMoves)].sort() : undefined,
      };
    } catch (error) { return Promise.reject(error); }
    const key = JSON.stringify([fen, options.depth, options.timeLimitMs, options.multiPV, options.searchMoves]);
    const findCached = () => this.cache.get(key) || [...this.cache.values()].find(entry => entry.fen === fen
      && JSON.stringify(entry.options.searchMoves) === JSON.stringify(options.searchMoves)
      && entry.result.depth >= options.depth && entry.options.multiPV >= options.multiPV);
    const run = async () => {
      if (signal?.aborted) throw new Error("Analysis cancelled");
      const cached = findCached();
      if (cached) {
        const result = { ...cached.result, lines: cached.result.lines.slice(0, options.multiPV) };
        onUpdate?.(result);
        if (signal?.aborted) throw new Error("Analysis cancelled");
        return result;
      }
      await this.initialize();
      if (signal?.aborted) throw new Error("Analysis cancelled");
      const result = await this.search(fen, options, onUpdate, signal);
      if (result.bestMove && (result.depth >= 8 || result.mate != null)) {
        this.cache.set(key, { fen, options, result });
        if (this.cache.size > 128) this.cache.delete(this.cache.keys().next().value);
      }
      return result;
    };
    if (findCached()) return run();
    return new Promise((resolve, reject) => {
      const task = { run, resolve, reject, priority: options.priority || 0, signal };
      task.cancel = () => {
        const index = this.pending.indexOf(task);
        if (index >= 0) { this.pending.splice(index, 1); reject(new Error("Analysis cancelled")); }
      };
      this.pending.push(task);
      signal?.addEventListener("abort", task.cancel, { once: true });
      queueMicrotask(() => this.drainQueue());
    });
  }

  async drainQueue() {
    if (this.running) return;
    this.running = true;
    while (this.pending.length) {
      this.pending.sort((a, b) => b.priority - a.priority);
      const task = this.pending.shift();
      task.signal?.removeEventListener("abort", task.cancel);
      try { task.resolve(await task.run()); } catch (error) { task.reject(error); }
    }
    this.running = false;
  }

  search(fen, options, onUpdate, signal) {
    const { depth, timeLimitMs: time, multiPV } = options;
    const lineCount = Math.max(1, Math.min(multiPV, options.searchMoves?.length || new Chess(fen).moves().length));
    return new Promise((resolve, reject) => {
      let analysis = { depth: 0, scoreCp: null, mate: null, pvLine: [], lines: [] };
      const groups = new Map();
      this.isAnalyzing = true;
      const cleanup = () => {
        clearTimeout(timer); this.off("line", onLine); this.off("engine-failure", onFailure);
        signal?.removeEventListener("abort", onAbort); this.isAnalyzing = false;
      };
      const onFailure = error => { cleanup(); reject(error); };
      const onAbort = () => this.sendCommand("stop");
      const onLine = line => {
        if (line.startsWith("info ")) {
          const score = line.match(/\bscore (cp|mate) (-?\d+)/);
          const depthMatch = line.match(/\bdepth (\d+)/);
          if (score && depthMatch && !/\b(lowerbound|upperbound)\b/.test(line)) {
            const depth = Number(depthMatch[1]);
            const rank = Number(line.match(/\bmultipv (\d+)/)?.[1] || 1);
            if (rank < 1 || rank > lineCount || depth < analysis.depth) return;
            const candidate = { rank, depth, scoreCp: score[1] === "cp" ? Number(score[2]) : null, mate: score[1] === "mate" ? Number(score[2]) : null, pvLine: line.match(/\bpv (.+)/)?.[1].trim().split(/\s+/) || [] };
            if (!groups.has(depth)) groups.set(depth, new Map());
            const group = groups.get(depth);
            group.set(rank, candidate);
            if (group.size === lineCount) {
              const lines = [...group.values()].sort((a, b) => a.rank - b.rank);
              analysis = { ...lines[0], lines };
              if (!signal?.aborted) onUpdate?.(analysis);
            }
          }
        }
        if (line.startsWith("bestmove ")) {
          cleanup();
          if (signal?.aborted) { reject(new Error("Analysis cancelled")); return; }
          const move = line.split(/\s+/)[1];
          resolve({ ...analysis, bestMove: /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move) ? move : null });
        }
      };
      const timer = setTimeout(() => {
        onFailure(new Error("Stockfish timed out. Retry analysis."));
        this.close();
      }, time + 5000);
      this.on("line", onLine);
      this.on("engine-failure", onFailure);
      signal?.addEventListener("abort", onAbort, { once: true });
      this.sendCommand(`setoption name MultiPV value ${multiPV}`);
      this.sendCommand(`position fen ${fen}`);
      this.sendCommand(`go depth ${depth} movetime ${time}${options.searchMoves ? ` searchmoves ${options.searchMoves.join(" ")}` : ""}`);
    });
  }

  close() {
    const engine = this.engine;
    this.engine = null; this.isReady = false; this.readyPromise = null;
    this.cache.clear();
    if (engine) { engine.kill(); this.emit("engine-failure", new Error("Engine closed")); }
  }
}

module.exports = new StockfishManager();
module.exports.StockfishManager = StockfishManager;
