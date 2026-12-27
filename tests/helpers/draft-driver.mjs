// In-memory database for the four isolated Playwright sessions. No HTTP listener.
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { room } from "../../rooms.mjs";
import { dashboard } from "../../access.mjs";
const src =
  readFileSync("rooms.mjs", "utf8") +
  "\n" +
  readFileSync("planner.mjs", "utf8");
const { plan } = await import(
  "data:text/javascript;base64," + Buffer.from(src).toString("base64")
);
const sql = new DatabaseSync(":memory:");
for (const name of ["schema", "owner", "members", "indexes", "planner"])
  sql.exec(readFileSync(name + ".sql", "utf8"));
const db = {
  prepare(query) {
    const stmt = sql.prepare(query);
    return {
      all: () => ({ results: stmt.all() }),
      bind: (...args) => ({
        first: () => stmt.get(...args),
        all: () => ({ results: stmt.all(...args) }),
        run: () => ({ meta: stmt.run(...args) }),
      }),
    };
  },
};
for await (const line of createInterface({ input: process.stdin })) {
  const { role, m } = JSON.parse(line);
  const actor = { role, authenticated: role >= 0 };
  try {
    const data =
      m.action === "panel"
        ? await dashboard(m, { DB: db }, actor)
        : m.action.startsWith("plan")
          ? await plan(m, db, actor)
          : await room(m, db, actor);
    console.log(JSON.stringify(data));
  } catch (e) {
    console.log(JSON.stringify({ error: e.message }));
  }
}
