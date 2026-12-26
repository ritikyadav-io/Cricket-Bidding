const teams = ["Prime Dariya", "Prime Mishra"];
const uuid = () => crypto.randomUUID();
const requireThat = (ok, message) => {
  if (!ok) throw Error(message);
};
const text = (s, max = 48) =>
  typeof s === "string" && s.trim().length > 0 && s.length <= max;
function make(m) {
  const { players, shared, host, call, caller } = m;
  requireThat(
    Array.isArray(players) &&
      players.length >= 2 &&
      players.length <= 500 &&
      players.every((p) => text(p)) &&
      new Set(players.map((p) => p.trim().toLowerCase())).size ===
        players.length,
    "Check your players.",
  );
  requireThat(
    players.length % 2 ? players.includes(shared) : shared === "",
    "Select a shared player.",
  );
  requireThat(
    [host, call, caller].every((x) => [0, 1].includes(x)),
    "Choose your side and call.",
  );
  const face = crypto.getRandomValues(new Uint8Array(1))[0] % 2;
  return {
    players,
    shared,
    host,
    call,
    caller,
    snake: !!m.snake,
    face,
    first: caller ^ (call === face ? 0 : 1),
    picks: [],
    chat: [],
    keys: host ? [null, uuid()] : [uuid(), null],
    invite: uuid(),
    result: null,
  };
}
export const turn = (r) =>
  r.first ^
  (r.snake ? Math.floor((r.picks.length + 1) / 2) % 2 : r.picks.length % 2);
export function update(r, m) {
  let role = m.key ? r.keys.indexOf(m.key) : -1;
  const complete = r.picks.length === r.players.length - Number(!!r.shared);
  switch (m.action) {
    case "join":
      requireThat(
        r.invite && m.ticket === r.invite,
        "Captain invite already used or invalid.",
      );
      role = 1 - r.host;
      r.keys[role] = uuid();
      r.invite = null;
      break;
    case "pick":
      requireThat(
        role >= 0 && role === turn(r) && !complete && !r.invite,
        "Wait for your turn.",
      );
      requireThat(
        m.index === r.picks.length &&
          r.players.includes(m.player) &&
          m.player !== r.shared &&
          !r.picks.some((p) => p.player === m.player),
        "Pick changed. Try again.",
      );
      r.picks.push({ role, player: m.player });
      break;
    case "chat":
      requireThat(text(m.message, 250), "Use 1–250 characters.");
      requireThat(
        !r.last || Date.now() - r.last > 300,
        "Please wait a moment.",
      );
      r.last = Date.now();
      r.chat = [
        ...r.chat.slice(-39),
        {
          author:
            role < 0
              ? "Fan · " + (text(m.name, 22) ? m.name : "Guest")
              : teams[role],
          message: m.message.trim(),
        },
      ];
      break;
    case "finish":
      requireThat(
        role >= 0 && complete && !r.result,
        "Only captains can record a completed match.",
      );
      requireThat(
        [m.a, m.b].every((v) => Number.isInteger(v) && v >= 0 && v <= 9999),
        "Check the scores.",
      );
      requireThat(
        !m.star || [...r.players, "Dariya", "Mishra"].includes(m.star),
        "Choose a player.",
      );
      r.result = {
        a: m.a,
        b: m.b,
        star: m.star || "",
        winner: m.a === m.b ? "Tie" : teams[Number(m.b > m.a)],
        time: Date.now(),
      };
      break;
    case "end":
      requireThat(role === r.host, "Only the host can end the room.");
      r.closed = true;
      break;
    case "read":
      break;
    default:
      throw Error("Unknown room action.");
  }
  return role;
}
const memory = new Map();
export async function room(m, db) {
  const create = m.action === "create",
    id = create ? uuid() : m.id;
  requireThat(text(id, 40), "Invalid room.");
  const now = Date.now();
  if (create) {
    if (db)
      await db.prepare("DELETE FROM rooms WHERE expires < ?").bind(now).run();
    else for (const [key, v] of memory) if (v.expires < now) memory.delete(key);
  }
  for (let retry = 0; retry < 4; retry++) {
    const row = create
      ? null
      : db
        ? await db.prepare("SELECT * FROM rooms WHERE id=?").bind(id).first()
        : memory.get(id);
    requireThat(
      create || (row && row.expires > now),
      "Room closed or expired.",
    );
    const r = create ? make(m) : JSON.parse(row.body);
    requireThat(!r.closed, "Room closed.");
    const role = create ? r.host : update(r, m);
    const version = (row?.version || 0) + Number(m.action !== "read");
    if (m.action !== "read") {
      const body = JSON.stringify(r),
        expires = row?.expires || now + 86400000;
      if (db) {
        const q = create
          ? db
              .prepare(
                "INSERT INTO rooms(id,version,body,expires) VALUES (?,?,?,?)",
              )
              .bind(id, version, body, expires)
          : db
              .prepare(
                "UPDATE rooms SET body=?,version=? WHERE id=? AND version=?",
              )
              .bind(body, version, id, row.version);
        if (!(await q.run()).meta.changes) continue;
      } else memory.set(id, { body, version, expires });
    }
    const { keys, invite, last, ...data } = r;
    return {
      ...data,
      id,
      role,
      version,
      waiting: !!invite,
      turn: turn(r),
      ticket: role === r.host ? invite : undefined,
      key: create || m.action === "join" ? keys[role] : undefined,
    };
  }
  throw Error("Room busy. Try again.");
}
