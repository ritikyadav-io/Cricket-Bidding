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
function attendance() {
  const { players, shared, regulars } = state;
  const odd = players.length % 2;
  const saved = regulars.filter((p) => !players.includes(p));
  return `<h1>Who's playing today?</h1><p>Dariya and Mishra are in as captains. Add the rest below.</p>
  <form><input maxlength="30000" aria-label="Player names" placeholder="Player names" required><button class="dark">+ Add player</button></form>
  <div class="tools">${button("Paste list", "paste")}${button("Excel list", "excel")}${button("Roster", "tab-Roster")}</div>
  <div class="row"><span class="tag">Playing · ${players.length + 2}</span>${button("Manage data", "tab-Data", "link")}</div>
  ${odd ? '<label>Shared player for both teams<select><option value="">Choose one…</option>' + players.map((p, i) => `<option value="${i}" ${shared === p ? "selected" : ""}>${esc(p)}</option>`).join("") + "</select></label>" : ""}
  ${players.map((p, i) => `<article><span class="avatar">${esc([...p][0].toUpperCase())}</span><b>${esc(p)}</b>${button("Edit", "edit-" + regulars.indexOf(p), "link")}<button aria-label="Remove ${esc(p).replaceAll('"', "&quot;")} from attendance" data-action="remove-${i}">×</button></article>`).join("") || '<p class="empty">Add at least two players to start the toss.</p>'}
  ${saved.length ? "<h3>Regulars</h3>" + grid(saved.map((p) => button("+ " + esc(p), "add-" + regulars.indexOf(p))).join("")) : ""}
  ${footer(size() + " a side" + (odd ? " + 1 shared" : ""), "next", "Continue to toss", players.length < 2 || (odd && !shared))}`;
}
function toss() {
  if (state.first != null)
    return (
      `<div class="center"><div class="coin">${(state.face ?? state.first) ? "TAILS" : "HEADS"}</div><h1>${teams[state.first]} wins</h1><p>First pick goes to ${captains[state.first]}.</p></div>` +
      footer(
        state.snake ? "Snake draft" : "Classic draft",
        "next",
        "Start draft",
      )
    );
  return (
    `<div class="center"><h1>First pick toss</h1><p>Call either side before flipping.</p><div class="coin">VS</div></div>
  <label>Who calls?<select id="caller"><option>Prime Dariya</option><option ${state.caller ? "selected" : ""}>Prime Mishra</option></select></label>
  ${grid(["Heads", "Tails"].map((v, j) => button(v, "call-" + j, state.call === j ? "dark" : "")).join(""))}
  <label>Pick order<select><option>Classic · A B A B</option><option ${state.snake ? "selected" : ""}>Snake · A B B A</option></select></label>
  ${button("← Edit attendance", "back", "link")}` +
    footer(size() + " a side", "flip", "Flip coin", state.call == null)
  );
}
function draft(locked = false) {
  const n = state.picks.length,
    done = !pool().length;
  return `<h1>${locked ? "Final squads" : done ? "Review teams" : teams[owner(n)] + " picks"}</h1>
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
  ${grid(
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
  )}
  ${state.shared ? "<p>Shared player · " + esc(state.shared) + "</p>" : ""}
  ${n ? button("Pick history", "log", "link") : ""}
  ${done && !locked ? button("Trade players", "trade", "link") : ""}
  ${locked ? (state.recorded ? button("Result saved · View", "tab-Rivalry", "dark") : button("Record result", "result", "dark")) : state.trades.length ? button("Undo swap", "revert", "link") : n ? button("↶ Undo last pick", "undo", "link") : ""}
  ${locked ? "" : footer(done ? "All picked" : "Pick " + (n + 1) + " of " + (n + pool().length), done ? "next" : "reset", done ? "Lock teams" : "Restart")}`;
}
function render() {
  try {
    localStorage.prime = JSON.stringify(state);
    $("#saveError").hidden = true;
  } catch {
    $("#saveError").hidden = false;
  }
  window.publishDraft?.();
  tabs();
  document.querySelector("aside .active")?.setAttribute("aria-current", "page");
  document.title =
    (page === "Play"
      ? ["Attendance", "Toss", "Draft", "Squads"][state.stage]
      : page) + " · Prime Draft";
  if (page !== "Play") {
    main.innerHTML = { Roster: roster, Rivalry: rivalry, Data: dataPage }[
      page
    ]();
    return;
  }
  const stages = ["Players", "Toss", "Draft", "Squads"];
  main.innerHTML =
    "<nav>" +
    stages
      .map((s, i) => (i === state.stage ? "<strong>" + s + "</strong>" : s))
      .join("<i></i>") +
    '</nav><div class="banner">' +
    jersey(0) +
    jersey(1) +
    '<div class="vs">VS</div></div>' +
    [
      attendance,
      toss,
      draft,
      () =>
        draft(true) +
        button("Download poster", "poster", "link") +
        button("Play again with these players", "again", "link") +
        button("New day", "reset", "link") +
        footer(size() + " a side", "share", "Share squads"),
    ][state.stage]();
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
  e.preventDefault();

  add($("main input").value);
  $("main input").focus();
};
document.onchange = (e) => {
  if (modal.contains(e.target)) return;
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
    case "paste":
      return show(
        "Paste names",
        '<textarea rows="6" placeholder="One per line or comma-separated"></textarea>',
        "import",
        "Add list",
      );
    case "import":
      return add($("textarea").value);
    case "add":
      return add(state.regulars[i]);
    case "remove":
      state.players.splice(i, 1);
      state.shared = "";
      break;
    case "next":
      state.stage++;
      scrollTo(0, 0);
      break;
    case "back":
      state.stage--;
      break;
    case "call":
      state.call = Number(i);
      break;
    case "flip":
      state.face = crypto.getRandomValues(new Uint8Array(1))[0] % 2;
      state.first = (state.caller || 0) ^ (state.call === state.face ? 0 : 1);
      render();
      $(".coin").classList.add("flip");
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
    case "reset":
      return show(
        "Start over?",
        "<p>Clear this session and keep your regular players.</p>",
        "clear",
        "Start over",
      );
    case "clear":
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
if (!location.hash.startsWith("#watch=")) render();
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  if (navigator.serviceWorker.controller)
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      () => location.reload(),
      { once: true },
    );
  navigator.serviceWorker.register("./sw.js");
}
