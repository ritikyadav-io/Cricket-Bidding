(() => {
  let socket,
    retry = 0,
    pc,
    stream,
    starting = false,
    session,
    answering = false;
  function listen(id) {
    if (socket || Date.now() < retry || !window.WebSocket) return;
    retry = Date.now() + 15000;
    try {
      const url = new URL("/api/ws", location.href);
      url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
      url.searchParams.set("id", id);
      socket = new WebSocket(url);
      socket.onmessage = (e) => {
        if (Number(e.data) > match.version) sync();
      };
      socket.onclose = () => (socket = null);
    } catch {
      socket = null;
    }
  }
  function stop() {
    const peer = pc;
    pc = null;
    session = null;
    peer?.close();
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    $("#calls")?.replaceChildren();
  }
  async function dial(v) {
    if (starting) return;
    starting = true;
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection)
        throw Error("Video needs HTTPS and a browser with camera support.");
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 480 } },
        audio: true,
      });
      const peer = (pc = new RTCPeerConnection({
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
      }));
      const box = $("#calls");
      box.innerHTML =
        '<small role="status">Connecting…</small><video autoplay playsinline></video><video muted autoplay playsinline></video><div class="quick"><button data-rtc="audio">Mute</button><button data-rtc="video">Camera off</button><button data-rtc="end">Leave</button></div>';
      const [remote, self] = box.querySelectorAll("video");
      self.muted = true;
      self.srcObject = stream;
      peer.ontrack = (e) => {
        remote.srcObject = e.streams[0];
        remote.play().catch(() => (remote.controls = true));
      };
      peer.onconnectionstatechange = () => {
        if (peer === pc)
          box.querySelector("small").textContent =
            peer.connectionState === "failed"
              ? "Connection failed. Leave and try another network."
              : peer.connectionState;
      };
      stream.getTracks().forEach((t) => peer.addTrack(t, stream));
      if (v) await peer.setRemoteDescription({ type: "offer", sdp: v.offer });
      await peer.setLocalDescription(
        v ? await peer.createAnswer() : await peer.createOffer(),
      );
      if (peer.iceGatheringState !== "complete")
        await new Promise((resolve) => {
          peer.onicegatheringstatechange = () => {
            if (peer.iceGatheringState === "complete") resolve();
          };
          setTimeout(resolve, 5000);
        });
      if (peer !== pc) return;
      if (
        !(await sync("video", {
          kind: v ? "answer" : "offer",
          session: v?.id,
          sdp: peer.localDescription.sdp,
        }))
      )
        stop();
      else session = match.video?.id;
    } catch (e) {
      stop();
      notice(
        e.name === "NotAllowedError"
          ? "Enable camera and microphone permission."
          : e.message,
      );
    } finally {
      starting = false;
      window.refreshConnection(match);
    }
  }
  window.refreshConnection = (r) => {
    listen(r.id);
    window.roomAlerts?.(r);
    const box = $("#calls"),
      v = r.video;
    if (!box) return;
    if (![0, 1].includes(r.role) || r.waiting) {
      if (pc) stop();
      box.replaceChildren();
      return;
    }
    if (session && session !== v?.id) stop();
    if (pc) {
      if (v?.answer && pc.signalingState === "have-local-offer" && !answering) {
        answering = true;
        pc.setRemoteDescription({ type: "answer", sdp: v.answer })
          .catch(() => {
            stop();
            notice("Call failed. End and retry.");
          })
          .finally(() => (answering = false));
      }
      return;
    }
    const incoming = v && v.from !== r.role && !v.answer;
    const html = v
      ? (incoming
          ? '<button class="dark" data-rtc="answer">Answer video</button>'
          : "") +
        '<button data-rtc="end">' +
        (incoming ? "Decline" : "End call") +
        "</button>"
      : '<button class="wide" data-rtc="start">Video call · Captains only</button>';
    if (box.innerHTML !== html) box.innerHTML = html;
  };
  document.addEventListener("click", (e) => {
    const op = e.target.dataset.rtc;
    if (!op) return;
    if (op === "start" || op === "answer")
      return dial(op === "answer" ? match.video : null);
    if (op === "end") {
      const id = match.video?.id;
      stop();
      if (id) sync("video", { kind: "end", session: id });
      return;
    }
    const t = stream?.getTracks().find((t) => t.kind === op);
    if (t) {
      t.enabled = !t.enabled;
      e.target.textContent =
        op === "audio"
          ? t.enabled
            ? "Mute"
            : "Unmute"
          : t.enabled
            ? "Camera off"
            : "Camera on";
    }
  });
  window.addEventListener("pagehide", () => {
    socket?.close();
    stop();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && match) sync();
  });
})();
(() => {
  let timer;
  const link =
    '<a class="access" href="https://www.espncricinfo.com/live-cricket-score" target="_blank" rel="noopener">All matches on ESPNcricinfo ↗</a>';
  const aliases = {
    csk: "chennai super kings",
    rcb: "royal challengers bengaluru",
    mi: "mumbai indians",
    kkr: "kolkata knight riders",
    dc: "delhi capitals",
    gt: "gujarat titans",
    srh: "sunrisers hyderabad",
    rr: "rajasthan royals",
    lsg: "lucknow super giants",
    pbks: "punjab kings",
    ind: "india",
    aus: "australia",
    nz: "new zealand",
    sa: "south africa",
    eng: "england",
    pak: "pakistan",
    wi: "west indies",
    sl: "sri lanka",
    st: "sydney thunder",
    mr: "melbourne renegades",
  };
  const clean = (s) =>
    s
      .toLowerCase()
      .replace(/bangalore/g, "bengaluru")
      .replace(/[^a-z0-9]/g, "");
  let searchTimer;
  const feeds = new Map();
  async function filterScores() {
    clearTimeout(searchTimer);
    const input = $("#findScore"),
      extra = $("#extraScores");
    if (!input || !extra) return;
    const raw = input.value.trim(),
      term = clean(raw),
      q = clean(aliases[term] || term);
    let found = 0;
    for (const card of $("#scoreFeed").querySelectorAll("article")) {
      card.hidden = !clean(
        card.querySelector("h3")?.textContent ||
          [...card.querySelectorAll("b")].map((b) => b.textContent).join(" "),
      ).includes(q);
      if (!card.hidden) found++;
    }
    extra.replaceChildren();
    if (!term || found) return;
    extra.textContent = "Checking other competitions…";
    searchTimer = setTimeout(async () => {
      const results = await Promise.all(
        [...$("#competition").options].slice(1).map(async (o) => {
          const cached = feeds.get(o.value);
          if (cached && Date.now() - cached.at < 120000) return cached;
          try {
            const res = await fetch("/api/league/" + o.value, {
              signal: AbortSignal.timeout(8000),
            });
            if (!res.ok) return;
            const data = await res.json();
            feeds.set(o.value, data);
            return data;
          } catch {}
        }),
      );
      if (
        !input.isConnected ||
        input.value.trim() !== raw ||
        !extra.textContent
      )
        return;
      extra.innerHTML =
        results
          .flatMap(
            (d) =>
              d?.games
                ?.filter((g) =>
                  clean(
                    g.name + " " + g.teams.map((t) => t.name).join(" "),
                  ).includes(q),
                )
                .map(
                  (g) =>
                    "<article><small>" +
                    esc(d.league) +
                    " · " +
                    esc(g.status) +
                    " · " +
                    esc(new Date(g.date).toLocaleDateString()) +
                    "</small><h3>" +
                    g.teams
                      .map((t) => esc(t.name) + " " + esc(t.score || ""))
                      .join(" v ") +
                    '</h3><a target="_blank" rel="noopener" href="https://www.espncricinfo.com/ci/engine/match/' +
                    encodeURIComponent(g.id) +
                    '.html">Full scorecard ↗</a></article>',
                ) || [],
          )
          .join("") ||
        "<p>No current listing for <b>" +
          esc(raw) +
          '</b> in available feeds.</p><a target="_blank" rel="noopener" href="https://www.espncricinfo.com/search?q=' +
          encodeURIComponent(aliases[term] || raw) +
          '">Search ESPNcricinfo ↗</a>';
    }, 350);
  }
  async function refresh() {
    const target = $("#scoreFeed");
    if (!target || !modal.open) return;
    try {
      const league = $("#competition").value;
      const epoch = (target.dataset.epoch = String(
        Number(target.dataset.epoch || 0) + 1,
      ));
      const response = await fetch(
        league ? "/api/league/" + league : "/api/scores",
      );
      if (target.dataset.epoch !== epoch) return;
      if (league && response.ok) {
        const d = await response.json();
        if (target.dataset.epoch !== epoch) return;
        target.innerHTML =
          "<p>" +
          esc(d.league) +
          " · ESPN · Checked " +
          esc(new Date(d.at).toLocaleString()) +
          "</p>" +
          (d.games
            .map((g) => {
              const date = new Date(g.date);
              const lines = g.teams
                .map((t) => {
                  const innings = (t.innings || [])
                    .map(
                      (l) =>
                        esc(l.runs) +
                        "/" +
                        esc(l.wickets) +
                        " (" +
                        esc(l.overs) +
                        " ov)",
                    )
                    .join(" &amp; ");
                  return (
                    '<div class="row"><b>' +
                    esc(t.name) +
                    (t.winner ? " ✓" : "") +
                    "</b><strong>" +
                    (innings || esc(t.score || "—")) +
                    "</strong></div>"
                  );
                })
                .join("");
              return (
                "<article><small>" +
                esc(g.status || "Match") +
                " · " +
                esc(date.toLocaleString()) +
                "</small>" +
                lines +
                "<p>" +
                esc(g.note || g.venue || "") +
                '</p><a target="_blank" rel="noopener" href="https://www.espncricinfo.com/ci/engine/match/' +
                encodeURIComponent(g.id) +
                '.html">Full scorecard ↗</a></article>'
              );
            })
            .join("") || "<p>No matches listed for this competition.</p>");
        if (league === "8048")
          target.insertAdjacentHTML(
            "beforeend",
            '<a class="access" href="https://www.iplt20.com/matches/results" target="_blank" rel="noopener">Official IPL results ↗</a>',
          );
        return;
      }
      if (!response.ok) throw Error();
      const xml = new DOMParser().parseFromString(
        await response.text(),
        "application/xml",
      );
      if (!xml.querySelector("channel")) throw Error();
      const stamp = xml.querySelector("pubDate")?.textContent;
      const cards = [...xml.querySelectorAll("item")].map((item) => {
        const id = item
          .querySelector("link")
          ?.textContent.match(/match\/(\d+)/)?.[1];
        if (!id) return "";
        return (
          "<article><small>Match " +
          id +
          "</small><h3>" +
          esc(item.querySelector("title").textContent) +
          '</h3><a target="_blank" rel="noopener" href="https://www.espncricinfo.com/ci/engine/match/' +
          id +
          '.html">Full scorecard ↗</a></article>'
        );
      });
      target.innerHTML =
        "<p>ESPNcricinfo · " +
        esc(stamp ? new Date(stamp).toLocaleString() : "Feed time unknown") +
        "</p>" +
        (cards.join("") || "<p>No matches listed.</p>");
    } catch {
      target.innerHTML =
        "<p>Live feed unavailable. Open the scorecards below.</p>";
    } finally {
      if (target.isConnected) filterScores();
    }
  }
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-scores]")) return;
    modal.innerHTML =
      '<div class="row"><h1>Live scores</h1><button id="exitScores">Close</button></div><select id="competition" aria-label="Competition"><option value="">All matches · ESPNcricinfo</option><option value="8048">IPL · India</option><option value="8044">Big Bash League · Australia</option><option value="8604">ICC Men’s T20 World Cup</option><option value="8674">ICC Women’s Championship</option><option value="8653">Bangladesh Premier League</option><option value="8660">National T20 Cup</option></select><input type="search" id="findScore" placeholder="Find a team" aria-label="Find a team"><div id="extraScores" class="scores" aria-live="polite"></div><div id="scoreFeed" class="scores"><p>Checking fixtures…</p></div>' +
      link;
    $("#competition").onchange = () => {
      $("#findScore").value = "";
      $("#scoreFeed").textContent = "Checking competition…";
      refresh();
    };
    $("#exitScores").onclick = () => modal.close();
    $("#findScore").oninput = filterScores;
    modal.showModal();
    refresh();
    timer = setInterval(() => {
      if (!document.hidden && !$("#findScore")?.value) refresh();
    }, 120000);
    modal.addEventListener("close", () => clearInterval(timer), { once: true });
  });
})();
