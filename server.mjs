import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { room } from "./rooms.mjs";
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
  if (req.url === "/api/room" && req.method === "POST") {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    try {
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 100000) throw Error("Request too large");
      }
      res.end(JSON.stringify(await room(JSON.parse(raw))));
    } catch (error) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: error.message }));
    }
    return;
  }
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
server.listen(
  Number(
    process.argv.includes("--port")
      ? process.argv[process.argv.indexOf("--port") + 1]
      : process.env.PORT || 3000,
  ),
  "0.0.0.0",
);
