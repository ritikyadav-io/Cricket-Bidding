const $ = (selector) => document.querySelector(selector);
const main = $("main"),
  modal = $("#action");
const teams = ["Prime Dariya", "Prime Mishra"];
const captains = ["Dariya", "Mishra"];
const fresh = () => ({
  roles: {},
  history: [],
  trades: [],
  stage: 0,
  players: [],
  regulars: [],
  shared: "",
  picks: [],
  snake: false,
});
let state = fresh();
try {
  state = { ...fresh(), ...JSON.parse(localStorage.prime || "null") };
} catch {}
if (
  window.initialRegulars?.length &&
  state.rosterLoaded !== "squad20" &&
  !/^#(watch=|[dmwo][A-Za-z0-9_-]{22})/.test(location.hash)
) {
  const existing = new Set(state.regulars.map(normalize));
  for (const player of window.initialRegulars) {
    if (!existing.has(normalize(player)) && state.regulars.length < 500)
      state.regulars.push(player);
  }
  state.rosterLoaded = "squad20";
}
let pausedGame;
function pauseGame(){
  pausedGame=JSON.parse(JSON.stringify(state));
  try {localStorage.primePaused=JSON.stringify(pausedGame)} catch {}
  state={...newDay(),players:state.players,shared:state.shared};
}
function forgetPause(){
  pausedGame=null;
  try{localStorage.removeItem("primePaused")}catch{}
}
function gameRoute(){
  history.replaceState({tab:"Play",attendance:true},"");
  history.pushState({tab:"Play",game:true},"");
}
try{
  const saved=JSON.parse(localStorage.primePaused||"null");
  if(saved?.stage>0 && validBackup(saved))pausedGame=saved;
}catch{}
if(state.stage>0&&!location.hash&&!new URLSearchParams(location.search).has("returnRoom"))pauseGame();
const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const button = (title, id, style = "") =>
  `<button class="${style}" data-action="${id}">${title}</button>`;
const grid = (html) => '<div class="grid">' + html + "</div>";
const owner = (i) =>
  state.first ^ (state.snake ? Math.floor((i + 1) / 2) % 2 : i % 2);
const squads = () => {
  const lists = captains.map((name, t) => [
    name,
    ...state.picks.filter((_, i) => owner(i) === t),
  ]);
  for (const [a, b] of state.trades) {
    const x = lists[0].indexOf(a),
      y = lists[1].indexOf(b);
    if (x > 0 && y > 0) {
      lists[0][x] = b;
      lists[1][y] = a;
    }
  }
  return lists;
};
const pool = () =>
  state.players.filter((p) => p !== state.shared && !state.picks.includes(p));
const size = () => Math.floor(state.players.length / 2) + 1;
const summary = () =>
  squads()
    .map((list, i) => teams[i] + "\n" + list.join(", "))
    .join("\n\n") + (state.shared ? "\n\nShared player — " + state.shared : "");
function jersey(i) {
  return `<div class="team"><svg width="90" height="74" viewBox="0 0 100 86" aria-hidden="true">
  <path fill="${i ? "#78142b" : "#102979"}" stroke="white" stroke-width="2" d="M34 4 Q50 14 66 4 L85 11 98 32 82 42 76 32 76 82 24 82 24 32 18 42 2 32 15 11Z"/>
  <path fill="${i ? "#ff544a" : "#3d81ff"}" d="M15 12 34 5 50 22 66 5 85 12 76 32 50 43 24 32Z"/>
  <path fill="none" stroke="white" stroke-width="4" d="M34 5 50 20 66 5 M5 28 20 37 M95 28 80 37"/>
  <text x="50" y="69" fill="white" text-anchor="middle" style="font:34px sport">${i ? "PM" : "PD"}</text></svg>${teams[i]}</div>`;
}
function footer(label, action, title, disabled = false) {
  return `<footer><div><b>${label}</b><button class="primary" data-action="${action}" ${disabled ? "disabled" : ""}>${title} →</button></div></footer>`;
}
function syncRegulars(names, restore = false) {
  const known = new Set(state.regulars.map(normalize));
  const seen = new Set(
    Array.isArray(state.syncedNames) ? state.syncedNames : [],
  );
  const additions = names.filter(
    (n) => !known.has(normalize(n)) && (restore || !seen.has(normalize(n))),
  );
  if (state.regulars.length + additions.length > 500) {
    notice("Roster full. Make space in Players first.");
    return false;
  }
  state.regulars.push(...additions);
  state.syncedNames = [...new Set(names.map(normalize))];
  return additions.length > 0;
}
let attendanceFilter = "all";
function attendance() {
  const { players, regulars, shared } = state,
    odd = players.length % 2,
    selected = new Set(players);
  const count = regulars.length,
    previous = state.previous?.some((p) => regulars.includes(p));
  const controls = `<form><input maxlength="30000" aria-label="Player names" placeholder="New player" required><button class="dark">+ Add player</button></form>
 <div class="quick">${pausedGame||state.players.length?button("Restart","reset","link startOver"):""}<button data-weather class="link">Weather</button><button data-scores class="link">Live scores</button>${button("Import list", "excel", "link")}${button("Paste names", "paste", "link")}${previous ? button("Last lineup", "last", "link") : ""}</div>`;
  const rows = regulars
    .map((p, i) => {
      const present = selected.has(p);
      if (attendanceFilter !== "all" && present !== (attendanceFilter === "in"))
        return "";
      return `<button data-action="toggle-${i}" aria-pressed="${present}"><span aria-hidden="true">${matchUI.icon(present?"check":"plus")}</span><b>${esc(p)}</b></button>`;
    })
    .join("");
  return `<div class="attendance">
 <div class="row pickTitle"><h1>Who’s in?</h1><span class="count" aria-live="polite">${players.length+2} playing</span>${matchUI.search()}</div>
 ${pausedGame ? '<div class="savedRound"><span>Saved · '+["","Toss","Draft","Squads"][pausedGame.stage]+'</span>'+button("Resume","resumeGame","link")+'</div>':""}
 <p>${players.length<2?"Both captains are in. Pick "+(2-players.length)+" more.":size()+" a side"+(odd?" · One shared player":"")+" · Tap names to edit."}</p>
 ${
   count
     ? `<div class="checkTabs" aria-label="Filter regulars">${[
         ["all", "All", count],
         ["in", "Playing", selected.size],
         ["out", "To check", count - selected.size],
       ]
         .map(
           ([k, label, total]) =>
             `<button data-action="filter-${k}" aria-pressed="${attendanceFilter === k}">${label} ${total}</button>`,
         )
         .join("")}</div>
 <div class="row rosterBar">
 ${odd && players.length > 1 ? '<select aria-label="Shared player"><option value="">Choose shared player</option>' + players.map((p, i) => `<option value="${i}" ${shared === p ? "selected" : ""}>Shared · ${esc(p)}</option>`).join("") + "</select>" : `<span class="tag">Regulars · ${count}</span>`}
 ${button(selected.size === count ? "Clear all" : "Select all", selected.size === count ? "none" : "all", "link")}
 </div>
 ${rows ? '<div class="people">' + rows + "</div>" : '<p class="empty">' + (attendanceFilter === "in" ? "Tap All to choose your first player." : "Everyone is in.") + "</p>"}
 <p id="searchEmpty" hidden>No matching players.</p><div class="row">${button("Edit regulars", "tab-Roster", "link")}${button("Share attendance", "roll", "link")}</div>`
     : '<p class="accessNote">Add or import names below to start a room.</p>'
 }
 ${controls}</div>
 <footer class="chooseMode"><div>
 <button data-action="next" ${players.length<2||(odd&&!shared)?"disabled":""}>One phone</button>
 <button class="primary" data-live="lobby" ${players.length<2?"disabled":""}>Create live room →</button>
 </div></footer>`;
}
function medallion(face = 0) {
  return `<div class="arena" aria-label="${face ? "Tails" : "Heads"}"><div class="token ${face ? "tail" : ""}">
  <div class="side"><span>★ PRIME ★</span><strong>H</strong>HEADS</div>
  <div class="side reverse"><span>★ PRIME ★</span><strong>T</strong>TAILS</div>
  </div></div>`;
}
function toss() {
  if (state.first != null)
    return (
      `<div class="center">${medallion(state.face ?? state.first)}<h1>${teams[state.first]} wins</h1><p>First pick goes to ${captains[state.first]}.</p>
      <div class="receipt"><div>Call<b>${captains[state.caller || 0]} · ${state.call ? "Tails" : "Heads"}</b></div><div>Landed<b>${(state.face ?? state.first) ? "Tails" : "Heads"}</b></div><div>Teams<b>${size()} a side</b></div></div></div>` +
      footer(
        state.snake ? "Snake draft" : "Classic draft",
        "next",
        "Start draft",
      )
    );
  return (
    `<div class="center"><h1>Toss for first pick</h1><p>Call either side before flipping.</p>${medallion(state.call)}</div>
  <label>Who calls?<select id="caller"><option>Prime Dariya</option><option ${state.caller ? "selected" : ""}>Prime Mishra</option></select></label>
  ${grid(["Heads", "Tails"].map((v, j) => button(v, "call-" + j, state.call === j ? "dark" : "")).join(""))}
  <label>Pick order<select><option>Classic · A B A B</option><option ${state.snake ? "selected" : ""}>Snake · A B B A</option></select></label>
  <button class="wide remote" data-live="lobby">Create live room →</button>
` +
    footer(size() + " a side", "flip", "Flip · 1 phone", state.call == null)
  );
}
function upNext(first, snake, n, left) {
  if (left < 2) return "";
  return (
    '<div class="upcoming" aria-label="Next picks"><small>Next</small>' +
    Array.from({ length: Math.min(left - 1, 3) }, (_, i) => {
      const pick = n + i + 1;
      const team = first ^ (snake ? Math.floor((pick + 1) / 2) % 2 : pick % 2);
      return (
        '<span class="next' +
        team +
        '">' +
        (pick + 1) +
        " · " +
        captains[team] +
        "</span>"
      );
    }).join("") +
    "</div>"
  );
}
function draft(locked = false) {
  const n = state.picks.length,
    done = !pool().length;
  return `<h1>${locked ? "Final squads" : done ? "Review teams" : teams[owner(n)] + " picks"}</h1>
  ${upNext(state.first, state.snake, n, pool().length)}
  ${
    done
      ? ""
      : grid(
          pool()
            .map((p, i) =>
              button(
                esc(p) +
                  (role(p) === roles[0] ? "" : "<em>" + role(p) + "</em>"),
                "pick-" + i,
              ),
            )
            .join(""),
        )
  }
  ${matchUI.squads(grid(
    squads()
      .map(
        (list, i) =>
          "<section><b>" +
          teams[i] +
          "</b><br>" +
          list.map(esc).join("<br>") +
          "</section>",
      )
      .join(""),
  ),"local")}
  ${state.shared ? "<p>Shared player · " + esc(state.shared) + "</p>" : ""}
  ${n ? button("Pick history", "log", "link") : ""}
  ${done && !locked ? button("Trade players", "trade", "link") : ""}
  ${locked ? (state.recorded ? button("Result saved · View", "tab-Rivalry", "dark") : state.phase === "finished" ? button("Save winner", "result", "dark wide") : state.phase === "playing" ? button("End match", "over", "dark wide") : button("Start match", "begin", "dark wide")) : state.trades.length ? button("Undo swap", "revert", "link") : n ? button("↶ Undo last pick", "undo", "link") : ""}
  ${locked ? "" : footer(done ? "All picked" : "Pick " + (n + 1) + " of " + (n + pool().length), done ? "next" : "reset", done ? "Lock teams" : "Restart")}`;
}
function render() {
  try {
    localStorage.prime = JSON.stringify(state);
    $("#saveError").hidden = true;
  } catch {
    $("#saveError").hidden = false;
  }

  tabs();
  document.querySelector("aside .active")?.setAttribute("aria-current", "page");
  document.title =
    (page === "Play"
      ? ["Attendance", "Toss", "Draft", "Squads"][state.stage]
      : page) + " · Prime Draft";
  if (page !== "Play") {
    main.innerHTML = {
      Roster: roster,
      Rivalry: rivalry,
      Admin: adminPanel,
      Plan: () => planView(),
      Kit: () => supplies(),
      Data: dataPage,
      Cup: () => cupView(),
    }[page]();
    if (page === "Kit") refreshKit();
    return;
  }
  const stages = ["Players", "Toss", "Draft", "Squads"];
  main.innerHTML =
    "<nav>" +
    stages
      .map((s, i) => (i === state.stage ? "<strong>" + s + "</strong>" : s))
      .join("<i></i>") +
    '</nav>' + (state.stage?'':matchUI.hero()) +
    (state.stage ? '<div class="roundNav">'+button(matchUI.icon("back")+" Players","playersHome","link")+button("Restart","reset","link")+'</div>' :
      "") +
    [
      attendance,
      toss,
      draft,
      () =>
        draft(true) +
        button("Download poster", "poster", "link") +
        button("Play again", "again", "link") +
        footer(size() + " a side", "share", "Share squads"),
    ][state.stage]();
  matchUI.mount();
}
function show(title, body, action, label) {
  modal.innerHTML =
    "<h1>" +
    title +
    "</h1>" +
    body +
    grid(
      button("Close", "close") + (action ? button(label, action, "dark") : ""),
    );
  modal.setAttribute("aria-label", title);
  modal.showModal();
}
function add(text) {
  attendanceFilter = "all";
  const players = [...state.players],
    regulars = [...state.regulars];
  function reject() {
    state.players = players;
    state.regulars = regulars;
    show(
      "Check your list",
      "Use up to 48 characters per name, 99 guests per entry and 500 saved players. No changes were made.",
    );
  }
  if (text.length > 30000) return reject();
  const known = new Set(
    [...captains, ...state.players].map((p) => p.toLowerCase()),
  );
  let guest = 1;
  for (let p of text.split(/[,;\n\\]/)) {
    if (/\+\s*\d{3,}\s*$/.test(p)) return reject();
    const extra = p.match(/\+\s*(\d{1,2})\s*$/);
    if (extra) p = p.slice(0, extra.index);
    p = p
      .trim()
      .replace(/^\d+[.)]\s*/, "")
      .replace(/\s+/g, " ");
    if (!p || teams.some((t) => normalize(t) === normalize(p))) continue;
    if (p.length > 48) return reject();
    if (extra)
      for (let j = 0; j < Number(extra[1]); j++) {
        while (known.has("random " + guest)) guest++;
        const g = "Random " + guest++;
        if (!state.regulars.includes(g)) state.regulars.push(g);
        if (state.regulars.length > 500) return reject();
        state.players.push(g);
        known.add(normalize(g));
      }
    if (known.has(p.toLowerCase())) continue;
    const name =
      state.regulars.find((r) => r.toLowerCase() === p.toLowerCase()) || p;
    if (!state.regulars.includes(name)) state.regulars.push(name);
    if (state.regulars.length > 500) return reject();
    state.players.push(name);
    known.add(name.toLowerCase());
  }
  if (players.length === state.players.length)
    return show(
      "Check names",
      "Enter a new player or add a surname for a duplicate.",
    );
  if (!(state.players.length % 2)) state.shared = "";
  render();
}
document.onsubmit = (e) => {
  if(e.target.id==="ownerForm") return;
  e.preventDefault();

  add($("main form input").value);
  if (!modal.open) $("main form input")?.focus();
};
document.onchange = (e) => {
  if (e.target.closest("#scorePage")) return;
  if (
    page === "Plan" ||
    modal.contains(e.target) ||
    e.target.id === "itemSearch"
  )
    return;
  if (e.target.tagName !== "SELECT") return;
  if (state.stage === 0) state.shared = state.players[e.target.value] || "";
  else if (e.target.id === "caller") state.caller = e.target.selectedIndex;
  else state.snake = !!e.target.selectedIndex;
  render();
};
document.onclick = async (e) => {
  const action = e.target.closest("[data-action]")?.dataset.action;
  if (!action || watching) return;
  const [cmd, i] = action.split("-");
  modal.close();
  switch (cmd) {
    default:
      return actions(cmd, i);
    case "close":
      return;
    case "filter":
      attendanceFilter = i;
      break;
    case "roll": {
      const text = [
        "Prime Draft · " + (state.players.length + 2) + " playing",
        ...captains,
        ...state.players.map((n) => (n === state.shared ? n + " (shared)" : n)),
      ].join("\n");
      if (navigator.share) return navigator.share({ text }).catch(() => {});
      return show(
        "Attendance",
        '<textarea readonly rows="9">' + esc(text) + "</textarea>",
      );
    }
    case "paste":
      return show(
        "Paste names",
        '<textarea rows="6" placeholder="One per line, comma-separated, or paste spreadsheet rows"></textarea>',
        "import",
        "Add list",
      );
    case "import":
      return pastePlayers($("#action textarea").value);
    case "last":
      state.players = state.previous.filter((p) => state.regulars.includes(p));
      state.shared = "";
      break;
    case "add":
      return add(state.regulars[i]);
    case "remove":
      state.players.splice(i, 1);
      state.shared = "";
      break;
    case "playersHome":
      pauseGame();
      attendanceFilter="all";
      scrollTo(0,0);
      break;
    case "resumeGame":
      if(!pausedGame)return;
      if(!pausedGame.players.every(n=>state.regulars.includes(n)))return show("Roster changed","Restore missing players or start a new toss.");
      state={...pausedGame,regulars:state.regulars,roles:state.roles,history:state.history};
      forgetPause();
      gameRoute();
      scrollTo(0,0);
      break;
    case "next":
      if(!state.stage && pausedGame)return show("Start a new toss?","This replaces the saved game. Your roster and match history stay saved.","newToss","Start toss");
      if(!state.stage)gameRoute();
      state.stage++;
      scrollTo(0,0);
      break;
    case "newToss":
      forgetPause();
      gameRoute();
      state.stage=1;
      scrollTo(0, 0);
      break;

    case "call":
      state.call = Number(i);
      break;
    case "flip":
      state.face = crypto.getRandomValues(new Uint8Array(1))[0] % 2;
      state.first = (state.caller || 0) ^ (state.call === state.face ? 0 : 1);
      render();
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const token = $(".token"),
          next = $("footer button");
        next.disabled = true;
        token.classList.add("spinning");
        setTimeout(() => {
          next.disabled = false;
          token.classList.remove("spinning");
        }, 1650);
      }
      return;
    case "pick":
      return show(
        "Confirm pick",
        "<p>" +
          esc(pool()[i]) +
          " joins " +
          teams[owner(state.picks.length)] +
          "</p>",
        "confirm-" + i,
        "Confirm",
      );
    case "confirm":
      state.picks.push(pool()[i]);
      scrollTo(0, 0);
      break;
    case "undo":
      state.picks.pop();
      break;
    case "begin":
      state.phase = "playing";
      break;
    case "over":
      return show(
        "End match?",
        "Save the winner and booking time after the match.",
        "ended",
        "End match",
      );
    case "ended":
      state.phase = "finished";
      render();
      return actions("result");
    case "reset":
      return show(
        "Start over?",
        "<p>Clear this session and keep your regular players.</p>",
        "clear",
        "Start over",
      );
    case "clear":
      forgetPause();
      scrollTo(0,0);
      attendanceFilter = "all";
      state = newDay();
      page = "Play";
      break;
    case "again":
      state = { ...newDay(), players: state.players, shared: state.shared };
      break;
    case "share":
      try {
        if (navigator.share) return await navigator.share({ text: summary() });
        await navigator.clipboard.writeText(summary());
        return show("Squads copied", "Ready to paste into WhatsApp.");
      } catch (err) {
        if (err.name !== "AbortError")
          show(
            "Copy squads",
            '<textarea rows="8" readonly>' + esc(summary()) + "</textarea>",
          );
      }
      return;
  }
  render();
};
$("#date").textContent = new Date().toLocaleDateString("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});
if (!/^#(watch=|[dmwo][A-Za-z0-9_-]{22})/.test(location.hash) && !location.hash.startsWith("#list="))
  render();
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  if (navigator.serviceWorker.controller)
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      () => location.reload(),
      { once: true },
    );
  navigator.serviceWorker.register("./sw.js").catch(() => {
    const help = document.getElementById("installHelp");
    if (help)
      help.textContent =
        "Online mode · Offline storage is unavailable in this browser.";
  });
}
