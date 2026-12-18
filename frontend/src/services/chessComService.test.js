import { fetchArchives, fetchArchiveGames } from "./chessComService";

afterEach(() => { delete global.fetch; });
test("uses the public username API and sorts archives newest first", async () => {
  const archives = ["https://api.chess.com/pub/player/sourav/games/2025/01", "https://api.chess.com/pub/player/sourav/games/2025/02"];
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ archives: [...archives, "https://example.com/other"] }) });
  expect(await fetchArchives(" Sourav ")).toEqual(archives.reverse());
  expect(global.fetch.mock.calls[0][0]).toContain("/sourav/games/archives");
  await expect(fetchArchives("https://chess.com/user/me")).rejects.toThrow("username");
});
test("filters unsupported chess variants and returns newest games first", async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ games: [{ rules: "chess", pgn: "1. e4 *", end_time: 1 }, { rules: "chess960", pgn: "1. e4 *", end_time: 2 }, { rules: "chess", pgn: "1. d4 *", end_time: 3 }] }) });
  const games = await fetchArchiveGames("https://api.chess.com/pub/player/sourav/games/2025/01");
  expect(games.map(game => game.end_time)).toEqual([3, 1]);
});
test("explains account, rate-limit, and network failures", async () => {
  global.fetch = jest.fn().mockResolvedValue({ status: 404, ok: false });
  await expect(fetchArchives("sourav")).rejects.toThrow("not found");
  global.fetch.mockResolvedValue({ status: 429, ok: false });
  await expect(fetchArchives("sourav")).rejects.toThrow("busy");
  global.fetch.mockRejectedValue(new TypeError("Failed to fetch"));
  await expect(fetchArchives("sourav")).rejects.toThrow("PGN file");
});
