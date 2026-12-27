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
