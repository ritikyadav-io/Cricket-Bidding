import {poster,embedPoster} from "./poster.mjs";
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
const types = {
  js: "text/javascript",
  webmanifest: "application/manifest+json",
  html: "text/html",
  css: "text/css",
  png: "image/png",
  webp: "image/webp",
  woff2: "font/woff2",
  mp3: "audio/mpeg",
  ttf: "font/ttf",
};
const files = {};
for (const f of readdirSync("public")) {
  const type = types[f.split(".").pop()];
  if (!type) continue;
  let bytes = readFileSync("public/" + f);
  if(f==="index.html"){
    const data=await poster();
    files["/rivals.webp"]=["image/webp",data.toString("base64")];
    bytes=Buffer.from(embedPoster(bytes,data));
  }
  if (
    f === "regulars.js" &&
    !/^window.initialRegulars = \[\];\s*$/.test(bytes.toString())
  )
    throw Error("Refusing to publish private roster");
  files["/" + f] = [type, bytes.toString("base64")];
}
mkdirSync("dist/server", { recursive: true });
writeFileSync(
  "dist/server/index.js",
  readFileSync("transport.mjs", "utf8") +
    "\n" +
    readFileSync("planner.mjs", "utf8") +
    "\n" +
    readFileSync("access.mjs", "utf8") +
    "\n" + readFileSync("services.mjs","utf8") +
    "\n" +
    readFileSync("rooms.mjs", "utf8") +
    "\nconst files=" +
    JSON.stringify(files) +
    ";\n" +
    readFileSync("worker.mjs", "utf8"),
);
