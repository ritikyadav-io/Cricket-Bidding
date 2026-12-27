// Match dates use India Standard Time. One plan per playing day.
export function istDay(now = Date.now()) {
  return new Date(now + 19800000).toISOString().slice(0, 10);
}
function cleanLabel(value, max) {
  requireThat(
    typeof value === "string" && value.length <= max,
    "Check field length.",
  );
  return value.trim().replace(/\s+/g, " ");
}
function canManage(role, job) {
  return role === 2 || role === job;
}
function scheduleFields(m) {
  const { start, end, kind, booking, cost } = m;
  const valid = (v) =>
    typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  requireThat(
    (!start && !end) || (valid(start) && valid(end) && end > start),
    "Choose a start and later finish on the same day.",
  );
  requireThat(
    ["Turf", "Ground", "Undecided"].includes(kind) &&
      ["Unconfirmed", "Enquired", "Booked", "Not booked"].includes(booking),
    "Check booking details.",
  );
  const venue = cleanLabel(m.venue, 100);
  requireThat(
    booking !== "Booked" || (venue && start && kind !== "Undecided"),
    "Choose type, name and times before marking booked.",
  );
  requireThat(
    cost === null || (Number.isInteger(cost) && cost >= 0 && cost <= 1000000),
    "Enter a valid amount in rupees.",
  );
  return {
    kind,
    booking,
    cost,
    venue,
    start: start || "",
    end: end || "",
    note: cleanLabel(m.note, 240),
  };
}
function showPlan(id, day, p, role, token, version) {
  const list = p.responses.filter((x) => x.status === "Coming");
  const seats = p.limit - 2;
  const counts = {
    Coming: list.slice(0, seats),
    Waitlist: list.slice(seats),
    Maybe: p.responses.filter((x) => x.status === "Maybe"),
    Out: p.responses.filter((x) => x.status === "Out"),
  };
  const groups = Object.fromEntries(
    Object.entries(counts).map(([key, rows]) => [
      key,
      rows.map(({ name }) => name),
    ]),
  );
  const mine = p.responses.find((x) => x.token === token);
  const { responses, ...details } = p;
  return {
    id,
    day,
    role,
    version,
    ...details,
    groups,
    mine: mine ? { name: mine.name, status: mine.status } : null,
    past: day < istDay(),
  };
}
export async function plan(m, db, { role }) {
  const today = istDay();
  if (m.action === "planList") {
    if (role < 0) return { role, plans: [] };
    const rows = await db
      .prepare(
        "SELECT id, day FROM match_plans WHERE day>=? ORDER BY day LIMIT 30",
      )
      .bind(today)
      .all();
    return { role, plans: rows.results };
  }
  if (m.action === "planCreate") {
    requireThat(role === 2, "Only Ritik can create matches.");
    const day = m.day;
    requireThat(
      typeof day === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(day) &&
        day >= today &&
        day <= istDay(Date.now() + 365 * 86400000) &&
        new Date(day).toISOString().slice(0, 10) === day,
      "Choose a date within the next year.",
    );
    const id = uuid();
    const p = {
      ...scheduleFields(m),
      limit: 24,
      closed: false,
      cancelled: false,
      responses: [],
      captains: ["Pending", "Pending"],
    };
    const result = await db
      .prepare("INSERT OR IGNORE INTO match_plans VALUES(?,?,1,?)")
      .bind(id, day, JSON.stringify(p))
      .run();
    requireThat(
      result.meta.changes,
      "That date has a plan already. Refresh the schedule.",
    );
    return showPlan(id, day, p, role, null, 1);
  }
  requireThat(text(m.id, 40), "Open the full match invitation.");
  for (let retry = 0; retry < 5; retry++) {
    const row = await db
      .prepare("SELECT * FROM match_plans WHERE id=?")
      .bind(m.id)
      .first();
    requireThat(row, "This match link is unavailable.");
    const p = JSON.parse(row.body);
    if (m.action === "planRead")
      return showPlan(m.id, row.day, p, role, m.token, row.version);
    requireThat(row.day >= today, "This match has passed.");
    if (m.action === "planReply") {
      requireThat(!p.closed && !p.cancelled, "Replies are closed.");
      requireThat(
        ["Coming", "Maybe", "Out", "Withdraw"].includes(m.status),
        "Choose your reply.",
      );
      requireThat(
        typeof m.token === "string" && /^[a-f0-9]{48}$/.test(m.token),
        "Missing reply key.",
      );
      const name = cleanLabel(m.name, 48);
      const prior = p.responses.find((x) => x.token === m.token);
      if (m.status !== "Withdraw") {
        requireThat(
          name &&
            !["dariya", "mishra", "prime dariya", "prime mishra"].includes(
              name.toLowerCase(),
            ),
          "Use your own player name. Captain spots are reserved.",
        );
        requireThat(
          !p.responses.some(
            (x) => x !== prior && x.name.toLowerCase() === name.toLowerCase(),
          ),
          "Already listed. Use the original phone to edit, or include your surname.",
        );
        requireThat(
          prior || p.responses.length < 300,
          "Response limit reached.",
        );
      }
      if (prior && prior.status === m.status) prior.name = name;
      else {
        p.responses = p.responses.filter((x) => x !== prior);
        if (m.status !== "Withdraw")
          p.responses.push({ token: m.token, name, status: m.status });
      }
    } else if (m.action === "planCaptain") {
      requireThat(
        (role === 0 || role === 1) &&
          ["Coming", "Out", "Maybe"].includes(m.status) &&
          !p.cancelled,
        "Captains update their own attendance.",
      );
      p.captains[role] = m.status;
    } else {
      requireThat(role >= 0, "Admin access required.");
      requireThat(
        row.version === m.version,
        "The list changed. Refresh before editing.",
      );
      switch (m.action) {
        case "planVenue":
          requireThat(canManage(role, 0), "Venue manager only.");
          Object.assign(p, scheduleFields(m));
          break;
        case "planLimit":
          requireThat(
            canManage(role, 1) &&
              Number.isInteger(m.limit) &&
              m.limit >= 4 &&
              m.limit <= 100,
            "Attendance manager only. Capacity must be 4–100.",
          );
          p.limit = m.limit;
          break;
        case "planLock":
          requireThat(canManage(role, 1), "Attendance manager only.");
          p.closed = !p.closed;
          break;
        case "planRemove":
          requireThat(canManage(role, 1), "Attendance manager only.");
          p.responses = p.responses.filter((x) => x.name !== m.name);
          break;
        case "planCancel":
          requireThat(role === 2, "Main admin only.");
          p.cancelled = !p.cancelled;
          break;
        default:
          throw Object.assign(Error("Unknown plan action."), {
            publicMessage: true,
          });
      }
    }
    const result = await db
      .prepare(
        "UPDATE match_plans SET body=?,version=version+1 WHERE id=? AND version=?",
      )
      .bind(JSON.stringify(p), m.id, row.version)
      .run();
    if (result.meta.changes)
      return showPlan(m.id, row.day, p, role, m.token, row.version + 1);
  }
  throw Object.assign(Error("Please retry your reply."), {
    publicMessage: true,
  });
}
