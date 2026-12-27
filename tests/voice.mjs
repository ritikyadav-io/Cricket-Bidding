import { room } from "../rooms.mjs";
import assert from "node:assert/strict";
const { id } = await room(
  { action: "create", lobby: true, players: ["A", "B"] },
  null,
  { role: 2 },
);
const send = (action, fields = {}) =>
  room({ id, action, ...fields }, null, { role: -1 });
const voice = (voiceKey, kind, fields = {}) =>
  send("voice", { voiceKey, kind, ...fields });
const seats = [];
for (let i = 0; i < 6; i++) {
  const key = crypto.randomUUID();
  const r = await voice(key, "enter");
  assert.equal(r.speakers[i].muted, true);
  assert.ok(!JSON.stringify(r).includes(key));
  seats.push({ key, id: r.voiceSession.id });
}
await assert.rejects(voice(crypto.randomUUID(), "enter"));
const [a, b] = seats.sort((a, b) => (a.id < b.id ? -1 : 1));
await voice(a.key, "signal", { type: "offer", to: b.id, sdp: "v=0 private" });
assert.ok(!JSON.stringify(await send("read")).includes("private"));
assert.equal(
  (await send("read", { voiceKey: b.key })).voiceSession.inbox[a.id].sdp,
  "v=0 private",
);
await voice(a.key, "leave");
assert.equal((await send("read")).speakers.length, 5);
await assert.rejects(
  send("chat", { message: "x", clip: "data:text/html;base64,YQ==" }),
);
const clip = "data:audio/webm;base64,YQ==";
const sent = await send("chat", { message: "Voice message", clip });
assert.ok(!JSON.stringify(sent).includes(clip));
assert.equal(
  (await send("read", { clipId: sent.chat[0].clipId })).clipBody,
  clip,
);
console.log("Voice slots, signaling privacy and clip retrieval passed");
