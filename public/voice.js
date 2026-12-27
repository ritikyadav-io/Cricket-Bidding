(() => {
  const peers = new Map();
  let stream,
    session,
    heartbeat,
    pending = false,
    latest = 0,
    roster = [],
    unblock = false;
  const mic =
    '<svg width="17" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8"/></svg>';
  const button = (op, label) =>
    '<button data-talk="' + op + '">' + label + "</button>";
  function paint() {
    const box = $("#voice");
    if (!box) return;
    const live = stream?.getAudioTracks()[0]?.enabled;
    const connected = [...peers.values()].filter(
      (p) => p.pc.connectionState === "connected",
    ).length;
    const stalled = [...peers.values()].some(
      (p) =>
        p.pc.connectionState !== "connected" && Date.now() - p.start > 12000,
    );
    const html = session
      ? '<div class="controls">' +
        button("toggle", mic + (live ? "Mute" : "Unmute")) +
        button("leave", "Leave voice") +
        (unblock ? button("listen", "Play audio") : "") +
        '</div><small role="status">' +
        (live ? "Mic on" : "Muted") +
        " · " +
        connected +
        " connected</small>" +
        (stalled
          ? "<p>Some audio connections are unavailable. Leave voice and use voice messages in chat.</p>"
          : "") +
        '<div class="speakerList">' +
        roster
          .map(
            (p) =>
              '<span class="' +
              (p.muted ? "" : "talking") +
              '">' +
              esc(p.label) +
              (p.id === session ? " (you)" : "") +
              "</span>",
          )
          .join("") +
        "</div>"
      : pending
        ? "<small>Waiting for microphone…</small>"
        : button("open", mic + "Join voice") +
          "<small>" +
          roster.length +
          " / 6 in voice</small>";
    if (box.dataset.view !== html) {
      box.dataset.view = html;
      box.innerHTML = html;
    }
  }
  function drop(id) {
    const peer = peers.get(id);
    if (!peer) return;
    peers.delete(id);
    peer.pc.close();
    peer.audio.remove();
  }
  function stop() {
    const voiceKey = window.voiceAccess;
    window.voiceAccess = null;
    pending = false;
    session = null;
    unblock = false;
    clearInterval(heartbeat);
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    for (const id of peers.keys()) drop(id);
    if (voiceKey) request("voice", { kind: "leave", voiceKey }).catch(() => {});
    paint();
  }
  window.stopVoice = stop;
  async function send(kind, fields = {}) {
    const voiceKey = window.voiceAccess;
    if (!voiceKey) return;
    const r = await request("voice", { kind, voiceKey, ...fields });
    if (window.voiceAccess === voiceKey) window.syncVoice(r);
  }
  async function signal(peer, message) {
    if (peer.busy) return;
    peer.busy = true;
    const { pc, id } = peer;
    try {
      if (message) {
        await pc.setRemoteDescription(message);
        peer.received = true;
        if (message.type === "answer") return;
      }
      await pc.setLocalDescription(
        message ? await pc.createAnswer() : await pc.createOffer(),
      );
      if (pc.iceGatheringState !== "complete")
        await new Promise((done) => {
          const timer = setTimeout(done, 3500);
          pc.onicegatheringstatechange = () => {
            if (pc.iceGatheringState === "complete") {
              clearTimeout(timer);
              done();
            }
          };
        });
      if (peers.get(id) === peer)
        await send("signal", {
          to: id,
          type: pc.localDescription.type,
          sdp: pc.localDescription.sdp,
        });
    } catch {
      if (peers.get(id) === peer)
        notice("Voice interrupted. Leave and rejoin to retry.");
    } finally {
      peer.busy = false;
    }
  }
  function connect(id) {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });
    const audio = document.createElement("audio");
    audio.autoplay = true;
    $("#audios").append(audio);
    const peer = { pc, audio, id, start: Date.now() };
    peers.set(id, peer);
    pc.ontrack = (e) => {
      audio.srcObject = e.streams[0];
      audio.play().catch(() => {
        if (peers.has(id)) {
          unblock = true;
          paint();
        }
      });
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed")
        notice("Voice unavailable on this network. Try rejoining.");
      paint();
    };
    pc.addTrack(stream.getAudioTracks()[0], stream);
    if (session < id) signal(peer);
    return peer;
  }
  window.syncVoice = (r) => {
    if (!$("#voice") || r.version < latest) return;
    latest = r.version;
    roster = r.speakers || [];
    if (r.result || r.closed) {
      if (session || pending) stop();
      $("#voice").hidden = true;
      return;
    }
    if (session && r.voiceSession?.id === session) {
      for (const id of peers.keys())
        if (!roster.some((p) => p.id === id)) drop(id);
      for (const { id } of roster) {
        if (id === session) continue;
        const peer = peers.get(id) || connect(id);
        const message = r.voiceSession.inbox[id];
        if (message && !peer.received) signal(peer, message);
      }
    } else if (session && !roster.some((p) => p.id === session)) {
      stop();
      notice("Voice expired. Join again.");
    }
    paint();
  };
  function status() {
    send("status", { muted: !stream?.getAudioTracks()[0].enabled }).catch(
      () => {
        stop();
        notice("Voice disconnected. Rejoin when ready.");
      },
    );
  }
  async function enter() {
    if (pending || session) return;
    pending = true;
    paint();
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection)
        throw Error();
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: false,
      });
      if (!pending) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = media;
      const track = stream.getAudioTracks()[0];
      track.enabled = false;
      track.onended = stop;
      const voiceKey = (window.voiceAccess = crypto.randomUUID());
      const r = await request("voice", {
        kind: "enter",
        voiceKey,
        name: localStorage.chatAlias || "Guest",
      });
      if (!pending || voiceKey !== window.voiceAccess) {
        request("voice", { kind: "leave", voiceKey }).catch(() => {});
        return;
      }
      session = r.voiceSession.id;
      pending = false;
      window.syncVoice(r);
      heartbeat = setInterval(status, 14000);
      paint();
    } catch (err) {
      stop();
      notice(
        err.name === "NotAllowedError"
          ? "Allow microphone access in browser settings to talk."
          : err.message || "Microphone unavailable.",
      );
    }
  }
  document.addEventListener("click", (e) => {
    const op = e.target.closest("[data-talk]")?.dataset.talk;
    if (op === "open") {
      if ($("#notePlayer [data-note=send]"))
        return notice("Finish recording first.");
      if ($("#calls video"))
        return notice("Leave the captain call before joining voice.");
      modal.innerHTML =
        "<h1>Room voice</h1><p>Join muted. Anyone in this room can join and hear you when you unmute. Audio connects directly between devices.</p>" +
        (match.role < 0
          ? '<label>Display name<input id="voiceName" maxlength="22" placeholder="Guest"></label>'
          : "") +
        grid(button("cancel", "Cancel") + button("enter", "Join muted"));
      if ($("#voiceName")) $("#voiceName").value = localStorage.chatAlias || "";
      modal.showModal();
    }
    if (op === "cancel") modal.close();
    if (op === "enter") {
      if ($("#voiceName"))
        sessionStorage.fan = localStorage.chatAlias =
          $("#voiceName").value.trim();
      modal.close();
      enter();
    }
    if (op === "toggle" && stream) {
      const track = stream.getAudioTracks()[0];
      track.enabled = !track.enabled;
      paint();
      status();
    }
    if (op === "leave") stop();
    if (op === "listen") {
      unblock = false;
      for (const { audio } of peers.values())
        audio.play().catch(() => {
          unblock = true;
          paint();
        });
      paint();
    }
  });
  window.addEventListener("pagehide", stop);
})();
(() => {
  let recorder, recording, timer, cancelled, draft, sendNow;
  const release = () => {
    clearTimeout(timer);
    if (recorder?.state === "recording") recorder.stop();
    recording?.getTracks().forEach((t) => t.stop());
    recording = null;
  };
  window.addEventListener("pagehide", () => {
    cancelled = true;
    release();
  });
  document.addEventListener("click", async (e) => {
    const action = e.target.dataset.note;
    if (!action) return;
    if (action === "submit") {
      if (!draft || busy) return;
      if (
        await sync("chat", {
          name: localStorage.chatAlias || "Guest",
          message: "Voice message",
          clip: draft,
        })
      ) {
        draft = null;
        $("#notePlayer")?.replaceChildren();
      }
      return;
    }
    if (action === "cancel" || action === "send") {
      sendNow = action === "send";
      if (!sendNow) {
        draft = null;
        $("#notePlayer")?.replaceChildren();
      }
      cancelled = action === "cancel";
      release();
      return;
    }
    if (draft || recording) return notice("Send or cancel your message first.");
    if (action !== "record") {
      try {
        const { clipBody } = await request("read", { clipId: action });
        if (!clipBody) return notice("Voice message expired.");
        const player = document.createElement("audio");
        player.controls = true;
        player.src = clipBody;
        $("#notePlayer").replaceChildren(player);
        player.play().catch(() => notice("Tap play to listen."));
      } catch {
        notice("Couldn’t load voice message. Retry.");
      }
      return;
    }
    if (window.voiceAccess || $("#calls video"))
      return notice("Leave the live call before recording.");
    if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia)
      return notice("This browser does not support voice recording.");
    if (e.target.disabled) return;
    const btn = e.target;
    btn.disabled = true;
    cancelled = false;
    sendNow = false;
    try {
      recording = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (cancelled || !btn.isConnected) {
        release();
        btn.disabled = false;
        return;
      }
      const mimeType = ["audio/webm", "audio/mp4", "audio/ogg"].find((t) =>
        MediaRecorder.isTypeSupported(t),
      );
      if (!mimeType) throw Error();
      recorder = new MediaRecorder(recording, {
        mimeType,
        audioBitsPerSecond: 24000,
      });
      const parts = [];
      recorder.ondataavailable = (e) => parts.push(e.data);
      recorder.onstop = async () => {
        release();
        btn.disabled = false;
        if (cancelled) return;
        const blob = new Blob(parts, { type: mimeType });
        if (!blob.size || blob.size > 62000)
          return notice("Record a shorter message.");
        const reader = new FileReader();
        reader.onload = () => {
          if (!btn.isConnected || cancelled) return;
          draft = reader.result;
          $("#notePlayer").innerHTML =
            '<audio controls></audio><button data-note="cancel">Delete</button><button class="dark" data-note="submit">Send message</button>';
          $("#notePlayer audio").src = draft;
          if (sendNow) $("#notePlayer [data-note=submit]").click();
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
      $("#notePlayer").innerHTML =
        '<b>Recording · up to 5 seconds</b><p>Stops automatically for review. The latest four clips play for 10 minutes.</p><button data-note="cancel">Cancel</button><button data-note="send" class="dark">Send now</button>';
      const whenDone = () => {
        $("#notePlayer")?.replaceChildren();
      };
      recorder.addEventListener("stop", whenDone, { once: true });
      timer = setTimeout(() => {
        if (recording) {
          recording.getTracks().forEach((t) => (t.enabled = false));
          release();
        }
      }, 5000);
    } catch {
      btn.disabled = false;
      release();
      notice("Microphone unavailable. Check your browser permissions.");
    }
  });
})();
