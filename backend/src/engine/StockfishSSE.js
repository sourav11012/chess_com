const stockfish = require("./StockfishManager");

function startEvalStream(fen, res, multiPV = 3) {
  const controller = new AbortController();
  res.on("close", () => controller.abort());
  const write = (event, data) => {
    if (!res.destroyed && !res.writableEnded) res.write(`${event ? `event: ${event}\n` : ""}data: ${JSON.stringify(data)}\n\n`);
  };
  stockfish.analyze(fen, { multiPV, priority: 1 }, data => write(null, data), controller.signal)
    .then(result => write("bestmove", result))
    .catch(error => { if (!controller.signal.aborted) write("engine-error", { error: error.message }); })
    .finally(() => { if (!res.destroyed) res.end(); });
}

module.exports = { startEvalStream };
