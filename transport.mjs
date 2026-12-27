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
export async function conditions(url) {
  const params = new URL(url).searchParams;
  const city = params.get("city")?.trim();
  const lat = Number(params.get("lat")),
    lon = Number(params.get("lon"));
  if (
    city
      ? city.length < 2 || city.length > 70
      : !params.get("lat") ||
        !params.get("lon") ||
        !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)
  )
    return new Response(null, { status: 400 });
  const coords = "latitude=" + lat.toFixed(2) + "&longitude=" + lon.toFixed(2);
  const endpoint = city
    ? "https://geocoding-api.open-meteo.com/v1/search?name=" +
      encodeURIComponent(city) +
      "&count=5"
    : params.has("air")
      ? "https://air-quality-api.open-meteo.com/v1/air-quality?" +
        coords +
        "&current=us_aqi"
      : "https://api.open-meteo.com/v1/forecast?" +
        coords +
        "&current=temperature_2m,wind_speed_10m&daily=precipitation_probability_max,temperature_2m_max&timezone=auto";
  try {
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw Error();
    const data = await res.json();
    return Response.json(data, {
      headers: { "Cache-Control": "private, max-age=600" },
    });
  } catch {
    return Response.json(
      { error: "Weather service unavailable" },
      { status: 503 },
    );
  }
}
