const listeners = new Map();
export function subscribe(id, socket) {
  const clients = listeners.get(id) || new Set();
  listeners.set(id, clients);
  clients.add(socket);
  function drop() {
    clients.delete(socket);
    if (!clients.size) listeners.delete(id);
  }
  socket.addEventListener("close", drop);
  socket.addEventListener("error", drop);
}
export function publish(result) {
  for (const socket of listeners.get(result.id) || []) {
    try {
      socket.send(String(result.version));
    } catch {
      socket.close();
    }
  }
}
let cachedFeed;
export async function scores() {
  if (!cachedFeed || Date.now() - cachedFeed.time > 120000) {
    try {
      const response = await fetch(
        "https://static.cricinfo.com/rss/livescores.xml",
        { signal: AbortSignal.timeout(7000) },
      );
      const xml = await response.text();
      if (!response.ok || !xml.includes("<channel>")) throw Error();
      cachedFeed = { time: Date.now(), xml };
    } catch {
      if (!cachedFeed) return new Response("Feed unavailable", { status: 503 });
    }
  }
  return new Response(cachedFeed.xml, {
    headers: {
      "Content-Type": "application/xml",
      "Cache-Control": "public,max-age=60",
    },
  });
}
const leagueCache = new Map();
export async function leagueFeed(id) {
  if (!["8048", "8044", "8604", "8653", "8674", "8660"].includes(id))
    return new Response(null, { status: 404 });
  let item = leagueCache.get(id);
  if (!item || Date.now() - item.at > 90000) {
    try {
      const res = await fetch(
        "https://site.api.espn.com/apis/site/v2/sports/cricket/" +
          id +
          "/scoreboard",
        { signal: AbortSignal.timeout(8000) },
      );
      const data = await res.json();
      if (!res.ok || String(data.leagues[0].id) !== id) throw Error();
      item = {
        at: Date.now(),
        league: data.leagues[0].name,
        games: data.events
          .filter(
            (e) => e?.id && e.date && e.competitions?.[0]?.competitors?.length,
          )
          .map((e) => {
            const c = e.competitions[0];
            return {
              id: e.id,
              date: e.date,
              name: e.name,
              venue: c.venue?.fullName,
              status: e.status?.type?.detail,
              state: e.status?.type?.state,
              note: c.notes?.[0]?.headline,
              teams: c.competitors.map((t) => ({
                name: t.team.displayName,
                score: t.score,
                winner: t.winner,
                innings: t.linescores
                  ?.filter((l) => l.isBatting)
                  .map((l) => ({
                    runs: l.runs,
                    wickets: l.wickets,
                    overs: l.overs,
                  })),
              })),
            };
          }),
      };
      leagueCache.set(id, item);
    } catch {
      if (!item) return new Response(null, { status: 503 });
    }
  }
  return Response.json(item, {
    headers: { "Cache-Control": "public,max-age=60" },
  });
}
