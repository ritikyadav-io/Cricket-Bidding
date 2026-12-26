import assert from "node:assert/strict";
import { room } from "../rooms.mjs";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
const sql = new DatabaseSync(":memory:");
sql.exec(readFileSync("schema.sql", "utf8"));
const db = {
  prepare(s) {
    return {
      bind(...params) {
        return {
          first: () => sql.prepare(s).get(...params),
          run: () => ({ meta: sql.prepare(s).run(...params) }),
        };
      },
    };
  },
};
for (const store of [db, undefined])
  for (const snake of [true, false]) {
    const request = (m) => room(m, store);
    const a = await request({
      action: "create",
      players: ["A", "B", "C", "D"],
      host: 0,
      caller: 1,
      call: 0,
      shared: "",
      snake,
    });
    const id = a.id;
    const watch = await request({ id, action: "read" });
    assert(!watch.ticket && !watch.keys && !watch.key);
    const b = await request({ id, action: "join", ticket: a.ticket });
    assert(!b.ticket);
    await assert.rejects(request({ id, action: "join", ticket: a.ticket }));
    const keys = [a.key, b.key];
    const chat = await request({
      id,
      action: "chat",
      name: "Dariya",
      message: "hello",
    });
    assert(chat.chat[0].author.startsWith("Fan"));
    for (let index = 0; index < 4; index++) {
      const view = await request({ id, action: "read" });
      const pick = { action: "pick", id, index, player: view.players[index] };
      await assert.rejects(request(pick));
      await assert.rejects(request({ ...pick, key: keys[1 - view.turn] }));
      const races = await Promise.allSettled(
        [1, 2].map(() => request({ ...pick, key: keys[view.turn] })),
      );
      assert.equal(races.filter((x) => x.status === "fulfilled").length, 1);
    }
    const finish = { id, action: "finish", a: 51, b: 60, star: "A" };
    await assert.rejects(request(finish));
    const result = await request({ ...finish, key: b.key });
    assert.equal(result.result.winner, "Prime Mishra");
    await assert.rejects(request({ ...finish, key: a.key }));
  }
console.log("Room tests passed");
