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
  async function refresh() {
    const target = $("#scoreFeed");
    if (!target || !modal.open) return;
    try {
      const response = await fetch("/api/scores");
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
    }
  }
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-scores]")) return;
    modal.innerHTML =
      '<div class="row"><h1>Live scores</h1><button id="exitScores">Close</button></div><input type="search" id="findScore" placeholder="Find a team" aria-label="Find a team"><div id="scoreFeed" class="scores"><p>Checking fixtures…</p></div>' +
      link;
    $("#exitScores").onclick = () => modal.close();
    $("#findScore").oninput = (e) => {
      for (const row of modal.querySelectorAll("article"))
        row.hidden = !row.textContent
          .toLowerCase()
          .includes(e.target.value.toLowerCase());
    };
    modal.showModal();
    refresh();
    timer = setInterval(() => {
      if (!document.hidden && !$("#findScore")?.value) refresh();
    }, 120000);
    modal.addEventListener("close", () => clearInterval(timer), { once: true });
  });
})();
