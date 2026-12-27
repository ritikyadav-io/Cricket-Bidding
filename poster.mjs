import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

export const posterURL = "https://prime-duel-cricket-726.lustrousbegonia8.chatgpt.site/rivals.webp";
const posterHash = "dd86dc4cef0e1197a66fa5d6186d2c54155b7b9488ea1f2e2b49b534ed00dc53";
let cached;

async function load() {
  if (process.env.PRIME_POSTER) return readFile(process.env.PRIME_POSTER);
  const res = await fetch(posterURL, {signal: AbortSignal.timeout(8000)});
  if (!res.ok) throw Error("Poster download failed");
  const data = Buffer.from(await res.arrayBuffer());
  if (createHash("sha256").update(data).digest("hex") !== posterHash)
    throw Error("Unexpected poster. Verify the new artwork before updating the checksum.");
  return data;
}
export function poster() {
  return cached ??= load().catch(err => {
    cached = null;
    throw err;
  });
}
export function embedPoster(html, data) {
  return html.toString().replace(/<link rel="preload" href="[^"]+" as="image"[^>]*>/,"")
    .replace('src="'+posterURL+'"', 'src="data:image/webp;base64,'+data.toString("base64")+'"');
}
