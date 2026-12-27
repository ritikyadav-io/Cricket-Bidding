import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { room } from "../rooms.mjs";
import { dashboard } from "../access.mjs";
import { report } from "../report.mjs";
const sql = new DatabaseSync(":memory:");
for (const p of ["schema", "owner", "members", "planner", "indexes"])
  sql.exec(readFileSync(p + ".sql", "utf8"));
let queries = 0;
const db = {
  prepare(query) {
    queries++;
    const stmt = sql.prepare(query);
    return {
      all: () => ({ results: stmt.all() }),
      bind: (...v) => ({
        first: () => stmt.get(...v),
        run: () => ({ meta: stmt.run(...v) }),
      }),
    };
  },
};
const create = {
  action: "create",
  lobby: true,
  players: ["O'Brien", "B"],
  requestId: randomUUID(),
};
const owner = { role: 2 };
const first = await room(create, db, owner);
assert.equal((await room(create, db, owner)).ticket, first.ticket);
const play = (role, action, fields = {}) =>
  room({ id: first.id, action, ticket: first.ticket, ...fields }, db, { role });
for (const role of [0, 1]) await play(role, "join");
const toss = { call: 0, requestId: randomUUID() };
const other = {call:1,requestId:randomUUID()};
const race = await Promise.allSettled([
  play(1,"toss",toss),play(0,"toss",other)
]);
assert.equal(race.filter(r=>r.status==="fulfilled").length,1);
const flip = race.find(r=>r.status==="fulfilled").value;
assert.equal((await play(-1,"read")).first,flip.first);
assert.equal((await play(flip.caller,"toss",flip.caller ? toss : other)).face, flip.face);
const pick = { index: 0, player: "O'Brien", requestId: randomUUID() };
const selected = await play(flip.first, "pick", pick);
const again = await play(flip.first, "pick", pick);
assert.equal(again.version, selected.version);
assert.equal(again.picks.length, 1);
const chat = { name: "Fan", message: "Great catch", requestId: randomUUID() };
await play(-1, "chat", chat);
assert.equal((await play(-1, "chat", chat)).chat.length, 1);
for (let i = 0; i < 15; i++)
  await room({ ...create, requestId: randomUUID() }, db, owner);
queries = 0;
const dash = await dashboard({ action: "panel" }, { DB: db }, owner);
assert.equal(queries, 2);
assert.equal(dash.matches.length, 16);
assert.equal(dash.matches[0].count, 4);
assert.ok(!JSON.stringify(dash).includes(first.ticket));
assert.equal(
  (await report([{ winner: "Prime Dariya" }, { winner: "Tie" }]))[0].percentage,
  50,
);
assert.equal((await report([]))[0].percentage, 0);
console.log(
  "Retry deduplication, dashboard query count and DuckDB report passed",
);
