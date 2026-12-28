(() => {
  const home = document.createElement("div");
  home.id = "incoming";
  home.hidden = true;
  home.setAttribute("role", "status");
  main.before(home);
  const control = (op, label) =>
    '<button type="button" data-social="' + op + '">' + label + "</button>";
  const join = h => watching ? '<button class="dark" data-meeting="'+esc(h.id)+'">Join call</button><details><summary>Connection trouble?</summary><p>Everyone should open the same backup meeting. Jitsi may ask the host to sign in.</p><a class="access" target="_blank" rel="noopener noreferrer" href="https://meet.jit.si/PrimeDraft'+encodeURIComponent(h.id)+'">Open backup meeting ↗</a></details>' : "";
  const heading = (h) =>
    "<b>" + esc(h.name) + "</b> invited you to a video call";
  function settings() {
    modal.innerHTML =
      "<h1>Privacy & alerts</h1><p>Drafts, your display name and the latest room are saved on this device. Sign-in uses essential session cookies. The app sets no advertising cookies.</p><p>Alerts check your last room while the app is open. On iPhone, install the app on the Home Screen for notification support.</p>" +
      control(
        "notify",
        localStorage.roomNotify
          ? "Turn off device alerts"
          : "Allow device alerts",
      ) +
      '<button hidden data-push="subscribe">Manage match reminders</button>' + control("forget", "Forget recent room") +
      "<p>Camera and microphone access is requested only when you choose a call. LiveKit and shopping sites use their own permissions and cookies.</p>" +
      control("close", "Done");
    modal.showModal();
    window.pushOptions?.();
  }
  document.getElementById("menu").addEventListener("click", () => {
    if (!drawer.open) return;
    drawer.insertAdjacentHTML(
      "beforeend",
      control("settings", "Privacy & alerts"),
    );
  });
  async function alertUser(id, title, tag) {
    if (
      !localStorage.roomNotify ||
      window.Notification?.permission !== "granted" ||
      !navigator.serviceWorker
    )
      return;
    try {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(title, {
        tag,
        data: { id },
        icon: "/192.png",
      });
    } catch {}
  }
  function observe(r) {
    const h = r.huddle,
      last = r.chat.at(-1)?.time;
    const key = "prime-alert-" + r.id;
    const old = localStorage[key];
    if (h && localStorage.lastCallId !== h.id) {
      localStorage.lastCallId = h.id;
      if (localStorage.myInvite !== h.id)
        alertUser(r.id, h.name + " invited you to a call", "prime-call");
    }
    if (
      last &&
      old &&
      Number(old) < last &&
      (!watching || document.hidden || !$("#discussion")?.open)
    )
      alertUser(r.id, "New message in Prime Draft", "prime-chat");
    localStorage[key] = last || 0;
  }
  window.roomAlerts = (r) => {
    localStorage.recentDraft = r.id;
    home.hidden = true;
    observe(r);
    window.callCheck?.(r);
    const box = $("#groupCall"),
      h = r.huddle;
    if (!box || box.dataset.mark === (h?.id || "empty")) return;
    box.dataset.mark = h?.id || "empty";
    box.innerHTML =
      (h
        ? '<div class="callCard">' +
          heading(h) +
          "<p>Invitation until " +
          new Date(h.until).toLocaleTimeString() +
          "</p>" +
          join(h) +
          control("share", "Share room") +
          (r.role >= 0 || localStorage.myInvite === h.id
            ? control("end", "End invite")
            : "") +
          "</div>"
        : control("start", "Group video call")) +
      control("settings", "Alerts & privacy") +
      "<button data-cup='open'>Gully Rush</button><button data-scores>Scores</button>";
  };
  async function poll() {
    const id = localStorage.recentDraft;
    if (!id || watching || document.hidden || !/^[a-f0-9-]{36}$/.test(id))
      return;
    try {
      const r = await request("read", { id, key: null });
      if (watching || id !== localStorage.recentDraft) return;
      const h = r.huddle;
      observe(r);
      const access = sessionStorage.getItem("resume-" + id);
      const suffix =
        access === "manage"
          ? "&manage=1"
          : /^[a-f0-9-]{36}$/.test(access)
            ? "&captain=" + access
            : "";
      home.hidden = false;
      home.innerHTML =
        (h ? heading(h) + join(h) : "") +
        '<a class="access" href="/' +
        (r.linkRoom && /^#[dmo][a-zA-Z0-9_.-]+$/.test(access||"") ? access : "#watch="+id+suffix) +
        '">Open recent room · ' +
        r.chat.length +
        " messages</a>" +
        control("forget", "Dismiss");
    } catch {
      home.hidden = true;
    }
  }
  document.addEventListener("click", async (e) => {
    const op = e.target.dataset.social;
    if (e.target.closest("#incoming a[href^='/']")) {
      e.preventDefault();
      location.href = e.target.href;
      location.reload();
      return;
    }
    if (!op) return;
    if (op === "settings") {
      menuOpen(false);
      settings();
    }
    if (op === "close") modal.close();
    if (op === "forget") {
      delete localStorage.recentDraft;
      home.hidden = true;
      if (modal.open) modal.close();
    }
    if (op === "notify") {
      if (localStorage.roomNotify) delete localStorage.roomNotify;
      else {
        if (
          !window.Notification ||
          !navigator.serviceWorker ||
          !Notification.requestPermission
        )
          return showHelp("Device alerts unavailable in this browser.");
        try {
          if ((await Notification.requestPermission()) !== "granted")
            return showHelp(
              "Device alerts are blocked. You can still see room invitations here.",
            );
        } catch {
          return showHelp("Device alerts unavailable.");
        }
        localStorage.roomNotify = "1";
      }
      modal.close();
      settings();
    }
    if (op === "start") {
      modal.innerHTML =
        '<h1>Invite room</h1><p>Everyone with the room link can join this group call. Your invitation lasts 30 minutes. Tap Join call after sending. You start muted with your camera off.</p><label>Display name<input id="alias" maxlength="22" placeholder="Your name"></label>' +
        control("invite", "Send invitation") +
        control("close", "Cancel");
      $("#alias").value = localStorage.chatAlias || "";
      modal.showModal();
    }
    if (op === "invite") {
      const name = $("#alias").value.trim();
      if (!name) return showHelp("Enter your display name.");
      if (busy) return;
      localStorage.chatAlias = sessionStorage.fan = name;
      const secret = crypto.randomUUID();
      modal.close();
      if ((await sync("huddle", { name, secret })) && match.huddle) {
        localStorage.inviteSecret = secret;
        localStorage.myInvite = match.huddle.id;
        $("#groupCall").dataset.mark = "";
        window.roomAlerts(match);
      }
    }
    if (op === "end")
      sync("dismissCall", { secret: localStorage.inviteSecret });
    if (op === "share") showInvite(false);
  });
  function showHelp(t) {
    let p = modal.querySelector("#helpAlert");
    if (!p) {
      p = document.createElement("p");
      p.id = "helpAlert";
      modal.append(p);
    }
    p.textContent = t;
  }
  setInterval(poll, 12000);
  document.addEventListener("visibilitychange", poll);
  poll();
})();
