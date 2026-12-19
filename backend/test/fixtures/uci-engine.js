const readline = require("node:readline");
let bestMove = "e2e4", timer, fullmove, multiPV = 1;
readline.createInterface({ input: process.stdin }).on("line", command => {
  if (command === "uci") process.stdout.write("id name Test UCI engine\nuciok\n");
  if (command === "isready") process.stdout.write("readyok\n");
  if (command.startsWith("setoption name MultiPV value ")) multiPV = Number(command.split(" ").at(-1));
  if (command.startsWith("position fen ")) {
    bestMove = command.split(" ")[3] === "b" ? "e7e5" : "e2e4";
    fullmove = command.split(" ").at(-1);
  }
  if (command.startsWith("go ")) {
    if (fullmove === "999") { process.exit(1); return; }
    bestMove = command.match(/searchmoves (\S+)/)?.[1] || bestMove;
    const alternatives = bestMove.startsWith("e7") ? [bestMove, "d7d5", "g8f6", "c7c5", "b8c6"] : [bestMove, "d2d4", "g1f3", "c2c4", "b1c3"];
    process.stdout.write(`info depth 1 multipv 1 score cp 20 pv ${bestMove.slice(0, 2)}`);
    process.stdout.write(`${bestMove.slice(2)}\n`);
    for (let rank = 2; rank <= multiPV; rank++) process.stdout.write(`info depth 1 multipv ${rank} score cp ${20 - rank * 5} pv ${alternatives[rank - 1]}\n`);
    if (multiPV > 1) process.stdout.write(`info depth 2 multipv 2 score mate 3 pv ${alternatives[1]}\n`);
    process.stdout.write(`info depth 2 multipv 1 score mate 3 pv ${bestMove}\n`);
    for (let rank = 3; rank <= multiPV; rank++) process.stdout.write(`info depth 2 multipv ${rank} score cp ${20 - rank * 5} pv ${alternatives[rank - 1]}\n`);
    if (multiPV > 1) process.stdout.write(`info depth 3 multipv 2 score cp 99 pv ${alternatives[1]}\n`);
    timer = setTimeout(() => process.stdout.write(`bestmove ${bestMove}\n`), 40);
  }
  if (command === "stop") { clearTimeout(timer); process.stdout.write(`bestmove ${bestMove}\n`); }
  if (command === "quit") process.exit(0);
});
