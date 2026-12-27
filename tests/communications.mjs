import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import WebSocket from "ws";
const port = 43128;
const server = spawn(process.execPath, ["server.mjs", "--port", port]);
try {
  const url = "http://127.0.0.1:" + port;
  for (let i = 0; i < 40; i++) {
    try {
      await fetch(url);
      break;
    } catch {
      await new Promise((done) => setTimeout(done, 50));
    }
  }
  let id;
  async function send(action, fields = {}) {
    const res = await fetch(url + "/api/room", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action, ...fields }),
    });
    return res.json();
  }
  const a = await send("create", {
    host: 0,
    call: 1,
    caller: 1,
    shared: "",
    players: ["A", "B"],
  });
  id = a.id;
  const b = await send("join", { ticket: a.ticket });
  const ws = new WebSocket(url.replace("http", "ws") + "/api/ws?id=" + id);
  await once(ws, "open", { signal: AbortSignal.timeout(3000) });
  const event = once(ws, "message", { signal: AbortSignal.timeout(3000) });
  const chat = await send("chat", { name: "Guest", message: "Good luck" });
  assert.equal(Number((await event)[0]), chat.version);
  ws.close();
  assert.equal(
    (await send("read", { key: b.key })).chat.at(-1).message,
    "Good luck",
  );
  const secret = crypto.randomUUID();
  const invite = await send("huddle", { secret, name: "Supporter" });
  assert.equal(invite.huddle.name, "Fan · Supporter");
  const guest = await send("read");
  assert.equal(guest.huddle.id, invite.huddle.id);
  assert.ok(!JSON.stringify(guest).includes(secret));
  assert.ok((await send("dismissCall", { secret: "wrong" })).error);
  assert.ok((await send("huddle", { secret, name: "Other" })).error);
  await send("dismissCall", { secret });
  assert.equal((await send("read")).huddle, undefined);
  const offer = await send("video", {
    kind: "offer",
    key: a.key,
    sdp: "example",
  });
  const session = offer.video.id;
  assert.equal((await send("read")).video, undefined);
  assert.ok(
    (await send("video", { kind: "answer", session, sdp: "fake" })).error,
  );
  assert.ok(
    (await send("video", { kind: "answer", session, key: a.key, sdp: "fake" }))
      .error,
  );
  assert.equal((await send("read", { key: b.key })).video.offer, "example");
  await send("video", { kind: "answer", session, key: b.key, sdp: "accepted" });
  assert.equal((await send("read", { key: a.key })).video.answer, "accepted");
  await send("video", { kind: "end", session, key: b.key });
  assert.equal((await send("read", { key: a.key })).video, undefined);
  console.log(
    "Socket notifications, chat, captain signaling and privacy passed",
  );
} finally {
  server.kill();
}
