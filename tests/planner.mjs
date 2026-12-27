import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const src =
  readFileSync("rooms.mjs", "utf8") +
  "\n" +
  readFileSync("planner.mjs", "utf8");
const { plan, istDay } = await import(
  "data:text/javascript;base64," + Buffer.from(src).toString("base64")
);
const sql = new DatabaseSync(":memory:");
sql.exec(readFileSync("planner.sql", "utf8"));
const db = {
  prepare(s) {
    const stmt = sql.prepare(s);
    return {
      bind(...v) {
        return {
          run: () => ({ meta: stmt.run(...v) }),
          first: () => stmt.get(...v),
          all: () => ({ results: stmt.all(...v) }),
        };
      },
    };
  },
};
const call = (role, action, args) => plan({ ...args, action }, db, { role });
const settings = {
  day: istDay(Date.now() + 86400000),
  kind: "Ground",
  start: "08:00",
  end: "11:00",
  cost: 2400,
  booking: "Booked",
  venue: "Test venue",
  note: "Bring kit",
};
await assert.rejects(call(0, "planCreate", settings));
await assert.rejects(call(2, "planCreate", { ...settings, end: "07:00" }));
let p = await call(2, "planCreate", settings);
const id = p.id;
const send = async (role, action, args = {}) =>
  (p = await call(role, action, { id, version: p.version, ...args }));
assert.equal((await call(-1, "planList")).plans.length, 0);
assert.equal((await call(1, "planList")).plans.length, 1);
await assert.rejects(send(1, "planVenue", settings));
await assert.rejects(send(0, "planLimit", { limit: 5 }));
await assert.rejects(send(-1, "planCaptain", { status: "Coming" }));
await send(0, "planVenue", { ...settings, kind: "Turf" });
await send(1, "planLimit", { limit: 4 });
await send(0, "planCaptain", { status: "Coming" });
await send(1, "planCaptain", { status: "Coming" });
const reply = (n, status = "Coming") =>
  send(-1, "planReply", {
    token: String(n).repeat(48),
    name: "Player " + n,
    status,
  });
await Promise.all([reply(1), reply(2), reply(3)]);
await send(-1, "planRead");
assert.equal(p.groups.Coming.length, 2);
assert.equal(p.groups.Waitlist.length, 1);
assert(!JSON.stringify(p).includes("1".repeat(48)));
await assert.rejects(
  send(-1, "planReply", {
    token: "4".repeat(48),
    name: "player 2",
    status: "Out",
  }),
);
const next = p.groups.Waitlist[0];
await reply(p.groups.Coming[0].at(-1), "Withdraw");
assert(p.groups.Coming.includes(next));
await send(1, "planLock");
await assert.rejects(reply(4));
await send(2, "planLock");
await reply(4, "Maybe");
assert.equal(p.groups.Maybe[0], "Player 4");
await send(1, "planRemove", { name: "Player 4" });
assert.equal(p.groups.Maybe.length, 0);
await assert.rejects(send(0, "planCancel"));
await send(2, "planCancel");
await assert.rejects(reply(5));
console.log(
  "Planner permissions, attendance, cancellation and waitlist passed",
);
