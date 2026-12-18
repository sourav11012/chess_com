async function getJson(url, signal) {
  let response;
  try { response = await fetch(url, { signal }); } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("Could not reach Chess.com. Check your connection, or import a PGN file instead.");
  }
  if (response.status === 404) throw new Error("That Chess.com username was not found.");
  if (response.status === 429) throw new Error("Chess.com is busy. Wait a moment and try again.");
  if (!response.ok) throw new Error("Chess.com could not load these games. Try again shortly.");
  return response.json();
}

export async function fetchArchives(username, signal) {
  const name = username.trim();
  if (!/^[a-zA-Z0-9_-]{2,50}$/.test(name)) throw new Error("Enter your Chess.com username, without a URL or spaces.");
  const data = await getJson(`https://api.chess.com/pub/player/${encodeURIComponent(name.toLowerCase())}/games/archives`, signal);
  if (!Array.isArray(data.archives)) throw new Error("Chess.com returned an unexpected response. Try importing a PGN.");
  const archives = data.archives.filter(url => typeof url === "string" && /^https:\/\/api\.chess\.com\/pub\/player\/[a-zA-Z0-9_-]+\/games\/\d{4}\/\d{2}$/.test(url)).reverse();
  if (!archives.length) throw new Error("No completed games found. You can still import a PGN file.");
  return archives;
}

export async function fetchArchiveGames(url, signal) {
  if (!/^https:\/\/api\.chess\.com\/pub\/player\/[a-zA-Z0-9_-]+\/games\/\d{4}\/\d{2}$/.test(url)) throw new Error("Choose a valid game archive.");
  const data = await getJson(url, signal);
  if (!Array.isArray(data.games)) throw new Error("Chess.com returned an unexpected response.");
  return data.games.filter(game => game.rules === "chess" && typeof game.pgn === "string").sort((a, b) => b.end_time - a.end_time);
}
