let watching = false,
  match,
  timer,
  busy = false,
  lastChat = "";
const live = $("#live");

const hash = new URLSearchParams(location.hash.slice(1));
let roomId = hash.get("watch"),
  ticket = hash.get("captain");
const roomLink = () => location.origin + location.pathname + "#watch=" + roomId;
let key = roomId ? localStorage.getItem("seat-" + roomId) : null;
const act = (label, id, cls = "") =>
  `<button class="${cls}" data-live="${id}">${label}</button>`;
function scoreForm(names) {
  return `<h1>Who won?</h1><p>Enter the final runs to calculate the winner and score difference.</p>
 <div class="grid">${teams.map((t, i) => `<label>${t}<input id="runs${i}" type="number" min="0" max="9999" required inputmode="numeric" placeholder="Runs"></label>`).join("")}</div>
 <label>Player of the match<select id="star"><option value="">Optional</option>${names.map((n) => "<option>" + esc(n) + "</option>").join("")}</select></label><p id="calculation" role="status"></p>`;
}
function readScores() {
  const [a, b] = [0, 1].map((i) => $("#runs" + i).valueAsNumber);
  if (![a, b].every((n) => Number.isInteger(n) && n >= 0 && n <= 9999))
    return null;
  return {
    a,
    b,
    star: $("#star").value,
    winner: a === b ? "Tie" : teams[Number(b > a)],
  };
}
const scoreLine = (r) =>
  r.a +
  " – " +
  r.b +
  " · " +
  (r.a === r.b ? "Level scores" : Math.abs(r.a - r.b) + " run gap") +
  (r.star ? " · MVP " + r.star : "");
document.addEventListener("input", () => {
  if (!modal.open || !$("#calculation")) return;
  const r = readScores();
  $("#calculation").textContent = r
    ? r.winner + " · " + scoreLine(r)
    : "Enter both totals from 0 to 9999.";
});
function notice(msg) {
  const el = $("#notice");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(notice.timer);
  notice.timer = setTimeout(() => (el.hidden = true), 4000);
}
async function request(action, fields = {}) {
  const safe = ["panel", "read", "planRead", "planList"].includes(action);
  const payload = JSON.stringify({ action, id: roomId, key, ...fields });
  const ctrl = new AbortController(),
    deadline = setTimeout(() => ctrl.abort(), 8500);
  let data;
  try {
    const res = await fetch(
      action === "panel" ? "/api/team" : "/api/room",
      action === "panel"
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
    if (!safe)
      throw Error(
        "Could not confirm this change. Check for updates before retrying.",
      );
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
              Error("Server returned HTTP " + x.status + ". Reload and retry."),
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
        reject(Error("Connection timed out. Retry when your signal improves."));
      x.send(payload);
    });
  } finally {
    clearTimeout(deadline);
  }
  if (data.error) throw Error(data.error);
  return data;
}
function showInvite(captain = false) {
  const url = roomLink() + (captain ? "&captain=" + match.ticket : "");
  modal.innerHTML =
    "<h1>" +
    (captain ? "Private captain link" : "Spectator link") +
    "</h1><p>" +
    (captain
      ? "Send only to " +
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
    '<div id="groupCall"></div><div id="board"></div><div id="calls"></div><details id="discussion"><summary>Room chat</summary><div id="messages" role="log"></div><form id="talk"><input id="message" maxlength="250" aria-label="Chat message" placeholder="Share a thought" required><button class="dark">Send</button></form></details><div id="tools"></div>';
  $("#talk").onsubmit = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const field = $("#message");
    if (
      await sync("chat", {
        message: field.value,
        name: sessionStorage.fan || localStorage.chatAlias || "Guest",
      })
    )
      field.value = "";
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
    r.role < 0 ? "Spectator" : r.role === 2 ? "Main admin" : teams[r.role];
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
  if (
    r.result &&
    r.role >= 0 &&
    !state.history.some(
      (m) => m.room === r.id && m.note === scoreLine(r.result),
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
  if (busy && action === "read") return;
  if (action !== "read" && busy) return false;
  if (action !== "read") busy = true;
  try {
    const r = await request(action, fields);
    if (r.official && ["create", "join"].includes(action)) {
      roomId = r.id;
      history.replaceState(null, "", roomLink());
      ticket = null;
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
      forgetRoom();
      location.replace("./");
      return;
    }
    const changed =
      !match ||
      match.picks.length !== r.picks.length ||
      match.waiting !== r.waiting ||
      match.phase !== r.phase ||
      match.result?.time !== r.result?.time ||
      match.role !== r.role;
    match = r;
    if (changed) drawRoom();
    window.refreshConnection?.(r);
    $("#status").textContent =
      "● Live · " +
      (r.role < 0 ? "Spectator" : r.role === 2 ? "Main admin" : teams[r.role]);
    const log = $("#messages");
    if (lastChat !== JSON.stringify(r.chat)) {
      lastChat = JSON.stringify(r.chat);
      log.innerHTML =
        r.chat
          .map(
            (m) =>
              "<p><b>" +
              esc(m.author) +
              "</b> " +
              esc(m.message) +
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
      log.scrollTop = log.scrollHeight;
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
      forgetRoom();
      clearInterval(timer);
      live.innerHTML = "";
      main.innerHTML = '<h1>Room closed</h1><a href="./">Return to Play</a>';
      return;
    }
    if (action === "read" && match) $("#status").textContent = "Reconnecting…";
    else if (action === "create") {
      modal.innerHTML =
        "<h1>Toss unavailable</h1><p>" +
        esc(error.message) +
        "</p>" +
        act("Try again", "create", "dark") +
        act("Close", "cancel");
      modal.showModal();
    } else notice(error.message);
    if (action === "read" && !match)
      main.innerHTML =
        '<h1>Unable to join</h1><button onclick="location.reload()">Retry</button><a href="./">Return to Play</a>';
    return false;
  } finally {
    if (action !== "read") busy = false;
  }
}
document.addEventListener("click", async (e) => {
  const id = e.target.closest("[data-live]")?.dataset.live;
  if (!id) return;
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
    return sync("finishMatch");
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
    navigator.share({ url: $("#inviteURL").value }).catch(() => {});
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
      $("#calculation").textContent = "Enter both scores.";
      return;
    }
    if (await sync("finish", scores)) modal.close();
  }
});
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
