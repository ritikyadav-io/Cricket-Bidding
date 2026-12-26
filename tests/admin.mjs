import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { room } from "../rooms.mjs";
import { dashboard, identity } from "../access.mjs";
const sql = new DatabaseSync(":memory:");
for (const file of ["schema.sql", "members.sql"])
  sql.exec(readFileSync(file, "utf8"));
const db = {
  prepare(s) {
    const stmt = sql.prepare(s);
    return {
      all: () => ({ results: stmt.all() }),
      bind(...v) {
        return {
          run: () => ({ meta: stmt.run(...v) }),
          first: () => stmt.get(...v),
        };
      },
    };
  },
};
const emails = ["a@example.org", "b@example.org", "c@example.org"];
const env = {
  DB: db,
  PRIME_ADMINS: JSON.stringify(emails),
  PRIME_SQUAD: '["Player A"]',
};
const [a, b, c, visitor] = [...emails, "nobody@example.org"].map((email) =>
  identity(
    new Request("https://example.org", {
      headers: {
        "oai-authenticated-user-id": "id-" + email,
        "oai-authenticated-user-email": email,
      },
    }),
    env,
  ),
);
assert.deepEqual(
  [a, b, c, visitor].map((x) => x.role),
  [0, 1, 2, -1],
);
const panel = (actor, action = "panel", name) =>
  dashboard({ action, name }, env, actor);
assert.equal((await panel(visitor)).matches, undefined);
await assert.rejects(panel(visitor, "addMember", "Player X"));
await panel(a, "addMember", "Player B");
assert.deepEqual((await panel(b)).extra, ["Player B"]);
await assert.rejects(panel(b, "removeMember", "Player B"));
await panel(c, "removeMember", "Player B");
const create = {
  action: "create",
  players: ["Player A", "Player B"],
  shared: "",
  host: 0,
  caller: 0,
  call: 1,
};
await assert.rejects(room(create, db, visitor));
await assert.rejects(room(create, db, b));
const { id } = await room(create, db, a);
const go = (actor, action, params = {}) =>
  room({ action, id, ...params }, db, actor);
await assert.rejects(go(visitor, "join", { ticket: "captain" }));
await go(b, "join");
for (let index = 0; index < 2; index++) {
  const { turn } = await go(visitor, "read");
  const pick = { index, player: create.players[index] };
  for (const bad of [visitor, c, [b, a][turn]])
    await assert.rejects(go(bad, "pick", pick));
  await go([a, b][turn], "pick", pick);
}
const scores = { a: 32, b: 30, star: "Player B" };
await assert.rejects(go(a, "finish", scores));
await go(a, "startMatch");
await assert.rejects(go(b, "finish", scores));
await go(b, "finishMatch");
await go(a, "finish", scores);
await assert.rejects(go(b, "correct", scores));
await go(c, "correct", { ...scores, a: 20 });
assert.equal((await panel(b)).matches[0].result.winner, "Prime Mishra");
assert.equal((await panel(c)).matches[0].selected.length, 2);
await go(c, "end");
await assert.rejects(go(visitor, "read"));
console.log("Admin access tests passed");
