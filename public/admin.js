const loginPath = "/signin-with-chatgpt?return_to=%2F%3Fpanel%3D1";
const signOut = "/signout-with-chatgpt?return_to=%2F";
let panelData;
function adminButton(label, command, style = "link") {
  return `<button class="${style}" data-admin="${command}">${label}</button>`;
}
function adminLogin(authenticated) {
  return `<div class="pitch"><small>Prime Draft</small><h1>Admin sign in</h1><p>Manage players, rooms and match results.</p></div>
  <form id="ownerForm" method="post">
    <label>Email address<input name="email" type="email" autocapitalize="none" autocomplete="username" required></label>
    <label>Password<input name="password" type="password" maxlength="256" autocomplete="current-password" required></label>
    <span role="alert"></span><button class="dark wide">Sign in as admin</button>
  </form>
  <a class="access" target="_top" href="${authenticated ? signOut : loginPath}">${authenticated ? "Switch ChatGPT account" : "Captain sign-in with ChatGPT"}</a>`;
}
document.addEventListener("submit", async e=>{
  const form=e.target;
  if(form.id!=="ownerForm") return;
  e.preventDefault();
  const button=form.querySelector("button"), status=form.querySelector("[role=alert]");
  if(button.disabled) return;
  button.disabled=true;
  status.textContent="Signing in…";
  try {
    const {token}=await request("ownerLogin",Object.fromEntries(new FormData(form)));
    if(!token) throw Error("Admin sign-in is unavailable.");
    sessionStorage.setItem("primeOwner",token);
    form.reset();
    if(page==="Admin") await loadPanel();
  } catch(err){
    status.textContent=err.message;
    button.disabled=false;
  }
});
function adminPanel() {
  const { role, authenticated, defaults, extra, matches } = panelData;
  if (role < 0) return adminLogin(authenticated);
  const owner = role === 2;
  const label = owner ? "Ritik · Main admin" : teams[role];
  const results = matches.filter((m) => m.result);
  const wins = (t) => results.filter((m) => m.result.winner === t).length;
  const tied = results.filter((m) => m.result.winner === "Tie").length;
  const liveRooms = matches.filter((m) => !m.closed && !m.expired && !m.result);
  const team = teams[role];
  const metrics = owner
    ? [
        ["Dariya", wins(teams[0])],
        ["Tied", tied],
        ["Mishra", wins(teams[1])],
      ]
    : [
        ["Won", wins(team)],
        ["Lost", wins(teams[1 - role])],
        [
          "Win rate",
          results.length
            ? Math.round((100 * wins(team)) / results.length) + "%"
            : "—",
        ],
      ];
  const memberList = [...defaults, ...extra];
  return `<div class="pitch panel${role}"><small>${owner ? "League controls" : "Captain dashboard"}</small>
 <h1>${label}</h1><p>${owner ? "Manage both squads and correct official scores." : "Only you can pick for " + team + "."}</p>
 <div class="metrics">${metrics.map(([k, v]) => "<div><b>" + v + "</b>" + k + "</div>").join("")}</div></div>
 <div class="matchCard"><b>${["Venue manager", "Attendance manager", "Match director"][role]}</b><p>${["Update the venue, time, fees and booking status.", "Manage capacity, replies and the waiting list.", "Create or cancel match days and manage every setting."][role]}</p>${button("Match planner", "tab-Plan", "dark wide")}</div>
 <div class="row"><b>Live rooms · ${liveRooms.length}</b>${adminButton("Refresh", "refresh")}</div>
 ${
   liveRooms
     .map(
       (
         m,
       ) => `<div class="matchCard"><b>${m.waiting ? (m.lobby ? "Waiting for captains" : "Waiting for " + teams[1 - m.host]) : m.phase === "playing" ? "Match in progress" : m.phase === "finished" ? "Ready for result" : "Draft & squads"}</b>
 <p>${new Date(m.created).toLocaleDateString()} · ${m.count} players · ${m.lobby ? "Two captains" : teams[m.host]}</p>
 ${m.selected.length ? "<p>" + (owner ? "Picked" : "Your picks") + " · " + m.selected.map(esc).join(", ") + "</p>" : ""}
 <a class="access" href="/#watch=${m.id}" data-admin="open:${m.id}">Open room →</a>
 ${owner ? adminButton("Close room", "end:" + m.id) : ""}</div>`,
     )
     .join("") || "<p>No active rooms. Select attendance to create one.</p>"
 }
 ${adminButton(state.stage ? "Return to match setup" : "Choose players & create room", "setup", "dark wide")}
 ${owner?'<button hidden data-push="send">Send match reminder</button>':""}
 <h3>Shared players · ${memberList.length}</h3>
 <div class="row"><input id="memberName" maxlength="48" aria-label="Shared player name" placeholder="Player name">${adminButton("Add", "add", "dark")}</div>
 <details><summary>View shared roster</summary>${memberList.map((name, i) => '<div class="row member">' + esc(name) + (owner ? adminButton("Remove", "remove:" + i) : "") + "</div>").join("")}</details>
 <h3>Official results · ${results.length}</h3><p>Based on the latest 100 rooms. One-phone games stay on that device.</p>
 ${results.map((m) => "<article><b>" + esc(m.result.winner) + "<em>" + new Date(m.result.time).toLocaleDateString() + " · " + esc(scoreLine(m.result)) + "</em></b>" + (owner ? adminButton("Edit", "correct:" + m.id) : "") + "</article>").join("")}
 ${panelData.passwordSession ? adminButton("Sign out","logout","access wide") : '<a class="access" target="_top" href="'+signOut+'">Sign out</a>'}`;
}
async function loadPanel(data) {
  page = "Admin";
  const epoch = (loadPanel.epoch = (loadPanel.epoch || 0) + 1);
  loadPanel.failed = false;
  main.innerHTML = '<div class="skeleton">Checking team access…</div>';
  try {
    const current = data || (await request("panel"));
    if (epoch !== loadPanel.epoch || page !== "Admin" || watching) return;
    panelData = current;
    if (panelData.role >= 0)
      syncRegulars([...panelData.defaults, ...panelData.extra]);
    if (page === "Admin") render();
    if(current.role===2)window.pushOptions?.();
  } catch (err) {
    if (page !== "Admin" || epoch !== loadPanel.epoch || watching) return;
    loadPanel.failed = true;
    main.innerHTML =
      adminLogin(false) +
      "<p>" +
      "Couldn’t check your account. Reconnect and retry." +
      "</p>" +
      adminButton("Retry", "refresh");
  }
}
document.addEventListener("click", async (e) => {
  const control = e.target.closest("[data-admin]");
  if (!control) return;
  e.preventDefault();
  const [cmd, id] = control.dataset.admin.split(":");
  const d = panelData;
  try {
    if(cmd==="logout"){
      await request("ownerLogout");
      sessionStorage.removeItem("primeOwner");
      panelData=null;
      return loadPanel();
    }
    if (cmd === "refresh") {
      scrollTo(0, 0);
      return loadPanel();
    }
    if (cmd === "open") {
      const token = sessionStorage.getItem("resume-" + id);
      location.href =
        "/#watch=" +
        id +
        (d.role === 2
          ? "&manage=1"
          : /^[a-f0-9-]{36}$/.test(token)
            ? "&captain=" + token
            : "");
      location.reload();
      return;
    }
    if (cmd === "setup") {
      const saved = new Set(state.regulars.map(normalize));
      const additions = [...d.defaults, ...d.extra].filter(
        (n) => !saved.has(normalize(n)),
      );
      if (additions.length + saved.size > 500)
        return notice("Make space in Players first.");
      state.regulars.push(...additions);
      page = "Play";
      render();
      scrollTo(0, 0);
      return;
    }
    if (cmd === "add") {
      const name = $("#memberName").value.trim();
      if (!name) return notice("Enter a player name.");
      return loadPanel(await request("addMember", { name }));
    }
    if (
      cmd === "remove" &&
      confirm("Remove from the shared roster? Local lists are unchanged.")
    ) {
      return loadPanel(
        await request("removeMember", {
          name: [...d.defaults, ...d.extra][id],
        }),
      );
    }
    if (cmd === "end" && confirm("End the room for everyone?")) {
      await request("end", { id });
      return loadPanel();
    }
    if (cmd === "correct") {
      const m = d.matches.find((r) => r.id === id);
      modal.innerHTML =
        scoreForm([
          ...captains,
          ...m.selected,
          ...(m.result.star ? [m.result.star] : []),
        ]) +
        grid(
          button("Cancel", "close") +
            adminButton("Correct", "save:" + id, "dark"),
        );
      $("#winner").value = m.result.winner;
      $("#groundStart").value = m.result.start || "";
      $("#groundEnd").value = m.result.end || "";
      modal.showModal();
    }
    if (cmd === "save") {
      const scores = readScores();
      if (!scores) return;
      await request("correct", { id, ...scores });
      modal.close();
      return loadPanel();
    }
  } catch (err) {
    if (modal.open) modal.close();
    notice(err.message);
  }
});
if (!watching && new URLSearchParams(location.search).has("panel")) loadPanel();

if (
  !watching &&
  !new URLSearchParams(location.search).has("panel") &&
  !hash.has("list") &&
  !hash.has("plan") &&
  !hash.has("regulars") &&
  !["localhost", "127.0.0.1"].includes(location.hostname)
) {
  request("panel")
    .then((data) => {
      if (data.role < 0 || watching || page !== "Play") return;
      if (syncRegulars([...data.defaults, ...data.extra])) {
        const entry = $("main form input");
        const draft = entry?.value;
        render();
        if (entry && draft && $("main form input"))
          $("main form input").value = draft;
      }
    })
    .catch(() => {});
}

window.addEventListener("online", () => {
  if (!watching && page === "Admin" && loadPanel.failed) loadPanel();
});
