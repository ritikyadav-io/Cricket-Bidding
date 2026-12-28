const teams = ["Prime Dariya", "Prime Mishra"];
const uuid = () => crypto.randomUUID();
const requireThat = (ok, message) => {
  if (!ok) throw Object.assign(Error(message), { publicMessage: true });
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
function voiceMembers(r) {
  const now = Date.now();
  return (r.voice || []).filter((p) => p.until > now);
}
function voiceAction(r, m, role) {
  requireThat(
    !r.result &&
      typeof m.voiceKey === "string" &&
      /^[a-f0-9-]{36}$/.test(m.voiceKey),
    "Voice session unavailable.",
  );
  const members = (r.voice = voiceMembers(r));
  const me = members.find((p) => p.secret === m.voiceKey);
  if (m.kind === "leave") {
    r.voice = members.filter((p) => p !== me);
    for (const p of r.voice) delete p.inbox[me?.id];
    return;
  }
  if (m.kind === "enter" && !me) {
    requireThat(
      members.length < 6,
      "Voice is full. Six people can talk at once.",
    );
    members.push({
      secret: m.voiceKey,
      id: uuid(),
      label:
        role === 2
          ? (r.linkRoom?"Organiser":"Main admin")
          : role >= 0
            ? teams[role]
            : "Fan · " + (text(m.name, 22) ? m.name.trim() : "Guest"),
      until: Date.now() + 45000,
      muted: true,
      inbox: {},
    });
    return;
  }
  requireThat(me, "Rejoin voice to reconnect.");
  me.until = Date.now() + 45000;
  if (m.kind === "signal") {
    const target = members.find((p) => p.id === m.to && p !== me);
    requireThat(
      target &&
        text(m.sdp, 16000) &&
        m.sdp.startsWith("v=0") &&
        m.type === (me.id < target.id ? "offer" : "answer"),
      "Voice peer unavailable.",
    );
    target.inbox[me.id] = { type: m.type, sdp: m.sdp };
  } else if (m.kind === "status") {
    me.muted = m.muted !== false;
    for (const id of Object.keys(me.inbox))
      if (!members.some((p) => p.id === id)) delete me.inbox[id];
  }
}

export function update(r, m, actor) {
  let role = m.key ? r.keys.indexOf(m.key) : -1;
  if (r.lobby) {
    role =
      actor?.role === 2 &&
      (m.manage || m.action === "correct" || m.action === "end")
        ? 2
        : [0, 1].includes(actor?.role) && m.ticket === r.bidToken
          ? actor.role
          : -1;
    if(m.action==="rollback"){
      requireThat(role===2 && !r.result && (!r.phase||r.phase==="locked") && r.picks.length>0 && m.index===r.picks.length && r.picks.at(-1).player===m.player,"The pick changed or the match has started.");
      r.picks.pop();
      if(r.autoShared){r.shared="";delete r.autoShared}
      delete r.phase;
      return role;
    }
    if (m.action === "join") {
      requireThat(
        [0, 1].includes(role),
        "Use your private link and captain account.",
      );
      r.seats[role] = true;
      if (r.seats.every(Boolean)) r.invite = null;
      return role;
    }
    if ([0, 1].includes(role) && !r.seats[role]) role = -1;
    if (m.action === "toss") {
      requireThat(
        [0, 1].includes(role) &&
          !r.invite &&
          r.first === null &&
          [0, 1].includes(m.call),
        "Both captains must join before the toss.",
      );
      r.caller = role;
      r.call = m.call;
      r.face = crypto.getRandomValues(new Uint8Array(1))[0] % 2;
      r.first = role ^ Number(r.face !== r.call);
      return role;
    }
    if (["pick", "common"].includes(m.action)) {
      requireThat(
        r.first !== null && !r.phase && role === turn(r),
        "Wait for your turn.",
      );
      if (m.action === "common") {
        requireThat(
          r.players.length % 2 === 1 &&
            !r.shared &&
            m.index === r.picks.length &&
            r.players.includes(m.player) &&
            !r.picks.some((p) => p.player === m.player),
          "Choose an available common player.",
        );
        r.shared = m.player;
        return role;
      }
    }
    if (m.action === "end") requireThat(role === 2, "Main admin only.");
    if (m.action === "startMatch")
      requireThat(r.phase === "locked", "Teams must lock first.");
  } else if (actor) {
    role = actor.role;
    if (m.action === "join") {
      requireThat(role === 1 - r.host, "Sign in as the invited captain.");
      m.ticket = r.invite;
    }
    if (role === 1 - r.host && r.invite && m.action !== "join") role = -1;
  }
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
      if (r.lobby) {
        if (
          !r.shared &&
          r.players.length % 2 &&
          r.picks.length === r.players.length - 1
        )
          { r.autoShared=true; r.shared = r.players.find(
            (n) => !r.picks.some((p) => p.player === n),
          ); }
        if (r.picks.length + Number(!!r.shared) === r.players.length)
          r.phase = "locked";
      }
      break;
    case "video": {
      requireThat(
        [0, 1].includes(role) && !r.invite,
        "Both captains must join first.",
      );
      const v = r.video,
        active = v?.until > Date.now();
      if (m.kind === "offer") {
        requireThat(!active, "Call already started. Answer or dismiss it.");
        requireThat(text(m.sdp, 30000), "Invalid offer");
        r.video = {
          from: role,
          id: uuid(),
          offer: m.sdp,
          until: Date.now() + 90000,
        };
      } else {
        requireThat(active && v.id === m.session, "Call expired");
        if (m.kind === "end") delete r.video;
        else {
          requireThat(
            m.kind === "answer" &&
              v.from !== role &&
              !v.answer &&
              text(m.sdp, 30000),
            "Invalid answer",
          );
          v.answer = m.sdp;
          v.until = Date.now() + 3600000;
        }
      }
      break;
    }
    case "huddle": {
      requireThat(
        !r.huddle || r.huddle.until < Date.now(),
        "A group call is already open.",
      );
      requireThat(
        text(m.name, 22) && text(m.secret, 50) && m.secret.length >= 32,
        "Enter a display name.",
      );
      r.huddle = {
        id: uuid(),
        name:
          role === 2
            ? (r.linkRoom?"Organiser":"Main admin")
            : role >= 0
              ? teams[role]
              : "Fan · " + m.name.trim(),
        until: Date.now() + 1800000,
      };
      r.huddleOwner = m.secret;
      break;
    }
    case "dismissCall": {
      requireThat(
        r.huddle && (role >= 0 || (m.secret === r.huddleOwner && !!m.secret)),
        "Only the caller or an admin can end the invitation.",
      );
      delete r.huddle;
      delete r.huddleOwner;
      break;
    }
    case "voice":
      voiceAction(r, m, role);
      break;
    case "chat":
      requireThat(text(m.message, 250), "Use 1–250 characters.");
      requireThat(
        !r.last || Date.now() - r.last > 300,
        "Please wait a moment.",
      );
      if (m.clip) {
        requireThat(
          typeof m.clip === "string" &&
            m.clip.length <= 84000 &&
            /^data:audio\/(webm|mp4|ogg);base64,[a-zA-Z0-9+/]+={0,2}$/.test(
              m.clip,
            ),
          "Voice message too large. Send a shorter recording.",
        );
        const id = uuid();
        r.clips = [
          ...(r.clips || []).filter((c) => c.until > Date.now()).slice(-3),
          { id, body: m.clip, until: Date.now() + 600000 },
        ];
        m.clipId = id;
      } else delete m.clipId;
      r.last = Date.now();
      r.chat = [
        ...r.chat.slice(-39),
        {
          author:
            role < 0
              ? "Fan · " + (text(m.name, 22) ? m.name : "Guest")
              : role === 2
                ? (r.linkRoom?"Organiser":"Main admin")
                : teams[role],
          message: m.message.trim(),
          cupScore:
            Number.isInteger(m.cupScore) &&
            m.cupScore >= 0 &&
            m.cupScore <= 36
              ? m.cupScore
              : undefined,
          clipId: m.clipId,
          time: Date.now(),
        },
      ];
      break;
    case "startMatch":
      requireThat(
        role >= 0 &&
          complete &&
          (!r.phase || r.phase === "locked") &&
          !r.result,
        "Lock both squads before starting.",
      );
      r.phase = "playing";
      break;
    case "finishMatch":
      requireThat(
        role >= 0 && complete && r.phase === "playing",
        "Start the match first.",
      );
      r.phase = "finished";
      break;
    case "correct":
    case "finish":
      if (m.action === "correct") {
        requireThat(
          role === 2 && !!r.result,
          "Only the main admin can correct results.",
        );
        r.priorResult = r.result;
        r.result = null;
      }
      if (actor)
        requireThat(
          r.phase === "finished",
          "Mark the match finished before scoring.",
        );
      requireThat(
        role >= 0 && complete && !r.result,
        "Only captains can record a completed match.",
      );
      if (r.lobby || m.winner !== undefined) {
        requireThat([...teams, "Tie"].includes(m.winner), "Select the winner.");
        requireThat(
          [m.start, m.end].every(
            (t) => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t),
          ) && m.start !== m.end,
          "Enter the ground booking start and end times.",
        );
        r.result = {
          winner: m.winner,
          start: m.start,
          end: m.end,
          time: r.priorResult?.time || Date.now(),
        };
        break;
      }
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
      requireThat(
        role === 2 || role === r.host,
        "Only the host can end the room.",
      );
      r.closed = true;
      break;
    case "read":
      break;
    default:
      throw Object.assign(Error("Unknown room action."), {
        publicMessage: true,
      });
  }
  return role;
}
const memory = new Map();
export async function room(m, db, actor) {
  const linkCreate=m.action==="create" && m.lobby===true && m.linkRoom===true;
  if(linkCreate){
    requireThat(typeof m.access==="string" && /^[a-f0-9-]{36}$/.test(m.access),"Refresh to create a secure invitation.");
  }else if(actor && m.action==="create"){
    requireThat(actor.role===2 || (actor.role===m.host && actor.role>=0),"Sign in with your captain account.");
  }
  const create = m.action === "create";
  const op =
    typeof m.requestId === "string" &&
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(m.requestId)
      ? m.requestId
      : null;
  const retryCreate = create && m.lobby === true && (actor?.role === 2 || linkCreate) && op;
  const id = create ? retryCreate || uuid() : m.id;
  requireThat(text(id, 40), "Invalid room.");
  const now = Date.now();
  if (create) {
    if (db)
      await db
        .prepare(
          "DELETE FROM rooms WHERE expires < ? AND json_extract(body,'$.result') IS NULL",
        )
        .bind(now)
        .run();
    else for (const [key, v] of memory) if (v.expires < now) memory.delete(key);
  }
  for (let retry = 0; retry < 4; retry++) {
    const row =
      create && !retryCreate
        ? null
        : db
          ? await db.prepare("SELECT * FROM rooms WHERE id=?").bind(id).first()
          : memory.get(id);
    requireThat(
      create ||
        (row &&
          (row.expires > now || (actor?.role === 2 && m.action === "correct"))),
      "Room closed or expired.",
    );
    if (create && row)
      requireThat(
        row.expires > now && JSON.parse(row.body).creation === op,
        "Start a fresh room.",
      );
    const lobby = create && m.lobby === true && !row;
    if (lobby)
      requireThat(
        linkCreate || actor?.role === 2,
        "Only the main admin can create a live draft.",
      );
    const r =
      create && !row
        ? make(
            lobby
              ? {
                  ...m,
                  host: 0,
                  call: 0,
                  caller: 0,
                  snake: false,
                  shared: m.players?.length % 2 ? m.players[0] : "",
                }
              : m,
          )
        : JSON.parse(row.body);
    if (lobby)
      Object.assign(r, {
        lobby: true,
        creation: op,
        bidToken: uuid(),
        seats: [false, false],
        first: null,
        call: null,
        caller: null,
        face: null,
        shared: "",
      });

    if(linkCreate && !row){
      r.linkRoom=true;
      r.keys=[uuid(),uuid(),m.access];
      r.created=now;
    }
    if(create && row)requireThat(Boolean(r.linkRoom)===linkCreate && (!linkCreate || r.keys[2]===m.access),"Start a fresh room.");
    const seat=r.linkRoom && typeof m.access==="string" ? r.keys.indexOf(m.access) : -1;
    const acting=r.linkRoom ? {role:seat} : actor;
    if(!create && acting && !["read","chat","voice","huddle","dismissCall"].includes(m.action)){
      requireThat(acting.role>=0,r.linkRoom?"Use the private link for your seat.":"Admin sign-in required.");
      if(m.action==="pick")requireThat([0,1].includes(acting.role),"Captains only.");
    }
    if (create && actor && !row && (!linkCreate || actor.role===2)) {
      r.official = true;
      r.created = now;
    }
    requireThat(
      !r.closed || (actor?.role === 2 && m.action === "correct"),
      "Room closed.",
    );
    const event =
      op && r.lobby && !create && m.action !== "read"
        ? [acting?.role, m.action, op].join(":")
        : null;
    const repeated = !!(
      (create && row) ||
      (event && r.applied?.includes(event))
    );
    const role = create
      ? (acting?.role ?? r.host)
      : update(r, {...m, ...(r.linkRoom?{ticket:r.bidToken,manage:seat===2}:{}),action:repeated?"read":m.action}, acting);
    const write = m.action !== "read" && !repeated;
    const version = (row?.version || 0) + Number(write);
    if (write) {
      if (r.voice) r.voice = r.result || r.closed ? [] : voiceMembers(r);
      if (r.clips)
        r.clips = r.clips.filter(
          (c) => c.until > now && r.chat.some((msg) => msg.clipId === c.id),
        );
      if (event) r.applied = [...(r.applied || []).slice(-31), event];
      const body = JSON.stringify(r),
        expires = row?.expires || now + (r.lobby ? 30 : 1) * 86400000;
      if (db) {
        const q = create
          ? db
              .prepare(
                "INSERT OR IGNORE INTO rooms(id,version,body,expires) VALUES (?,?,?,?)",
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
    const {
      keys,
      creation,
      applied,
      bidToken,
      invite,
      last,
      priorResult,
      video,
      voice,
      clips,
      huddleOwner,
      huddle,
      ...data
    } = r;
    return {
      ...data,
      clipBody:
        m.action === "read" && m.clipId
          ? clips?.find((c) => c.id === m.clipId && c.until > now)?.body
          : undefined,
      speakers: voiceMembers(r).map(({ id, label, muted }) => ({
        id,
        label,
        muted,
      })),
      voiceSession: voiceMembers(r)
        .filter((p) => p.secret === m.voiceKey)
        .map(({ id, inbox }) => ({ id, inbox }))[0],
      huddle: huddle?.until > now ? huddle : undefined,
      video: [0, 1].includes(role) && video?.until > now ? video : undefined,
      id,
      role,
      version,
      waiting: !!invite,
      turn: r.lobby && (r.first === null || r.phase) ? null : turn(r),
      captainLinks:r.linkRoom && role===2 ? keys.slice(0,2) : undefined,
      canJoin: r.linkRoom ? [0,1].includes(seat) && !r.seats[seat] : r.lobby
        ? [0, 1].includes(actor?.role) &&
          m.ticket === bidToken &&
          !r.seats[actor.role]
        : !!actor && !!invite && actor.role === 1 - r.host,
      ticket: r.linkRoom ? undefined : r.lobby
        ? role === 2
          ? bidToken
          : undefined
        : role === r.host || role === 2
          ? actor
            ? invite
              ? "captain"
              : null
            : invite
          : undefined,
      key: !acting && (create || m.action === "join") ? keys[role] : undefined,
    };
  }
  throw Object.assign(Error("Room busy. Try again."), { publicMessage: true });
}
