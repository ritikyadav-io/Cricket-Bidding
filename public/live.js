let watching = false,
  match,
  timer,
  busy = false,
  lastChat = "";
const live = $("#live");

const hash = new URLSearchParams(location.hash.slice(1));
let roomId = hash.get("watch"),
  ticket = hash.get("captain");
// Compact UUIDs stay in the fragment, out of HTTP logs and referrers.
const packId=id=>btoa(String.fromCharCode(...id.replaceAll("-","").match(/../g).map(h=>parseInt(h,16)))).replaceAll("+","-").replaceAll("/","_").slice(0,22);
function unpackId(text){
  const hex=Array.from(atob(text.replaceAll("-","+").replaceAll("_","/")+"=="),c=>c.charCodeAt(0).toString(16).padStart(2,"0")).join("");
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-");
}
const compact=/^#([wdmo])([A-Za-z0-9_-]{22})(?:\.([A-Za-z0-9_-]{22}))?$/.exec(location.hash);
let access=null;
if(compact){
  roomId=unpackId(compact[2]);
  if(compact[1]==="o")access=sessionStorage.getItem("organiser-"+roomId);
  else if(compact[1]!=="w" && compact[3])access=unpackId(compact[3]);
}
const shortLink=(kind,id,pass)=>location.origin+location.pathname+"#"+kind+packId(id)+(pass?"."+packId(pass):"");
const roomLink = () => location.origin + location.pathname + "#watch=" + roomId;
let key = roomId ? localStorage.getItem("seat-" + roomId) : null;
const act = (label, id, cls = "") =>
  `<button class="${cls}" data-live="${id}">${label}</button>`;
function scoreForm() {
  return '<h1>Who won?</h1><label>Match result<select id="winner"><option value="">Choose winner</option><option>Prime Dariya</option><option>Prime Mishra</option><option>Tie</option></select></label><h3>Ground booking · IST</h3><div class="grid"><label>From<input type="time" id="groundStart" required></label><label>To<input type="time" id="groundEnd" required></label></div><p id="calculation" role="status"></p>';
}
function readScores() {
  const winner = $("#winner").value,
    start = $("#groundStart").value,
    end = $("#groundEnd").value;
  if (!winner || !start || !end || start === end) {
    $("#calculation").textContent =
      "Choose the winner and enter both booking times.";
    return null;
  }
  return { winner, start, end };
}
const scoreLine = (r) =>
  r.start
    ? "Ground · " + r.start + " – " + r.end + " IST"
    : r.a + " – " + r.b + (r.star ? " · MVP " + r.star : "");
let manage = hash.get("manage") === "1";
let pendingToss, tossTimer;
function queueToss(r, replay=false) {
  if(!r?.lobby || r.first===null || r.result || $(".reveal"))return;
  pendingToss={id:r.id,replay};
  presentToss();
}
function presentToss(){
  clearTimeout(tossTimer);
  if(!pendingToss)return;
  const r=match;
  if(!r || pendingToss.id!==r.id || r.result || r.closed || !$("#board")){
    pendingToss=null;
    return;
  }
  if(document.hidden)return;
  if($("#intro") || $("dialog[open]") || document.body.classList.contains("onScores")){
    tossTimer=setTimeout(presentToss,250);
    return;
  }
  const replay=pendingToss.replay;
  pendingToss=null;
  const face=["Heads","Tails"][r.face];
  const overlay=document.createElement("div");
  overlay.className="reveal";
  overlay.setAttribute("role","status");
  overlay.innerHTML='<small>'+(replay?"TOSS REPLAY":"FIRST PICK TOSS")+'</small><b>'+
    teams[r.caller]+" called "+["heads","tails"][r.call]+"</b>"+medallion(r.face)+
    "<h2>"+face+" · "+teams[r.first]+" first</h2>";
  overlay.querySelector(".token").classList.add("spinning");
  document.body.append(overlay);
  sessionStorage.setItem("toss-"+r.id,"1");
  const finish=()=>{
    overlay.remove();
    document.removeEventListener("visibilitychange",pause);
  };
  const pause=()=>{
    if(document.hidden){finish();pendingToss={id:r.id,replay};}
  };
  document.addEventListener("visibilitychange",pause);
  setTimeout(finish,3400);
}
document.addEventListener("visibilitychange",presentToss);
function lobbyBoard(r, available, lists) {
  const captain = [0, 1].includes(r.role),
    mine = captain && r.turn === r.role,
    ready = r.first !== null;
  const heading = r.result
    ? r.result.winner === "Tie"
      ? "Match tied"
      : r.result.winner + " won"
    : r.waiting
      ? "Waiting for captains"
      : !ready
        ? "First pick toss"
        : r.phase === "locked"
          ? "Teams locked"
          : r.phase === "playing"
            ? "Match in progress"
            : r.phase === "finished"
              ? "Match finished"
              : mine
                ? "Your pick"
                : teams[r.turn] + " picks";
  const status = teams
    .map((t, i) => t + (r.seats[i] ? " ✓" : " …"))
    .join(" · ");
  const toss = ready
    ? teams[r.caller] +
      " called " +
      ["heads", "tails"][r.call] +
      " · " +
      ["Heads", "Tails"][r.face] +
      " · " +
      teams[r.first] +
      " first"
    : status;
  let controls = "";
  if (r.role === 2 && !r.result)
    controls += r.linkRoom ? '<div class="invites"><b>Send each captain their own link. Share Watch with everyone else.</b>'+grid(act("Dariya link","dariya","dark")+act("Mishra link","mishra","dark"))+act("Watch link","watch","wide")+'</div>' : grid(
      act("Bidders link", "captain", "dark") + act("Watch link", "watch"),
    );
  if (r.role===2 && r.picks.length && (!r.phase||r.phase==="locked")) controls+=act("Undo last pick","rollback","link");
  if (ready && !r.result) controls += act("Replay toss", "replayToss", "link");
  if (r.canJoin) controls += act("Join as captain", "accept", "dark wide");
  else if (ticket && r.role < 0)
    controls +=
      '<a id="seatLogin" class="access" target="_top" href="/signin-with-chatgpt?return_to=' +
      encodeURIComponent("/?returnRoom=" + r.id) +
      '">Sign in with your captain account</a>';
  if (!r.waiting && !ready && captain)
    controls +=
      "<p>Either captain can call. The first call flips the coin for everyone.</p>" +
      grid(act("Heads", "heads", "dark") + act("Tails", "tails"));
  if (r.role >= 0 && !r.result && r.phase)
    controls +=
      r.phase === "locked"
        ? act("Start match", "begin", "wide dark")
        : r.phase === "playing"
          ? act("End match", "over", "wide dark")
          : act("Save winner", "finish", "wide dark");
  if (r.result) controls += act("Back to home", "home", "dark wide");
  const squads = grid(
    lists
      .map(
        (names, i) =>
          "<section><b>" +
          teams[i] +
          "</b><br>" +
          names.map(esc).join("<br>") +
          (r.shared ? "<br>" + esc(r.shared) + " · Common" : "") +
          "</section>",
      )
      .join(""),
  );
  $("#board").innerHTML =
    '<div class="pitch"><small>' +
    r.picks.length +
    " picked · " +
    available.length +
    " left</small><h1>" +
    heading +
    "</h1><p>" +
    esc(r.result ? scoreLine(r.result) : toss) +
    "</p></div>" +
    controls +
    (r.picks.length
      ? '<details id="draftLog"><summary>Pick history · ' +
        r.picks.length +
        "</summary>" +
        r.picks
          .map(
            (p, i) =>
              '<div class="row"><span>' +
              (i + 1) +
              ". " +
              esc(p.player) +
              "</span><b>" +
              teams[p.role] +
              "</b></div>",
          )
          .join("") +
        "</details>"
      : "") +
    matchUI.squads(squads,"live") +
    (r.phase ? act("Share squads", "squads", "wide") : "");
  if ($("#seatLogin"))
    $("#seatLogin").onclick = () =>
      sessionStorage.setItem("return-" + r.id, ticket);
  $("#tools").innerHTML =
    (r.role < 0 ? act("Chat name", "name", "link") : "") +
    act("Share watch link", "watch", "link") +
    (available.length
      ? "<h3>" +
        (ready ? "Available" : "Coming") +
        " · " +
        available.length +
        "</h3>" +
        grid(
          available
            .map((n) =>
              mine
                ? act(esc(n), "pick" + r.players.indexOf(n))
                : '<span class="bench">' + esc(n) + "</span>",
            )
            .join(""),
        )
      : "") +
    (mine && r.players.length % 2 && !r.shared
      ? act("Choose common player", "common", "wide") +
        "<p>Otherwise the last player joins both teams.</p>"
      : "") +
    (r.role === 2 && !r.result ? act("Close room · hold to confirm", "end", "link") : "");
}
function notice(msg) {
  const el = $("#notice");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(notice.timer);
  notice.timer = setTimeout(() => (el.hidden = true), 4000);
}
// Same-origin form navigation supports mobile browsers where background requests fail.
// Data stays in the POST body. No invite or session credentials go into a URL.
function requestPage(payload) {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe"),
      form = document.createElement("form"),
      input = document.createElement("input");
    frame.name =
      "match-" + crypto.getRandomValues(new Uint32Array(3)).join("-");
    frame.hidden = form.hidden = true;
    frame.title = "Match connection";
    form.method = "post";
    form.action = "/match-page";
    form.target = frame.name;
    input.type = "hidden";
    input.name = "payload";
    input.value = payload;
    form.append(input);
    const deadline = setTimeout(() => finish(), 8500);
    function finish(value) {
      clearTimeout(deadline);
      frame.onload = null;
      frame.remove();
      form.remove();
      if (value && typeof value === "object") resolve(value);
      else
        reject(
          Error("Live updates are unavailable. Reconnect to sync your match."),
        );
    }
    frame.onload = () => {
      try {
        const doc = frame.contentDocument;
        if (doc?.URL === "about:blank") return;
        finish(JSON.parse(doc.getElementById("matchData").textContent));
      } catch {
        finish();
      }
    };
    try {
      document.body.append(frame, form);
      form.submit();
    } catch {
      finish();
    }
  });
}
async function request(action, fields = {}) {
  const safe = ["panel", "read", "planRead", "planList"].includes(action);
  const retryable =
    !safe &&
    (action === "create"
      ? fields.lobby
      : typeof match !== "undefined" &&
        match?.lobby &&
        [
          "join",
          "toss",
          "common",
          "pick",
          "chat",
          "startMatch",
          "finishMatch",
          "finish",
        ].includes(action));
  const requestId = retryable && globalThis.crypto?.randomUUID?.();
  const ownerSession=globalThis.sessionStorage?.getItem("primeOwner");
  const getPanel=action==="panel" && !ownerSession;
  const payload = JSON.stringify({
    ...(ownerSession ? {ownerSession} : {}),
    ...(typeof access!=="undefined" && access ? {access}:{}),
    ...(requestId ? { requestId } : {}),
    ...(action === "read" && globalThis.voiceAccess
      ? { voiceKey: globalThis.voiceAccess }
      : {}),
    action,
    id: roomId,
    key,
    ...(typeof ticket !== "undefined" && ticket ? { ticket } : {}),
    ...(typeof manage !== "undefined" && manage ? { manage: true } : {}),
    ...fields,
  });
  if (request.usePageUntil > Date.now()) {
    const pageData = await requestPage(payload);
    if (pageData.error) throw Error(pageData.error);
    return pageData;
  }
  const ctrl = new AbortController(),
    deadline = setTimeout(() => ctrl.abort(), 8500);
  let data;
  try {
    const res = await fetch(
      getPanel ? "/api/team" : "/api/room",
      getPanel
        ? { signal: ctrl.signal, cache: "no-store" }
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: payload,
            signal: ctrl.signal,
          },
    );
    if (!res.headers.get("content-type")?.includes("json") || res.status >= 500)
      throw Error();
    data = await res.json();
  } catch {
    if (!safe && !requestId)
      throw Error(
        "Could not confirm this change. Check for updates before retrying.",
      );
    try {
      data = await new Promise((resolve, reject) => {
        const x = new XMLHttpRequest();
        x.open("POST", "/match-sync");
        x.timeout = 9000;
        x.setRequestHeader("Content-Type", "application/json");
        x.responseType = "json";
        x.onload = () =>
          x.response
            ? resolve(x.response)
            : reject(
                Error(
                  "Server returned HTTP " + x.status + ". Reload and retry.",
                ),
              );
        x.onerror = () =>
          reject(
            Error(
              navigator.onLine === false
                ? "Offline. Reconnect to sync."
                : "Both connection attempts failed. Check browser network permissions or try another connection.",
            ),
          );
        x.ontimeout = () =>
          reject(
            Error("Connection timed out. Retry when your signal improves."),
          );
        x.send(payload);
      });
    } catch (err) {
      if (typeof requestPage !== "function" || navigator.onLine === false)
        throw err;
      data = await requestPage(payload);
      request.usePageUntil = Date.now() + 120000;
    }
  } finally {
    clearTimeout(deadline);
  }
  if (data.error) throw Error(data.error);
  if (typeof document !== "undefined") {
    const badge = document.getElementById("network");
    if (badge) badge.hidden = true;
  }
  return data;
}
function showInvite(captain = false, seat=-1) {
  if(match.linkRoom){
    const name=seat<0?"Watch the draft":teams[seat];
    const url=shortLink(seat<0?"w":seat?"m":"d",match.id,match.captainLinks?.[seat]);
    modal.innerHTML="<h1>"+name+"</h1><p>"+(seat<0?"Watch the toss, picks and chat. No login needed.":"Anyone with this link can pick for "+name+". Send it privately.")+
      '</p><input id="inviteURL" readonly aria-label="Invite link">'+grid(act("Close","cancel")+act("Copy link","copy","dark"))+
      (navigator.share?act("Share","send","wide"):"");
    $("#inviteURL").value=url;
    modal.showModal();return;
  }
  const url = roomLink() + (captain ? "&captain=" + match.ticket : "");
  modal.innerHTML =
    "<h1>" +
    (captain ? "Private captain link" : "Spectator link") +
    "</h1><p>" +
    (captain
      ? match.lobby
        ? "Send this same private link to Prime Dariya and Prime Mishra. Each signs in with their own account."
        : "Send only to " +
          teams[1 - match.host] +
          ". The other captain must sign in with the approved account."
      : "Anyone with this link can watch the draft and chat.") +
    '</p><input id="inviteURL" readonly aria-label="Invite link">' +
    grid(act("Close", "cancel") + act("Copy link", "copy", "dark")) +
    (navigator.share ? act("Share invite", "send", "link") : "");
  $("#inviteURL").value = url;
  modal.showModal();
}
function openRoom() {
  $("#panelLink").hidden = true;
  watching = true;
  $("aside").hidden = true;
  $("#menu").hidden = true;
  main.innerHTML =
    '<div class="roomShortcuts"><button id="openChat">Chat</button><button id="openCall">Video call</button></div><div id="voice"></div><div id="audios"></div><div id="board"></div><div id="groupCall"></div><div id="calls"></div><details id="discussion"><summary>Room chat</summary><div id="messages" role="log"></div><button class="link" data-note="record">Record voice message</button><div id="notePlayer"></div><form id="talk"><input id="message" maxlength="250" aria-label="Chat message" placeholder="Share a thought" required><button class="dark">Send</button></form></details><div id="tools"></div>';
  $("#openChat").onclick=()=>{
    $("#discussion").open=true;
    $("#message").focus({preventScroll:true});
    $("#discussion").scrollIntoView({block:"center"});
  };
  $("#openCall").onclick=()=>{
    const call=$("#groupCall");
    const start=call.querySelector("[data-social=start]");
    if(start)start.click();
    else call.scrollIntoView({block:"center"});
  };
  $("#discussion").ontoggle = () => {
    if ($("#discussion").open)
      $("#messages").scrollTop = $("#messages").scrollHeight;
  };
  $("#talk").onsubmit = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const field = $("#message");
    const sent = field.value.trim();
    if(!sent||field.form.dataset.busy)return;
    const form=field.form;
    form.dataset.busy="yes";
    form.querySelector("button").disabled=true;
    try {
    if (
      await sync("chat", {
        message: sent,
        name: sessionStorage.fan || localStorage.chatAlias || "Guest",
      })
    )
      if (field.value.trim() === sent) field.value = "";
    } finally {
      delete form.dataset.busy;
      form.querySelector("button").disabled=false;
    }
  };
  live.innerHTML =
    '<div class="row"><b id="status">Connecting…</b>' +
    act("Exit", "leave", "link") +
    "</div>";
  scrollTo(0, 0);
}
function drawRoom() {
  const r = match;
  const lists = captains.map((n, i) => [
    n,
    ...r.picks.filter((p) => p.role === i).map((p) => p.player),
  ]);
  const available = r.players.filter(
    (n) => n !== r.shared && !r.picks.some((p) => p.player === n),
  );
  if (r.lobby) {
    if(r.linkRoom && r.role>=0)sessionStorage.setItem("resume-"+r.id,location.hash);
    else if (r.role === 2 || ([0, 1].includes(r.role) && ticket))
      sessionStorage.setItem(
        "resume-" + r.id,
        r.role === 2 ? "manage" : ticket,
      );
    lobbyBoard(r, available, lists);
  } else {
    const done = !available.length;
    const mine = r.role === r.turn && !r.waiting;
    const title = r.result
      ? r.result.winner === "Tie"
        ? "Match tied"
        : r.result.winner + " won"
      : done
        ? r.phase === "playing"
          ? "Match in progress"
          : r.phase === "finished"
            ? "Match finished"
            : "Final squads"
        : r.waiting
          ? "Invite your rival"
          : mine
            ? "Your pick"
            : teams[r.turn] + " picks";
    const roster = grid(
      lists
        .map(
          (list, i) =>
            "<section><b>" +
            teams[i] +
            "</b><br>" +
            list.map(esc).join("<br>") +
            "</section>",
        )
        .join(""),
    );
    const latest = r.picks.at(-1);
    const label =
      r.role < 0 ? "Spectator" : r.role === 2 ? (r.linkRoom?"Organiser":"Main admin") : teams[r.role];
    $("#status").textContent = "● Live · " + label;
    $("#board").innerHTML =
      `<div class="pitch"><small>${r.snake ? "Snake" : "Classic"} · ${r.picks.length}/${r.picks.length + available.length} picks</small><h1>${title}</h1>
 <p>${r.result ? esc(scoreLine(r.result)) : latest ? esc(latest.player) + " joined " + teams[latest.role] : teams[r.caller] + " called " + (r.call ? "tails" : "heads") + " · " + (r.face ? "Tails" : "Heads") + " · " + teams[r.first] + " first"}</p>
 <progress max="${r.picks.length + available.length}" value="${r.picks.length}"></progress></div>
 ${r.waiting ? "" : upNext(r.first, r.snake, r.picks.length, available.length)}
 ${r.ticket ? act("Invite " + teams[1 - r.host], "captain", "dark wide") : ""}
 ${(r.canJoin || (!r.official && ticket)) && r.waiting && r.role < 0 ? act("Accept seat · " + teams[1 - r.host], "accept", "dark wide") : ""}
 ${r.official && r.role < 0 && !r.canJoin ? '<a class="access" target="_top" href="/signin-with-chatgpt?return_to=%2F%3Fpanel%3D1">Captain sign-in</a>' : ""}
 ${done && !r.result && r.role >= 0 ? (r.phase === "finished" ? act("Record scores", "finish", "dark wide") : r.phase === "playing" ? act("End match", "over", "dark wide") : act("Start match", "begin", "dark wide")) : ""}
 ${roster}${r.shared ? "<p>Shared · " + esc(r.shared) + "</p>" : ""}`;
    $("#tools").innerHTML =
      act("Share spectator link", "watch", "link") +
      (r.role < 0 ? act("Chat name", "name", "link") : "") +
      (available.length
        ? "<h3>Available · " +
          available.length +
          "</h3>" +
          grid(
            available
              .map((n) =>
                mine
                  ? act(esc(n), "pick" + r.players.indexOf(n))
                  : '<span class="bench">' + esc(n) + "</span>",
              )
              .join(""),
          )
        : "") +
      (r.role === 2 || r.role === r.host ? act("End room", "end", "link") : "");
  }
  if (
    r.result &&
    !state.history.some(
      (m) =>
        m.room === r.id &&
        m.note === scoreLine(r.result) &&
        m.winner === r.result.winner,
    )
  ) {
    state.history = state.history.filter((m) => m.room !== r.id);
    state.history.unshift({
      room: r.id,
      winner: r.result.winner,
      date: new Date(r.result.time).toLocaleDateString("en-GB"),
      note: scoreLine(r.result),
      summary:
        lists.map((list, i) => teams[i] + "\n" + list.join(", ")).join("\n\n") +
        (r.shared ? "\nShared · " + r.shared : ""),
    });
    localStorage.prime = JSON.stringify(state);
  }
}
async function sync(action = "read", fields = {}) {
  if (action === "read" && (busy || sync.reading)) return;
  if (action === "read") sync.reading = true;
  if (action !== "read" && busy) return false;
  if (action !== "read") busy = true;
  try {
    let r;
    try {
      r = await request(action, fields);
    } catch (error) {
      // A competing call or a lost reply may have already settled the toss.
      if (action !== "toss") throw error;
      const current = await request("read");
      if (current.first === null) throw error;
      r = current;
    }
    if (r.lobby && action === "create" && modal.open) modal.close();
    if(r.linkRoom && action==="create"){
      roomId=r.id;
      access=fields.access;
      sessionStorage.setItem("organiser-"+r.id,access);
      history.replaceState(null,"",shortLink("o",r.id));
    }
    if(r.linkRoom && compact && ["d","m"].includes(compact[1]) && !r.canJoin && r.role<0 && !match){
      main.innerHTML='<h1>Invalid captain link</h1><p>Ask the organiser to resend your private link.</p><a class="access" href="./">Back to Play</a>';
      return false;
    }
    if(r.linkRoom && r.canJoin && action==="read"){
      r=await request("join");
    }
    if (!r.linkRoom && r.official && ["create", "join"].includes(action)) {
      roomId = r.id;
      if (r.lobby) {
        manage = r.role === 2;
        history.replaceState(
          null,
          "",
          roomLink() + (manage ? "&manage=1" : "&captain=" + ticket),
        );
      } else {
        history.replaceState(null, "", roomLink());
        ticket = null;
      }
    }
    if (r.key) {
      key = r.key;
      localStorage.setItem("lastRoom", r.id);
      roomId = r.id;
      localStorage.setItem("seat-" + roomId, key);
      history.replaceState(null, "", roomLink());
      ticket = null;
    }
    if (match && r.version < match.version) return;
    if (!match) openRoom();
    if (r.closed) {
      window.stopVoice?.();
      forgetRoom();
      location.replace("./");
      return;
    }
    const changed =
      !match ||
      match.picks.length !== r.picks.length ||
      match.waiting !== r.waiting ||
      match.phase !== r.phase ||
      match.first !== r.first ||
      match.shared !== r.shared ||
      String(match.seats) !== String(r.seats) ||
      match.result?.time !== r.result?.time ||
      match.result?.winner !== r.result?.winner ||
      match.result?.start !== r.result?.start ||
      match.result?.end !== r.result?.end ||
      match.role !== r.role;
    const justTossed = r.lobby && r.first !== null &&
      (match ? match.first === null : !r.phase && !sessionStorage.getItem("toss-"+r.id));
    const finished = r.lobby && r.result && !match?.result;
    match = r;
    if (changed) drawRoom();
    if(r.linkRoom && action==="create")$("#board .invites")?.scrollIntoView({block:"nearest"});
    if (justTossed) queueToss(r);
    if (finished && action !== "finish") {
      if (modal.open) modal.close();
      notice("Result saved · Returning to Play");
      setTimeout(() => $("#board [data-live=home]")?.click(), 4000);
    }
    window.syncVoice?.(r);
    window.cupUpdate?.(r);
    window.refreshConnection?.(r);
    $("#status").textContent =
      "● Live · " +
      (r.role < 0 ? "Spectator" : r.role === 2 ? (r.linkRoom?"Organiser":"Main admin") : teams[r.role]);
    const log = $("#messages");
    if (lastChat !== JSON.stringify(r.chat)) {
      const atBottom=log.scrollHeight-log.clientHeight-log.scrollTop<48;
      lastChat = JSON.stringify(r.chat);
      log.innerHTML =
        r.chat
          .map(
            (m) =>
              "<p><b>" +
              esc(m.author) +
              "</b> " +
              esc(m.message) +
              (m.clipId
                ? '<button class="link" data-note="' +
                  m.clipId +
                  '">Play voice</button>'
                : "") +
              (m.time
                ? "<small>" +
                  new Date(m.time).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  }) +
                  "</small>"
                : "") +
              "</p>",
          )
          .join("") || "<p>Start the conversation.</p>";
      $("#discussion summary").textContent = "Room chat · " + r.chat.length;
      if(atBottom)log.scrollTop = log.scrollHeight;
      $("#openChat").textContent="Chat"+(r.chat.length?" · "+r.chat.length:"");
    }
    if (!timer)
      timer = setInterval(() => {
        if (!document.hidden) sync();
      }, 1600);
    return true;
  } catch (error) {
    if (
      action === "read" &&
      /closed|expired|Invalid room/.test(error.message)
    ) {
      window.stopVoice?.();
      forgetRoom();
      clearInterval(timer);
      live.innerHTML = "";
      main.innerHTML = '<h1>Room closed</h1><a href="./">Return to Play</a>';
      return;
    }
    if (action === "read" && match) $("#status").textContent = "Reconnecting…";
    else if (action === "read" && !match) {
      clearTimeout(sync.retry);
      sync.retry = setTimeout(() => {
        if (!match && !document.hidden) sync();
      }, 5000);
    } else if (action === "create") {
      modal.innerHTML =
        "<h1>Toss unavailable</h1><p>" +
        esc(error.message) +
        "</p>" +
        act("Try again", fields.lobby ? "lobby" : "create", "dark") +
        act("Close", "cancel");
      modal.showModal();
    } else notice(error.message);
    if (action === "read" && !match)
      main.innerHTML =
        '<h1>Reconnecting…</h1><p>We’ll retry automatically.</p><button data-live="retry">Retry now</button><a href="./">Return to Play</a>';
    return false;
  } finally {
    if (action !== "read") busy = false;
    else sync.reading = false;
  }
}
document.addEventListener("click", async (e) => {
  const id = e.target.closest("[data-live]")?.dataset.live;
  if (!id) return;
  if(id==="replayToss")return queueToss(match,true);
  if(id==="rollback"){
    const player=match.picks.at(-1)?.player,index=match.picks.length;
    if(player&&confirm("Return "+player+" to the available players for everyone?"))await sync("rollback",{player,index});
    return;
  }
  if (id === "retry") return sync();
  if (id === "squads") {
    const text =
      teams
        .map(
          (t, i) =>
            t +
            "\n" +
            [
              captains[i],
              ...match.picks.filter((p) => p.role === i).map((p) => p.player),
            ].join(", "),
        )
        .join("\n\n") + (match.shared ? "\nCommon · " + match.shared : "");
    if (navigator.share) return navigator.share({ text }).catch(() => {});
    return show(
      "Final squads",
      '<textarea readonly rows="8">' + esc(text) + "</textarea>",
    );
  }
  if (id === "lobby") {
    if (modal.open) modal.close();
    if (busy || watching || e.target.disabled) return;
    e.target.disabled = true;
    const label=e.target.textContent;
    e.target.textContent="Creating room…";
    try {
      await sync("create", { lobby:true,linkRoom:true,access:crypto.randomUUID(),players:[...state.players] });
    } catch (err) {
      notice(err.message);
    } finally {
      e.target.disabled = false;
      e.target.textContent=label;
    }
    return;
  }
  if (id === "heads" || id === "tails")
    return sync("toss", { call: Number(id === "tails") });
  if (id === "common") {
    modal.innerHTML =
      "<h1>Common player</h1><p>Plays for both teams. Your turn stays with you.</p>" +
      match.players
        .map((p, i) =>
          match.picks.some((x) => x.player === p)
            ? ""
            : act(esc(p), "sharePlayer" + i, "wide"),
        )
        .join("") +
      act("Cancel", "cancel");
    modal.showModal();
    return;
  }
  if (id.startsWith("sharePlayer")) {
    modal.close();
    return sync("common", {
      player: match.players[Number(id.slice(11))],
      index: match.picks.length,
    });
  }
  if (id === "home") {
    if (
      match.role === 2 &&
      state.stage === 0 &&
      JSON.stringify(state.players) === JSON.stringify(match.players)
    ) {
      state = newDay();
      localStorage.prime = JSON.stringify(state);
    }
    sessionStorage.removeItem("resume-" + roomId);
    delete localStorage.recentDraft;
    forgetRoom();
    location.replace("./");
    return;
  }
  if (id === "resume") {
    location.href =
      location.origin + location.pathname + "#watch=" + localStorage.lastRoom;
    location.reload();
    return;
  }
  if (id === "merge") {
    const seen = new Set(state.regulars.map(normalize));
    for (const n of starterNames)
      if (!seen.has(normalize(n)) && state.regulars.length < 500) {
        state.regulars.push(n);
        seen.add(normalize(n));
      }
    modal.close();
    render();
    notice("Regulars saved on this phone");
    return;
  }
  if (id === "begin") return sync("startMatch");
  if (id === "over") {
    modal.innerHTML =
      "<h1>End match?</h1><p>Both teams will see that the match has finished.</p>" +
      grid(act("Cancel", "cancel") + act("End match", "ended", "dark"));
    modal.showModal();
    return;
  }
  if (id === "ended") {
    modal.close();
    if (await sync("finishMatch")) $("#board [data-live=finish]")?.click();
    return;
  }
  if (id === "create") {
    if (modal.open) modal.close();
    if (!["localhost", "127.0.0.1"].includes(location.hostname)) {
      try {
        const info = await request("panel");
        if (info.role < 0) {
          modal.innerHTML =
            adminLogin(info.authenticated) + act("Close", "cancel", "link");
          modal.showModal();
          return;
        }
        if (info.role !== 2) {
          modal.innerHTML =
            "<h1>" +
            teams[info.role] +
            "</h1><p>Start the official draft and invite the other captain.</p>" +
            act("Toss & invite", "seat" + info.role, "dark wide") +
            act("Cancel", "cancel", "link");
          modal.showModal();
          return;
        }
      } catch (err) {
        modal.innerHTML =
          "<h1>Two phones</h1><p>" +
          esc(err.message) +
          '</p><a class="access" target="_top" href="https://prime-duel-cricket-726.lustrousbegonia8.chatgpt.site/">Open hosted app</a>' +
          act("Retry", "create") +
          act("Close", "cancel");
        modal.showModal();
        return;
      }
    }
    modal.innerHTML =
      "<h1>Two phones</h1><p>Choose your team. After the toss, send the private link to the other captain.</p>" +
      teams
        .map((t, i) => act("Play as " + t, "seat" + i, "dark wide"))
        .join("") +
      act("Cancel", "cancel", "link");
    modal.showModal();
    return;
  }
  if (id.startsWith("seat")) {
    modal.close();
    if (
      await sync("create", {
        host: Number(id.at(-1)),
        players: state.players,
        shared: state.shared,
        caller: state.caller || 0,
        call: state.call,
        snake: state.snake,
      })
    )
      showInvite(true);
  } else if (id === "accept") await sync("join", { ticket });
  else if (id === "cancel") modal.close();
  else if(id==="dariya" || id==="mishra")showInvite(true,id==="dariya"?0:1);
  else if (id === "captain" || id === "watch") showInvite(id === "captain");
  else if (id === "copy") {
    try {
      await navigator.clipboard.writeText($("#inviteURL").value);
      modal.close();
      notice("Link copied");
    } catch {
      $("#inviteURL").select();
    }
  } else if (id === "send")
    navigator.share({ title:"Prime Draft",text:modal.querySelector("h1").textContent+" · Open to join",url: $("#inviteURL").value }).catch(error=>{
      if(error.name!=="AbortError")notice("Sharing unavailable. Tap Copy link instead.");
    });
  else if (id === "leave") location.replace("./");
  else if (id === "end") {
    modal.innerHTML =
      "<h1>Close the room?</h1><p>Both captains and all spectators will disconnect.</p>" +
      grid(act("Cancel", "cancel") + act("End room", "terminate", "dark"));
    modal.showModal();
  } else if (id === "terminate") await sync("end");
  else if (id === "name") {
    modal.innerHTML =
      '<label>Chat name<input maxlength="22" id="fan"></label>' +
      act("Save", "fan", "dark");
    modal.showModal();
  } else if (id === "fan") {
    localStorage.chatAlias = sessionStorage.fan = $("#fan").value.trim();
    modal.close();
  } else if (id.startsWith("pick")) {
    const player = match.players[Number(id.slice(4))];
    const index = match.picks.length;
    modal.innerHTML =
      "<h1>Pick " +
      esc(player) +
      "?</h1>" +
      grid(act("Cancel", "cancel") + act("Confirm", "choose", "dark"));
    modal.showModal();
    modal.querySelector("[data-live=choose]").onclick = async () => {
      modal.close();
      await sync("pick", { player, index });
    };
  } else if (id === "finish") {
    modal.innerHTML =
      scoreForm([...captains, ...match.players]) +
      grid(act("Cancel", "cancel") + act("Save result", "score", "dark"));
    modal.showModal();
  } else if (id === "score") {
    const scores = readScores();
    if (!scores) {
      return;
    }
    if (await sync("finish", scores)) {
      modal.close();
      $("#board [data-live=home]")?.click();
    }
  }
});
const backRoom = new URLSearchParams(location.search).get("returnRoom");
if (!roomId && backRoom && /^[a-f0-9-]{36}$/.test(backRoom)) {
  const saved = sessionStorage.getItem("return-" + backRoom);
  if (saved) {
    roomId = backRoom;
    ticket = saved;
    sessionStorage.removeItem("return-" + backRoom);
    history.replaceState(null, "", roomLink() + "&captain=" + ticket);
  }
}
if (roomId) {
  watching = true;
  main.innerHTML = '<div class="skeleton">Joining room…</div>';
  $("aside").hidden = true;
  sync();
}

function forgetRoom() {
  if (localStorage.lastRoom === roomId) localStorage.removeItem("lastRoom");
  localStorage.removeItem("seat-" + roomId);
}
let starterNames = [];
if (
  !roomId &&
  localStorage.lastRoom &&
  localStorage.getItem("seat-" + localStorage.lastRoom)
) {
  live.innerHTML = act("↗ Resume captain room", "resume", "link");
}
if (!roomId && hash.has("regulars")) {
  history.replaceState(null, "", location.pathname);
  const incoming = hash
    .get("regulars")
    .split("\n")
    .map((s) => s.trim());
  if (
    incoming.length <= 500 &&
    incoming.every(
      (n) =>
        n &&
        n.length <= 48 &&
        ![...teams, ...captains].map(normalize).includes(normalize(n)),
    )
  ) {
    starterNames = incoming;
    modal.innerHTML =
      '<h1>Add regulars?</h1><p>Save these players on this phone. Existing attendance stays the same.</p><div class="review">' +
      incoming.map((n) => "<p>" + esc(n) + "</p>").join("") +
      "</div>" +
      grid(act("Cancel", "cancel") + act("Save players", "merge", "dark"));
    modal.showModal();
  }
}

window.addEventListener("online", () => {
  if (roomId) sync();
});
