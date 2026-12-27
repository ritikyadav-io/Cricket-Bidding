// Dispatch supplies these identity headers. Never trust forwarded headers on the standalone Node server.
export function identity(req, env) {
  const email = req.headers
    .get("oai-authenticated-user-email")
    ?.trim()
    .toLowerCase();
  const authenticated = !!req.headers.get("oai-authenticated-user-id");
  const list = JSON.parse(env.PRIME_ADMINS || "[]");
  const role = authenticated && email ? list.indexOf(email) : -1;
  return { authenticated, role: role >= 0 && role <= 2 ? role : -1 };
}
export async function dashboard(m, env, actor) {
  const { role } = actor,
    db = env.DB;
  if (role < 0) {
    if (m.action !== "panel") throw Error("Admin sign-in required.");
    return actor;
  }
  const defaults = JSON.parse(env.PUBLIC_LINEUP || env.PRIME_SQUAD || "[]");
  const canonical = (s) => s.trim().replace(/\s+/g, " ").toLowerCase();
  if (m.action === "addMember") {
    if (typeof m.name !== "string") throw Error("Enter a player name.");
    const label = m.name.trim().replace(/\s+/g, " "),
      name = canonical(label);
    if (
      !name ||
      label.length > 48 ||
      [...defaults, "Dariya", "Mishra", "Prime Dariya", "Prime Mishra"]
        .map(canonical)
        .includes(name)
    )
      throw Error("Enter a unique name up to 48 characters.");
    const inserted = await db
      .prepare(
        "INSERT OR IGNORE INTO squad_members SELECT ?,?,?,? WHERE (SELECT count(*) FROM squad_members) < ?",
      )
      .bind(name, label, role, Date.now(), 500 - defaults.length)
      .run();
    if (!inserted.meta.changes)
      throw Error("Name already saved or roster full.");
  }
  if (m.action === "removeMember") {
    if (role !== 2) throw Error("Main admin only.");
    await db
      .prepare("DELETE FROM squad_members WHERE name_key=?")
      .bind(canonical(m.name))
      .run();
  }
  const extra = (
    await db.prepare("SELECT label FROM squad_members ORDER BY created").all()
  ).results.map((r) => r.label);
  const rows = (
    await db
      .prepare(
        "SELECT id, body, expires FROM rooms WHERE json_extract(body,'$.official')=1 ORDER BY json_extract(body,'$.created') DESC LIMIT 100",
      )
      .all()
  ).results;
  const matches = rows.map((row) => {
    const r = JSON.parse(row.body);
    return {
      id: row.id,
      created: r.created,
      host: r.host,
      lobby: r.lobby,
      seats: r.seats,
      closed: !!r.closed,
      expired: row.expires < Date.now(),
      result: r.result,
      phase: r.phase,
      waiting: !!r.invite,
      count: r.players.length + 2,
      selected: r.picks
        .filter((x) => role === 2 || x.role === role)
        .map((x) => x.player),
    };
  });
  return { ...actor, defaults, extra, matches };
}
