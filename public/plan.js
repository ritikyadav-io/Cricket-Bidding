let schedule = null,
  eventPlan = null,
  planBusy = false;
const planHash = new URLSearchParams(location.hash.slice(1)).get("plan");
const planUrl = (id) => location.origin + "/#plan=" + id;
const planBtn = (label, action, cls = "link") =>
  `<button type="button" class="${cls}" data-plan="${action}">${label}</button>`;
function dayIndia() {
  return new Date(Date.now() + 19800000).toISOString().slice(0, 10);
}
function sunday() {
  const d = new Date(dayIndia());
  d.setUTCDate(d.getUTCDate() + 7 - d.getUTCDay());
  return d.toISOString().slice(0, 10);
}
function dateTitle(day) {
  return new Date(day).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
const matchTime = (p) =>
  p.start ? p.start + " – " + p.end + " IST" : "Time to be decided";
function tokenFor(id) {
  const k = "rsvp-" + id;
  if (!localStorage.getItem(k))
    localStorage.setItem(
      k,
      Array.from(crypto.getRandomValues(new Uint8Array(24)), (x) =>
        x.toString(16).padStart(2, "0"),
      ).join(""),
    );
  return localStorage.getItem(k);
}
async function showSchedule(
  id = planHash || sessionStorage.getItem("recentPlan"),
) {
  page = "Plan";
  const attempt = (showSchedule.attempt = (showSchedule.attempt || 0) + 1);
  showSchedule.pending = id || null;
  showSchedule.failed = false;
  scrollTo(0, 0);
  main.innerHTML = '<div class="skeleton">Checking the schedule…</div>';
  try {
    if (id) {
      const data = await request("planRead", { id, token: tokenFor(id) });
      if (page !== "Plan" || attempt !== showSchedule.attempt) return;
      eventPlan = data;
      sessionStorage.recentPlan = data.id;
    } else {
      const data = await request("planList");
      if (page !== "Plan" || attempt !== showSchedule.attempt) return;
      schedule = data;
      eventPlan = null;
    }
    render();
  } catch (e) {
    if (page !== "Plan" || attempt !== showSchedule.attempt) return;
    showSchedule.failed = true;
    if (!id) {
      eventPlan = null;
      schedule = { role: -1, plans: [] };
      render();
      main.insertAdjacentHTML(
        "beforeend",
        '<p role="status">Live schedule unavailable. Reconnect to check bookings.</p>' +
          planBtn("Refresh schedule", "refresh", "dark"),
      );
    } else {
      main.innerHTML =
        "<h1>Match invitation</h1><p>" +
        esc(e.message) +
        "</p>" +
        planBtn("Try again", "refresh", "dark") +
        planBtn("Schedule", "list");
    }
  }
}
function planView() {
  const p = eventPlan;
  if (!p) {
    if (!schedule) return "<p>Checking the schedule…</p>";
    return `<div class="pitch"><small>Next Sunday · India</small><h1>${dateTitle(sunday())}</h1><p>Plan the game and collect replies before the toss.</p></div><button data-weather class="wide">Check match weather</button>
 ${schedule.role === 2 ? planBtn("Schedule a match", "new", "dark wide") : ""}
 ${schedule.role < 0 ? '<h3>Have a match invite?</h3><p>Open your team’s private link or paste it here to see the list and add your name.</p><input id="planLink" type="url" aria-label="Match invitation" placeholder="Paste invite link">' + planBtn("Open invitation", "visit", "dark wide") + '<a class="access" href="/?panel=1">Organiser sign-in</a>' : "<h3>Upcoming matches</h3>" + (schedule.plans.map((x) => planBtn(dateTitle(x.day) + " →", "visit:" + x.id, "wide")).join("") || "<p>No games scheduled. Ritik can create a match.</p>")}`;
  }
  const { role, groups } = p,
    admin = role === 2,
    manager = admin || role === 1,
    venue = admin || role === 0;
  const locked = p.closed || p.cancelled || p.past;
  const attending =
    groups.Coming.length + p.captains.filter((s) => s === "Coming").length;
  const open = p.limit - 2 - groups.Coming.length;
  const status = p.cancelled
    ? "Cancelled"
    : p.past
      ? "Past match"
      : p.closed
        ? "Replies closed"
        : open
          ? open + " open spots"
          : "Waitlist open";
  const selected =
    p.mine && groups.Waitlist.includes(p.mine.name)
      ? "Waitlist"
      : p.mine?.status;
  const first = role >= 0;
  const block = (label, list) =>
    `<details ${label === "Coming" ? "open" : ""}><summary>${label} · ${list.length}</summary>${list.map((n, i) => '<div class="row member"><b>' + (i + 1) + ". " + esc(n) + "</b>" + (manager && !p.past ? planBtn("Remove", "drop:" + label + ":" + i) : "") + "</div>").join("") || "<p>No names yet.</p>"}</details>`;
  return `<div class="row">${planBtn("← Schedule", "list")}${planBtn("Refresh", "refresh")}</div>
 <div class="pitch"><small>${status}</small><h1>${dateTitle(p.day)}</h1><p>${matchTime(p)}</p><button data-weather>Check weather</button>
 <div class="metrics"><div><b>${attending}/${p.limit}</b>Confirmed</div><div><b>${groups.Maybe.length + p.captains.filter((x) => x === "Maybe").length}</b>Maybe</div><div><b>${groups.Waitlist.length}</b>Waiting</div></div></div>
 <div class="matchCard"><div class="row"><span class="tag">${p.kind}</span><strong class="booking">${p.booking}</strong></div><h3>${esc(p.venue || "Venue to be decided")}</h3>
 ${p.venue ? '<a href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.venue) + '" target="_blank" rel="noreferrer">View on Maps ↗</a>' : ""}
 ${p.cost != null ? "<p>₹" + p.cost + " total" + (attending ? " · ₹" + (p.cost / attending).toFixed(2) + " per confirmed player" : "") + "</p>" : ""}
 ${p.note ? "<p>" + esc(p.note) + "</p>" : ""}
 ${p.start && !p.cancelled ? planBtn("Add to calendar", "calendar") : ""}${venue && !p.past ? planBtn("Edit booking", "venue") : ""}</div>
 ${role === 0 || role === 1 ? "<h3>" + teams[role] + " · " + p.captains[role] + "</h3>" + (!p.cancelled && !p.past ? responses("captain") : "") : locked ? "<p>" + status + "</p>" : "<h3>" + (p.mine ? "Your reply · " + selected : "Are you coming?") + '</h3><input id="replyName" aria-label="Your name" placeholder="Your name" maxlength="48" value="' + esc(p.mine?.name || "").replaceAll('"', "&quot;") + '">' + responses("reply") + "<p>Everyone with the invite sees your name and reply. Edit on this browser.</p>" + (p.mine ? planBtn("Withdraw reply", "withdraw") : "")}
 <div class="grid">${planBtn("Share invite", "invite", "dark")}${planBtn("Share list", "share", "dark")}</div>
 <h3>Attendance</h3><p>Two spots reserved for captains. Waitlisted players move up in order.</p>
 ${captains.map((c, i) => '<div class="row member"><b>' + c + " · C</b>" + p.captains[i] + "</div>").join("")}
 ${Object.entries(groups)
   .map(([label, list]) => block(label, list))
   .join("")}
 ${first && !p.past && !p.cancelled ? "<h3>Match controls</h3>" + planBtn("Use confirmed players in draft", "draft", "wide dark") : ""}
 ${manager && !p.past && !p.cancelled ? '<label>Total capacity including captains<input id="cap" type="number" min="4" max="100" value="' + p.limit + '"></label>' + grid(planBtn("Save capacity", "capacity", "") + planBtn(p.closed ? "Reopen replies" : "Close replies", "lock", "")) : ""}
 ${admin && !p.past ? planBtn(p.cancelled ? "Restore match" : "Cancel match", "cancel") : ""}`;
}
function responses(type) {
  return (
    '<div class="choices">' +
    ["Coming", "Maybe", "Out"]
      .map((s) => planBtn(s, type + ":" + s, ""))
      .join("") +
    "</div>"
  );
}
function scheduleEditor(p) {
  const options = (list, value) =>
    list
      .map(
        (n) =>
          "<option " + (n === value ? "selected" : "") + ">" + n + "</option>",
      )
      .join("");
  modal.innerHTML = `<h1>${p ? "Edit booking" : "New match"}</h1>${p ? "" : '<label>Match day<input type="date" id="planDay" min="' + dayIndia() + '" value="' + sunday() + '"></label>'}
 <div class="grid"><label>Start · IST<input type="time" id="start"></label><label>End · IST<input type="time" id="end"></label></div>
 <label>Playing surface<select id="kind">${options(["Undecided", "Turf", "Ground"], p?.kind)}</select></label>
 <label>Venue or address<input id="venue" maxlength="100"></label>
 <label>Booking<select id="booking">${options(["Unconfirmed", "Enquired", "Booked", "Not booked"], p?.booking)}</select></label>
 <label>Total cost in ₹<input id="cost" type="number" min="0" placeholder="Optional"></label>
 <label>Instructions<textarea id="note" maxlength="240" placeholder="Meeting point, overs, what to bring"></textarea></label>
 <p id="planError" role="alert"></p>${grid(planBtn("Back", "dismiss", "") + planBtn("Save", p ? "save" : "create", "dark"))}`;
  if (p)
    for (const f of ["start", "end", "venue", "cost", "note"])
      $("#" + f).value = p[f] ?? "";
  modal.showModal();
}
function planText(p, full) {
  return [
    p.cancelled ? "CANCELLED" : "Prime Draft",
    dateTitle(p.day),
    matchTime(p),
    p.kind + " · " + p.booking,
    p.venue,
    p.cost != null ? "₹" + p.cost + " total" : "",
    p.note,
    full
      ? [
          ...captains.map((c, i) => c + " · " + p.captains[i]),
          ...Object.entries(p.groups).map(
            ([k, v]) =>
              k +
              " (" +
              v.length +
              ")\n" +
              v.map((n, i) => i + 1 + ". " + n).join("\n"),
          ),
        ].join("\n")
      : "Add your name and reply",
    planUrl(p.id),
  ]
    .filter(Boolean)
    .join("\n");
}
function calendar(p) {
  const iso = (v) =>
    new Date(v).toISOString().replace(/[-:]/g, "").replace(/\.000/, "");
  const stamp = (t) => iso(p.day + "T" + t + ":00+05:30");
  const data = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Prime Draft//Cricket//EN",
    "BEGIN:VEVENT",
    "UID:" + p.id + "@prime-draft",
    "DTSTAMP:" + iso(Date.now()),
    "DTSTART:" + stamp(p.start),
    "DTEND:" + stamp(p.end),
    "SUMMARY:Prime Dariya vs Prime Mishra",
    "LOCATION:" + p.venue.replace(/[\\,;]/g, "\\$&"),
    "URL:" + planUrl(p.id),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  saveFile("Prime-" + p.day + ".ics", data);
}
document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-plan]");
  if (!btn || planBusy) return;
  const [cmd, arg, index] = btn.dataset.plan.split(":");
  const p = eventPlan;
  try {
    if (cmd === "dismiss") return modal.close();
    if (cmd === "list") return showSchedule(null);
    if (cmd === "refresh")
      return showSchedule(
        showSchedule.failed ? showSchedule.pending : p?.id || null,
      );
    if (cmd === "visit") {
      const id =
        arg ||
        new URLSearchParams($("#planLink").value.split("#").pop()).get("plan");
      if (!id) return notice("Paste the complete invitation link.");
      return showSchedule(id);
    }
    if (cmd === "new" || cmd === "venue")
      return scheduleEditor(cmd === "new" ? null : p);
    if (cmd === "calendar") return calendar(p);
    if (cmd === "share" || cmd === "invite") {
      const value = planText(p, cmd === "share");
      if (navigator.share) {
        await navigator.share({ text: value });
        return;
      }
      show(
        "Share match",
        '<textarea readonly rows="9" id="planText">' +
          esc(value) +
          "</textarea>" +
          planBtn("Copy message", "copy"),
      );
      return;
    }
    if (cmd === "copy") {
      $("#planText").select();
      if (navigator.clipboard) {
        await navigator.clipboard.writeText($("#planText").value);
        modal.close();
        notice("Message copied");
      }
      return;
    }
    if (cmd === "draft") {
      if (state.stage !== 0)
        return notice("Finish or reset the current draft first.");
      if (p.groups.Coming.length < 2)
        return notice("At least two players need to confirm.");
      if (p.captains.some((s) => s !== "Coming"))
        return notice("Both captains need to confirm first.");
      if (
        !confirm(
          "Replace today’s attendance with confirmed players? Your regulars will stay saved.",
        )
      )
        return;
      const saved = new Map(state.regulars.map((n) => [normalize(n), n]));
      const players = p.groups.Coming.map((n) => saved.get(normalize(n)) || n);
      const next = [...new Set([...state.regulars, ...players])];
      if (next.length > 500) return notice("Make space in Players first.");
      state.regulars = next;
      state.players = players;
      state.shared = "";
      attendanceFilter = "all";
      page = "Play";
      render();
      scrollTo(0, 0);
      return;
    }
    const fields = p
      ? { id: p.id, version: p.version, token: tokenFor(p.id) }
      : {};
    let action;
    if (cmd === "save" || cmd === "create") {
      action = cmd === "save" ? "planVenue" : "planCreate";
      if (cmd === "create") fields.day = $("#planDay").value;
      for (const key of ["kind", "start", "end", "booking", "venue", "note"])
        fields[key] = $("#" + key).value;
      fields.cost = $("#cost").value === "" ? null : $("#cost").valueAsNumber;
    } else if (cmd === "reply" || cmd === "withdraw") {
      action = "planReply";
      fields.name = $("#replyName").value;
      fields.status = arg || "Withdraw";
    } else if (cmd === "captain") {
      action = "planCaptain";
      fields.status = arg;
    } else if (cmd === "drop") {
      fields.name = p.groups[arg][Number(index)];
      if (!confirm("Remove the reply from " + fields.name + "?")) return;
      action = "planRemove";
    } else if (cmd === "capacity") {
      action = "planLimit";
      fields.limit = $("#cap").valueAsNumber;
    } else if (cmd === "lock") action = "planLock";
    else if (cmd === "cancel") {
      if (
        !confirm(
          p.cancelled
            ? "Restore this match?"
            : "Cancel this match and stop replies?",
        )
      )
        return;
      action = "planCancel";
    } else return;
    const attempt = showSchedule.attempt;
    planBusy = true;
    btn.disabled = true;
    const result = await request(action, fields);
    modal.close();
    if (page !== "Plan" || attempt !== showSchedule.attempt) return;
    eventPlan = result;
    sessionStorage.recentPlan = result.id;
    render();
    notice(
      result.mine && result.groups.Waitlist.includes(result.mine.name)
        ? "You’re on the waitlist."
        : "Match updated",
    );
  } catch (err) {
    if (err.name === "AbortError") return;
    if (modal.open && $("#planError"))
      $("#planError").textContent = err.message;
    else notice(err.message);
  } finally {
    btn.disabled = false;
    planBusy = false;
  }
});
if (planHash && !watching) showSchedule(planHash);
// Refresh only on change. Preserve a partially written reply or capacity edit.
let checkingPlan = false;
setInterval(async () => {
  if (
    page !== "Plan" ||
    !eventPlan ||
    checkingPlan ||
    planBusy ||
    modal.open ||
    document.hidden ||
    (main.contains(document.activeElement) &&
      document.activeElement.matches("input,select,textarea"))
  )
    return;
  const old = eventPlan;
  checkingPlan = true;
  try {
    const next = await request("planRead", {
      id: old.id,
      token: tokenFor(old.id),
    });
    if (
      page !== "Plan" ||
      eventPlan !== old ||
      planBusy ||
      modal.open ||
      next.version <= old.version
    )
      return;
    const name = $("#replyName")?.value,
      cap = $("#cap")?.value;
    eventPlan = next;
    render();
    if (name && $("#replyName")) $("#replyName").value = name;
    if (cap && Number(cap) !== old.limit && $("#cap")) $("#cap").value = cap;
    notice("Attendance updated");
  } catch {
  } finally {
    checkingPlan = false;
  }
}, 15000);

window.addEventListener("online", () => {
  if (!watching && page === "Plan" && showSchedule.failed)
    showSchedule(showSchedule.pending);
});
