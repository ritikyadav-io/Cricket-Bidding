import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { WebSocketServer } from "ws";
const types = {
  js: "text/javascript",
  html: "text/html",
  css: "text/css",
  png: "image/png",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  woff2: "font/woff2",
  ttf: "font/ttf",
  webmanifest: "application/manifest+json",
};
const server = createServer(async (req, res) => {
  const file = req.url.split("?")[0].slice(1) || "index.html";
  try {
    if (!/^[\w.-]+$/.test(file) || !Object.hasOwn(types, file.split(".").pop()))
      throw Error();
    const bytes = await readFile(new URL("./public/" + file, import.meta.url));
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
const rooms = new Map();
const ws = new WebSocketServer({ server, path: "/room", maxPayload: 65536 });
ws.on("connection", (socket) => {
  socket.on("error", () => socket.terminate());
  const id = randomUUID();
  let room,
    last = 0;
  const send = (s, m) => {
    if (s.readyState === 1) s.send(JSON.stringify(m));
  };
  const broadcast = (m) => room.members.forEach((s) => send(s, m));
  socket.on("message", (data) => {
    let m;
    try {
      m = JSON.parse(data);
    } catch {
      return;
    }
    if (!m || typeof m !== "object") return;
    if (!room) {
      if (m.type === "start") {
        const code = randomUUID();
        room = { code, host: socket, members: new Map() };
        rooms.set(code, room);
      } else if (
        m.type === "join" &&
        rooms.has(m.code) &&
        rooms.get(m.code).members.size < 32
      ) {
        room = rooms.get(m.code);
      } else return socket.close(4001);
      room.members.set(id, socket);
      send(socket, { type: "ready", code: room.code, id });
      if (room.board) send(socket, room.board);
      if (socket !== room.host) send(room.host, { type: "peer", id });
      return broadcast({ type: "count", n: room.members.size - 1 });
    }
    if (
      m.type === "board" &&
      socket === room.host &&
      typeof m.text === "string"
    ) {
      room.board = { type: "board", text: m.text };
      return broadcast(room.board);
    }
    if (m.type === "signal") {
      const target = socket === room.host ? room.members.get(m.to) : room.host;
      if (target) send(target, { type: "signal", from: id, value: m.value });
    }
    if (
      m.type === "chat" &&
      typeof m.text === "string" &&
      Date.now() - last > 300
    ) {
      last = Date.now();
      broadcast({
        type: "chat",
        text:
          (socket === room.host ? "Host" : "Fan " + id.slice(0, 4)) +
          " · " +
          m.text.slice(0, 250),
      });
    }
  });
  socket.on("close", () => {
    if (!room) return;
    room.members.delete(id);
    if (socket === room.host) {
      rooms.delete(room.code);
      room.members.forEach((s) => s.close(4001));
    } else {
      send(room.host, { type: "left", id });
      broadcast({ type: "count", n: room.members.size - 1 });
    }
  });
});
server.listen(Number(process.env.PORT || 3000), "0.0.0.0");
