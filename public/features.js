let page = "Play",
  pending,
  filter = "";
const roles = ["Unassigned", "Batter", "Bowler", "All-rounder", "Keeper"];
const role = (p) => state.roles["@" + p] || roles[0];
const normalize = (p) => p.trim().replace(/\s+/g, " ").toLowerCase();
const newDay = () => ({
  ...fresh(),
  rosterLoaded: state.rosterLoaded,
  syncedNames: state.syncedNames,
  previous: state.players.length ? [...state.players] : state.previous,
  regulars: state.regulars,
  roles: state.roles,
  history: state.history,
  snake: state.snake,
});
function tabs() {
  $("aside").innerHTML = ["Play", "Plan", "Roster", "Kit", "Cup", "Rivalry"]
    .map((t) =>
      button(
        { Cup: "Rush", Roster: "Players", Rivalry: "Results" }[t] || t,
        "tab-" + t,
        t === page ? "active" : "",
      ),
    )
    .join("");
}
function roster() {
  return (
    "<h1>Player roster</h1><p>" +
    state.regulars.length +
    " regulars · " +
    state.players.length +
    ' playing alongside the captains</p><input type="search" placeholder="Search players" aria-label="Search players">' +
    (state.stage === 0
      ? grid(button("Select all", "all") + button("Clear lineup", "none"))
      : "<p>Attendance is locked for this draft.</p>") +
    (state.regulars
      .map(
        (p, i) =>
          `<article><span class="avatar">${esc([...p][0].toUpperCase())}</span><b>${esc(p)}<em>${role(p)}</em></b>${button("Edit", "edit-" + i, "link")}${state.stage === 0 ? button(state.players.includes(p) ? "✓" : "+", "toggle-" + i, state.players.includes(p) ? "dark" : "") : ""}</article>`,
      )
      .join("") ||
      "<p>Add players in Play or import your Excel list there.</p>") +
    footer(state.players.length + 2 + " playing", "tab-Play", "Back to play")
  );
}
document.oninput = (e) => {
  if (page === "Roster" && !e.target.closest("#scorePage") && e.target.type === "search") {
    document
      .querySelectorAll("article")
      .forEach(
        (a, i) =>
          (a.hidden = !normalize(state.regulars[i]).includes(
            normalize(e.target.value),
          )),
      );
    $("#emptySearch")?.remove();
    if (!document.querySelector("article:not([hidden])"))
      e.target.insertAdjacentHTML(
        "afterend",
        '<p id="emptySearch" role="status">No matching players. Try another name.</p>',
      );
  }
};
function rivalry() {
  const h = state.history;
  const wins = (t) => h.filter((m) => m.winner === t).length;
  return (
    '<div class="pitch"><small>Head to head</small><h1>' +
    (wins(teams[0]) === wins(teams[1])
      ? "Series level"
      : teams[Number(wins(teams[1]) > wins(teams[0]))] + " lead") +
    "</h1><p>" +
    h.length +
    " played · " +
    h.filter((m) => m.winner === "Tie").length +
    " tied</p></div>" +
    grid(
      teams
        .map(
          (t) =>
            "<section>" +
            t +
            "<h1>" +
            wins(t) +
            (wins(t) === 1 ? " win" : " wins") +
            "</h1><em>" +
            (h.length ? Math.round((wins(t) * 100) / h.length) : 0) +
            "% win rate</em></section>",
        )
        .join(""),
    ) +
    "<h3>Match history</h3>" +
    (h
      .map(
        (m, i) =>
          "<article><b>" +
          esc(m.winner) +
          "<em>" +
          esc(m.date) +
          " · " +
          esc(m.note) +
          "</em></b>" +
          button("View", "view-" + i, "link") +
          "</article>",
      )
      .join("") ||
      '<p class="empty">Record your first result after locking squads.</p>')
  );
}
function dataPage() {
  return (
    "<h1>Backup &amp; restore</h1><p>Saved on this device.</p>" +
    (state.stage === 0
      ? "<h3>Player list</h3><p>Import an .xlsx file with a Name column. Role and Playing are optional.</p>" +
        button("Import player list", "excel", "dark")
      : "") +
    "<h3>Full backup</h3><p>Includes the roster, current draft and match history.</p>" +
    grid(button("Save backup", "backup") + button("Restore", "restore")) +
    "<h3>Current session</h3>" +
    button("Start a new day", "reset")
  );
}
function saveFile(name, content) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([content], { type: "application/octet-stream" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
let excelLoading;
function loadExcel() {
  if (window.ExcelJS) return Promise.resolve();
  if (!excelLoading)
    excelLoading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "excel.js";
      script.onload = () => resolve();
      script.onerror = () => {
        excelLoading = null;
        script.remove();
        reject(Error("Excel unavailable"));
      };
      document.head.append(script);
    });
  return excelLoading;
}
async function importSheet(file) {
  const bytes = await file.arrayBuffer();
  const zip = new DataView(bytes);
  if (bytes.byteLength < 22 || zip.getUint32(0, true) !== 0x04034b50)
    throw Error();
  let end = bytes.byteLength - 22;
  while (end >= 0 && zip.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw Error();
  let offset = zip.getUint32(end + 16, true),
    total = 0;
  const count = zip.getUint16(end + 10, true);
  if (count > 500) throw Error();
  for (let i = 0; i < count; i++) {
    if (zip.getUint32(offset, true) !== 0x02014b50) throw Error();
    total += zip.getUint32(offset + 24, true);
    if (total > 20000000) throw Error();
    offset +=
      46 +
      zip.getUint16(offset + 28, true) +
      zip.getUint16(offset + 30, true) +
      zip.getUint16(offset + 32, true);
  }
  await loadExcel();
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes);
  const sheet =
    book.getWorksheet("Players") ||
    book.worksheets.find((w) => w.actualRowCount);
  if (!sheet || sheet.actualRowCount > 550 || sheet.columnCount > 100)
    throw Error();
  const table = [];
  sheet.eachRow((r) => {
    const cells = [];
    r.eachCell((cell, i) => {
      cells[i - 1] = cell.text.trim();
    });
    table.push(cells);
  });
  reviewTable(table);
}
function pastePlayers(text) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length > 550 || text.length > 30000)
    return show("Check list", "Use 500 players or fewer.");
  if (
    !text.includes("\t") &&
    !/^(name|full name|player|player name|players)([,;]|$)/i.test(
      lines[0].trim(),
    )
  )
    return add(text);
  try {
    reviewTable(lines.map((l) => l.split(text.includes("\t") ? "\t" : /[,;]/)));
  } catch {
    show(
      "Check list",
      "Use a Name column with one player per row. Mark Playing as Yes or No.",
    );
  }
}
function reviewTable(table) {
  const aliases = [
    "name",
    "player",
    "player name",
    "full name",
    "players",
    "player names",
  ];
  let col = -1,
    headers = [],
    start = 0;
  for (let i = 0; i < Math.min(10, table.length); i++) {
    const fields = Array.from(table[i], (v) => normalize(String(v ?? "")));
    const n = fields.findIndex((v) => aliases.includes(v));
    if (n !== -1) {
      col = n;
      headers = fields;
      start = i + 1;
      break;
    }
  }
  if (col < 0) {
    const used = new Set();
    for (const row of table)
      row.forEach((v, i) => {
        if (String(v).trim()) used.add(i);
      });
    if (used.size !== 1) throw Error();
    col = [...used][0];
  }
  const names = new Set([...captains, ...teams].map(normalize));
  let skip = 0;
  const rows = [];
  const saved = new Map(state.regulars.map((v) => [normalize(v), v]));
  table.slice(start).forEach((r) => {
    const read = (n) => String(r[n] ?? "").trim();
    const p = read(col).replace(/\s+/g, " ");
    if (!p) return;
    const key = normalize(p);
    if (names.has(key)) {
      skip++;
      return;
    }
    names.add(key);
    const status = normalize(read(headers.indexOf("playing")));
    if (
      ![
        "",
        "yes",
        "no",
        "true",
        "false",
        "1",
        "0",
        "present",
        "absent",
      ].includes(status)
    )
      throw Error();
    rows.push({
      name: saved.get(key) || p,
      role: roles.find(
        (v) => normalize(v) === normalize(read(headers.indexOf("role"))),
      ),
      playing: !["no", "false", "0", "absent"].includes(status),
    });
  });
  if (
    rows.some((r) => r.name.length > 48) ||
    new Set([...state.regulars, ...rows.map((r) => r.name)].map(normalize))
      .size > 500
  )
    throw Error();
  if (!rows.length || rows.length > 500) throw Error();
  pending = rows;
  show(
    "Review list",
    "<p>Replace today’s attendance and keep your regulars. " +
      rows.filter((r) => r.playing).length +
      " playing plus captains · " +
      skip +
      ' duplicates or captains skipped.</p><div class="review">' +
      rows
        .map(
          (r) =>
            "<p>" +
            esc(r.name) +
            " · " +
            (r.playing ? "Playing" : "Absent") +
            "</p>",
        )
        .join("") +
      "</div>",
    "apply",
    "Import",
  );
}
function validBackup(s) {
  const str = (v) => typeof v === "string";
  const list = (a) =>
    Array.isArray(a) && a.every(str) && new Set(a).size === a.length;
  return (
    s &&
    [0, 1, 2, 3].includes(s.stage) &&
    list(s.regulars) &&
    (s.previous === undefined || list(s.previous)) &&
    s.regulars.length <= 500 &&
    s.regulars.every((p) => p.trim() && p.length <= 48) &&
    new Set([...captains, ...s.regulars].map(normalize)).size ===
      s.regulars.length + 2 &&
    list(s.players) &&
    list(s.picks) &&
    s.players.every((p) => s.regulars.includes(p)) &&
    s.picks.every((p) => s.players.includes(p) && p !== s.shared) &&
    str(s.shared) &&
    (s.stage === 0 ||
      (s.players.length >= 2 &&
        Boolean(s.shared) === Boolean(s.players.length % 2))) &&
    (s.stage >= 2 || !s.picks.length) &&
    (s.stage !== 3 ||
      s.picks.length + Number(Boolean(s.shared)) === s.players.length) &&
    [0, 1, undefined].includes(s.caller) &&
    [0, 1, undefined].includes(s.call) &&
    [0, 1, undefined].includes(s.face) &&
    (!s.shared || s.players.includes(s.shared)) &&
    [undefined, null, 0, 1].includes(s.first) &&
    (s.stage < 2 || s.first != null) &&
    typeof s.snake === "boolean" &&
    s.roles &&
    typeof s.roles === "object" &&
    Object.values(s.roles).every((v) => roles.includes(v)) &&
    Array.isArray(s.trades) &&
    s.trades.every((t) => list(t) && t.length === 2) &&
    Array.isArray(s.history) &&
    s.history.every(
      (m) => m && [m.date, m.note, m.winner, m.summary].every(str),
    )
  );
}
function chooseFile(excel) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = excel ? ".xlsx" : ".json";
  input.onchange = async () => {
    try {
      const f = input.files[0];
      if (!f) return;
      modal.innerHTML =
        '<div class="skeleton" role="status">Checking file…</div>';
      modal.showModal();
      if (f.size > 5000000) throw Error();
      if (excel) {
        if (!/\.xlsx$/i.test(f.name)) throw Error();
        return await importSheet(f);
      }
      pending = JSON.parse(await f.text());
      if (!validBackup(pending)) throw Error();
      show(
        "Replace all data?",
        "This backup contains " +
          pending.regulars.length +
          " players and " +
          pending.history.length +
          " results. It replaces this device’s current data.",
        "load",
        "Restore",
      );
    } catch {
      show(
        "Check file",
        excel
          ? "Use an .xlsx file with a Name column or one column of names. Up to 500 players, 48 characters each and 5 MB. Playing accepts Yes or No."
          : "Choose a valid Prime Draft JSON backup under 5 MB.",
      );
    }
  };
  input.click();
}
function actions(cmd, i) {
  const p = state.regulars[i];
  const lineup = state.players;
  const options = (arr) =>
    arr
      .map((v, j) => '<option value="' + j + '">' + esc(v) + "</option>")
      .join("");
  switch (cmd) {
    case "kitreset":
    case "kitclear":
    case "water":
    case "shopping":
      return kitAction(cmd);
    case "tab":
      if (i === "Plan") return showSchedule();
      page = i;
      scrollTo(0, 0);
      break;
    case "all":
      attendanceFilter = "all";
      state.players = [...state.regulars];
      state.shared = "";
      break;
    case "none":
      attendanceFilter = "all";
      state.players = [];
      state.shared = "";
      break;
    case "toggle":
      state.players = lineup.includes(p)
        ? lineup.filter((v) => v !== p)
        : [...lineup, p];
      state.shared = "";
      break;
    case "edit":
      return show(
        "Edit player",
        '<label>Name<input id="name" ' +
          (state.stage ? "readonly" : "") +
          ' value="' +
          esc(p).replaceAll('"', "&quot;") +
          '"></label><label>Role<select id="role">' +
          roles
            .map(
              (r) =>
                "<option " +
                (r === role(p) ? "selected" : "") +
                ">" +
                r +
                "</option>",
            )
            .join("") +
          "</select></label>" +
          (!state.stage ? button("Delete player", "forget-" + i, "link") : ""),
        "save-" + i,
        "Save",
      );
    case "forget":
      return show(
        "Remove player?",
        esc(p) + " will leave the roster and today’s list.",
        "delete-" + i,
        "Remove",
      );
    case "delete":
      state.regulars.splice(+i, 1);
      if (state.previous)
        state.previous = state.previous.filter((v) => v !== p);
      state.players = lineup.filter((v) => v !== p);
      state.shared = "";
      delete state.roles["@" + p];
      break;
    case "save": {
      const n = $("#name").value.trim().replace(/\s+/g, " ");
      if (
        !n ||
        n.length > 48 ||
        [...captains, ...state.regulars.filter((v) => v !== p)].some(
          (v) => normalize(v) === normalize(n),
        )
      )
        return show(
          "Name unavailable",
          "Enter a unique name up to 48 characters.",
        );
      state.regulars[i] = n;
      if (state.previous)
        state.previous = state.previous.map((v) => (v === p ? n : v));
      if (lineup.includes(p)) lineup[lineup.indexOf(p)] = n;
      if (state.shared === p) state.shared = n;
      delete state.roles["@" + p];
      state.roles["@" + n] = $("#role").value;
      break;
    }
    case "poster":
      return poster();
    case "excel":
      return chooseFile(true);
    case "backup":
      return saveFile("Prime-backup.json", JSON.stringify(state));
    case "restore":
      return chooseFile(false);
    case "load":
      state = pending;
      page = "Play";
      break;
    case "apply":
      state.players = [];
      state.shared = "";
      for (const r of pending) {
        if (!state.regulars.includes(r.name)) state.regulars.push(r.name);
        if (r.playing) state.players.push(r.name);
        if (r.role) state.roles["@" + r.name] = r.role;
      }
      page = "Play";
      break;
    case "trade":
      return show(
        "Swap players",
        squads()
          .map(
            (a, j) =>
              "<label>" +
              teams[j] +
              '<select id="team' +
              j +
              '">' +
              options(a.slice(1)) +
              "</select></label>",
          )
          .join("") + "<p>Both captains must agree before swapping.</p>",
        "swap",
        "Agree & swap",
      );
    case "swap": {
      const [a, b] = squads().map(
        (s, j) => s[1 + Number($("#team" + j).value)],
      );
      state.trades.push([a, b]);
      break;
    }
    case "revert":
      state.trades.pop();
      break;
    case "result":
      modal.setAttribute("aria-label","Who won?");
      if (state.phase !== "finished") return;
      modal.innerHTML =
        scoreForm([...captains, ...state.players]) +
        grid(
          button("Close", "close") + button("Save result", "record", "dark"),
        );
      modal.showModal();
      return;
    case "record": {
      if (state.recorded || state.phase !== "finished") return;
      const result = readScores();
      if (!result) {
        modal.showModal();

        return;
      }
      state.history.unshift({
        winner: result.winner,
        note: scoreLine(result),
        summary: summary(),
        date: new Date().toLocaleDateString("en-GB"),
      });
      state = newDay();
      page = "Play";
      notice("Winner saved in Results");
      break;
    }
    case "view":
      return show(
        "Match details",
        "<pre>" +
          esc(state.history[i].summary) +
          "</pre><p>" +
          esc(state.history[i].note) +
          "</p>",
      );
    case "log":
      return show(
        "Pick history",
        state.picks
          .map(
            (v, j) =>
              "<p>" +
              (j + 1) +
              " · " +
              teams[owner(j)] +
              " — " +
              esc(v) +
              "</p>",
          )
          .join("") +
          state.trades
            .map(([a, b]) => "<p>Swap · " + esc(a) + " ↔ " + esc(b) + "</p>")
            .join(""),
      );
    default:
      return;
  }
  render();
}
async function poster() {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  const lists = squads();
  canvas.width = 1080;
  canvas.height = Math.max(1200, 500 + lists[0].length * 74);
  const c = canvas.getContext("2d");
  function box(color, x, y, w, h) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function line(text, font, x, y, width, color = "#fff") {
    c.fillStyle = color;
    c.font = font;
    c.fillText(text, x, y, width);
  }
  box("#121a30", 0, 0, 1080, canvas.height);
  line("PRIME DRAFT", "100px sport", 62, 136, 960, "#c4fc52");
  line(
    new Date().toLocaleDateString("en-GB", { dateStyle: "long" }) +
      "   /   " +
      size() +
      " A SIDE",
    "bold 32px DM",
    66,
    202,
    950,
  );
  lists.forEach((list, i) => {
    const x = 56 + i * 500;
    box(i ? "#cc2341" : "#225bee", x, 266, 470, 100);
    line(teams[i].toUpperCase(), "56px sport", x + 22, 336, 420);
    list.forEach((name, j) => {
      const y = 380 + j * 74;
      box(j % 2 ? "#1c2741" : "#232f4b", x, y, 470, 72);
      line(
        name + (j ? "" : " (C)"),
        "bold 36px DM",
        x + 22,
        y + 49,
        426,
        j ? "#fff" : "#c4fc52",
      );
    });
  });
  if (state.shared)
    line(
      "Shared player · " + state.shared,
      "bold 36px DM",
      62,
      canvas.height - 50,
      934,
    );
  canvas.toBlob((blob) => saveFile("Prime-Squads.png", blob));
}
