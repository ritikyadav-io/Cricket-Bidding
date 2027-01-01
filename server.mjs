import {relay} from "./room-relay.mjs";
import {poster,embedPoster} from "./poster.mjs";
import { WebSocketServer } from "ws";
import {
  subscribe,
  publish,
  scores,
  leagueFeed,
  conditions,
} from "./transport.mjs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { room } from "./rooms.mjs";
const types = {
  js: "text/javascript",
  html: "text/html",
  css: "text/css",
  png: "image/png",
  webp: "image/webp",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  woff2: "font/woff2",
  mp3: "audio/mpeg",
  ttf: "font/ttf",
  webmanifest: "application/manifest+json",
};
const hosted=Boolean(process.env.VERCEL || process.env.PRIME_RELAY==="1");
const server = createServer(async (req, res) => {
  // Static files in public/ win over Node routes on Vercel.
  if (hosted && req.url.split("?")[0]==="/api/regulars") req.url="/regulars.js";
  if (hosted && await relay(req,res))return;
  if (req.url.startsWith("/api/weather?")) {
    const result = await conditions(new URL(req.url, "http://localhost"));
    res.writeHead(result.status, Object.fromEntries(result.headers));
    res.end(await result.text());
    return;
  }
  if (req.url === "/api/scores" || req.url.startsWith("/api/league/")) {
    const feed = await (req.url === "/api/scores"
      ? scores()
      : leagueFeed(req.url.slice(12)));
    res.writeHead(feed.status, Object.fromEntries(feed.headers));
    res.end(await feed.text());
    return;
  }
  if (req.url === "/api/team") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        error: "Admin sign-in is available on the hosted app.",
      }),
    );
    return;
  }
  if (["/api/room", "/match-sync"].includes(req.url) && req.method === "POST") {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    try {
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 100000) throw Error("Request too large");
      }
      const m = JSON.parse(raw);
      const result = await room(m);
      if (m.action !== "read") publish(result);
      res.end(JSON.stringify(result));
    } catch (error) {
      res.statusCode = 400;
      res.end(
        JSON.stringify({
          error: error.publicMessage
            ? error.message
            : "Check the request and try again.",
        }),
      );
    }
    return;
  }
  const file = req.url.split("?")[0].slice(1) || "index.html";
  try {
    if (!/^[\w.-]+$/.test(file) || !Object.hasOwn(types, file.split(".").pop()))
      throw Error();
    if(file==="rivals.webp"){
      const image=await poster();
      res.writeHead(200,{"Content-Type":"image/webp","Cache-Control":"no-cache"});
      return res.end(image);
    }
    let bytes =
      file === "regulars.js" && process.env.PUBLIC_LINEUP
        ? "window.initialRegulars=" +
          JSON.stringify(JSON.parse(process.env.PUBLIC_LINEUP)) +
          ";"
        : await readFile(new URL("./public/" + file, import.meta.url));
    if(file==="index.html"){
      if(hosted)bytes=bytes.toString().replace('src="regulars.js"', 'src="/api/regulars"');
      // A slow poster host must not hold the entire first page for eight seconds.
      // The original markup can fetch the artwork while scripts load.
      let timer;
      try {
        const image=await Promise.race([
          poster(), new Promise(resolve=>{timer=setTimeout(resolve,900)})
        ]);
        if(image)bytes=embedPoster(bytes,image);
      }
      catch { console.warn("Using the browser poster URL. Set PRIME_POSTER for offline startup."); }
      finally { clearTimeout(timer); }
    }
    res.writeHead(200, {
      "Content-Type": types[file.split(".").pop()],
      "Cache-Control": "no-cache",
    });
    res.end(bytes);
  } catch {
    res.writeHead(404, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(await readFile(new URL("./public/404.html", import.meta.url)));
  }
});
server.listen(
  Number(
    process.argv.includes("--port")
      ? process.argv[process.argv.indexOf("--port") + 1]
      : process.env.PORT || 3000,
  ),
  "0.0.0.0",
);

const sockets = new WebSocketServer({
  server,
  path: "/api/ws",
  maxPayload: 128,
});
sockets.on("connection", (ws, req) => {
  const id = new URL(req.url, "http://localhost").searchParams.get("id");
  if (!/^[a-f0-9-]{36}$/.test(id)) return ws.close();
  subscribe(id, ws);
});
