const express = require("express");
const cors = require("cors");
const analyzeRoutes = require("./src/routes/analyzeRoutes");
const evalRoutes = require("./src/routes/evalRoutes");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: "32kb" }));

app.use("/api", analyzeRoutes);
app.use("/api", evalRoutes);

app.get("/", (req, res) => {
  res.send("Welcome to the Chess Analysis API");
});

app.get("/test-engine", async (req, res) => {
  try {
    const stockfish = require("./src/engine/StockfishManager");
    res.json({
      isReady: stockfish.isReady,
      isAnalyzing: stockfish.isAnalyzing,
      available: stockfish.isAvailable(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

if (require.main === module) {
  const server = app.listen(PORT, () => console.log(`Chess analysis server: http://localhost:${PORT}`));
  const shutdown = () => {
    require("./src/engine/StockfishManager").close();
    server.close();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

module.exports = app;
