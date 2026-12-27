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
    if (m.action !== "panel")
      throw Object.assign(Error("Admin sign-in required."), {
        publicMessage: true,
      });
    return actor;
  }
  const readRoster=async()=> (await db.prepare("SELECT label, NULL AS hidden FROM squad_members UNION ALL SELECT NULL,name_key FROM hidden_defaults").all()).results;
  let roster=await readRoster();
  let defaults=await sharedDefaults(env,roster);
  const canonical = (s) => s.trim().replace(/\s+/g, " ").toLowerCase();
  if (m.action === "addMember") {
    if (typeof m.name !== "string")
      throw Object.assign(Error("Enter a player name."), {
        publicMessage: true,
      });
    const label = m.name.trim().replace(/\s+/g, " "),
      name = canonical(label);
    if (
      !name ||
      label.length > 48 ||
      [...defaults, "Dariya", "Mishra", "Prime Dariya", "Prime Mishra"]
        .map(canonical)
        .includes(name)
    )
      throw Object.assign(Error("Enter a unique name up to 48 characters."), {
        publicMessage: true,
      });
    const inserted = await db
      .prepare(
        "INSERT OR IGNORE INTO squad_members SELECT ?,?,?,? WHERE (SELECT count(*) FROM squad_members) < ?",
      )
      .bind(name, label, role, Date.now(), 500 - defaults.length)
      .run();
    if (!inserted.meta.changes)
      throw Object.assign(Error("Name already saved or roster full."), {
        publicMessage: true,
      });
  }
  if (m.action === "removeMember") {
    if (role !== 2)
      throw Object.assign(Error("Main admin only."), { publicMessage: true });
    if(defaults.map(canonical).includes(canonical(m.name))){
      await db.prepare("INSERT OR IGNORE INTO hidden_defaults VALUES (?)").bind(canonical(m.name)).run();
      defaults=defaults.filter(n=>canonical(n)!==canonical(m.name));
    }
    await db
      .prepare("DELETE FROM squad_members WHERE name_key=?")
      .bind(canonical(m.name))
      .run();
  }
  if(m.action!=="panel") roster=await readRoster();
  const extra=roster.filter(r=>r.label).map(r=>r.label);
  const rows = (
    await db
      .prepare(
        "SELECT id, json_remove(body,'$.chat','$.keys','$.bidToken','$.video','$.voice','$.clips','$.applied','$.huddleOwner','$.players','$.priorResult') AS body, json_array_length(body,'$.players') AS player_count, expires FROM rooms WHERE json_extract(body,'$.official')=1 ORDER BY json_extract(body,'$.created') DESC LIMIT 100",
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
      count: row.player_count + 2,
      selected: r.picks
        .filter((x) => role === 2 || x.role === role)
        .map((x) => x.player),
    };
  });
  return { ...actor, defaults, extra, matches };
}

const bytes = new TextEncoder();
const hex = buffer => Array.from(new Uint8Array(buffer), b => b.toString(16).padStart(2,"0")).join("");
async function sessionDigest(token, config) {
  return hex(await crypto.subtle.digest("SHA-256",bytes.encode(token+config)));
}
export async function ownerAction(m,env,actor) {
  const db=env.DB, now=Date.now(), config=env.OWNER_LOGIN;
  if (!config) return actor;
  if (m.action==="ownerLogin") {
    const bucket=Math.floor(now/300000);
    const row=await db.prepare("INSERT INTO login_limits VALUES (?,1) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts").bind(bucket).first();
    if(row.attempts>12) throw Object.assign(Error("Too many attempts. Try again in five minutes."),{publicMessage:true});
    const [salt,expected]=config.split(".").slice(-2);
    const email=config.slice(0,-98);
    const keyMaterial=await crypto.subtle.importKey("raw",bytes.encode(String(m.password).slice(0,256)),"PBKDF2",false,["deriveBits"]);
    const hash=hex(await crypto.subtle.deriveBits({name:"PBKDF2",salt:bytes.encode(salt),iterations:100000,hash:"SHA-256"},keyMaterial,256));
    let diff=hash.length^expected.length;
    for(let i=0;i<hash.length;i++) diff|=hash.charCodeAt(i)^expected.charCodeAt(i);
    if(diff || String(m.email).trim().toLowerCase()!==email)
      throw Object.assign(Error("Incorrect email or password."),{publicMessage:true});
    const token=hex(crypto.getRandomValues(new Uint8Array(32)));
    await db.batch([
      db.prepare("DELETE FROM login_limits WHERE bucket<?").bind(bucket),
      db.prepare("DELETE FROM owner_sessions WHERE expires<=?").bind(now),
      db.prepare("INSERT INTO owner_sessions VALUES (?,?)").bind(await sessionDigest(token,config),now+28800000)
    ]);
    return {token};
  }
  if(!/^[a-f0-9]{64}$/.test(m.ownerSession)) return actor;
  const digest=await sessionDigest(m.ownerSession,config);
  if(m.action==="ownerLogout"){
    await db.prepare("DELETE FROM owner_sessions WHERE digest=?").bind(digest).run();
    return {ok:true};
  }
  const valid=await db.prepare("SELECT 1 FROM owner_sessions WHERE digest=? AND expires>?").bind(digest,now).first();
  return valid ? {role:2,authenticated:true,passwordSession:true} : actor;
}
export async function sharedDefaults(env,roster){
  const names=JSON.parse(env.PUBLIC_LINEUP || env.PRIME_SQUAD || "[]");
  const hidden=new Set(roster ? roster.map(r=>r.hidden) : (await env.DB.prepare("SELECT name_key FROM hidden_defaults").all()).results.map(r=>r.name_key));
  return names.filter(n=>!hidden.has(n.trim().replace(/\s+/g," ").toLowerCase()));
}
