const watching = location.hash.startsWith("#watch=");
const live = $("#live"),
  peers = new Map();
let socket,
  code,
  viewers = 0;
function send(packet) {
  if (socket?.readyState === 1) socket.send(JSON.stringify(packet));
}
function publishDraft() {
  if (watching || !code) return;
  const turn =
    state.first == null
      ? "Awaiting toss"
      : state.stage === 1
        ? teams[state.first] + " won the toss"
        : pool().length
          ? teams[owner(state.picks.length)] + " picks next"
          : "Selection complete";
  const text = [
    ["Attendance", "Toss", "Live draft", "Final squads"][state.stage],
    turn,
    summary(),
    state.picks.length ? "Latest pick · " + state.picks.at(-1) : "",
    pool().length ? "Available · " + pool().join(", ") : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  send({ type: "board", text });
  for (const pc of peers.values())
    if (pc.pipe?.readyState === "open") pc.pipe.send(text);
}
function board(text) {
  if (watching && typeof text === "string") $("#score").textContent = text;
}
function statusLine() {
  const direct = [...peers.values()].filter(
    (p) => p.pipe?.readyState === "open",
  ).length;
  if ($("#status"))
    $("#status").textContent =
      viewers + " watching · " + (direct ? "WebRTC" : "Server live");
}
function makePeer(id, host) {
  if (!window.RTCPeerConnection) return;
  const pc = new RTCPeerConnection();
  peers.set(id, pc);
  const signal = (value) => send({ type: "signal", to: id, value });
  pc.onicecandidate = (e) => {
    if (e.candidate) signal({ candidate: e.candidate });
  };
  function connect(channel) {
    pc.pipe = channel;
    channel.onopen = () => {
      statusLine();
      publishDraft();
    };
    channel.onclose = statusLine;
    if (!host) channel.onmessage = (e) => board(e.data);
  }
  if (host) {
    connect(pc.createDataChannel("score"));
    pc.createOffer()
      .then(async (offer) => {
        await pc.setLocalDescription(offer);
        signal({ description: offer });
      })
      .catch(() => pc.close());
  } else pc.ondatachannel = (e) => connect(e.channel);
  return pc;
}
async function signal(m) {
  const pc = peers.get(m.from) || (watching && makePeer(m.from, false));
  if (!pc) return;
  try {
    if (m.value.description) {
      await pc.setRemoteDescription(m.value.description);
      if (watching) {
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        send({ type: "signal", value: { description: answer } });
      }
    } else await pc.addIceCandidate(m.value.candidate);
  } catch {
    pc.close();
  }
}
function idle(message = "") {
  live.innerHTML =
    '<div class="row"><b></b><button class="link">Start live room</button></div>';
  live.querySelector("b").textContent = message || "Watch & chat";
  live.querySelector("button").onclick = start;
}
function start() {
  live.innerHTML =
    '<div role="status" class="skeleton">Connecting to room…</div>';
  socket = new WebSocket(
    (location.protocol === "https:" ? "wss://" : "ws://") +
      location.host +
      "/room",
  );
  socket.onopen = () =>
    send(
      watching
        ? { type: "join", code: location.hash.slice(7) }
        : { type: "start" },
    );
  socket.onclose = (e) => {
    code = null;
    peers.forEach((p) => p.close());
    peers.clear();
    if (watching)
      live.innerHTML =
        'Room unavailable or closed. <a href="./">Back to Play</a>';
    else idle(e.code === 1000 ? "Room closed" : "Connection lost");
  };
  socket.onmessage = (e) => {
    const m = JSON.parse(e.data);
    switch (m.type) {
      case "ready":
        code = m.code;
        live.innerHTML =
          '<div class="row"><b id="status"></b>' +
          (watching ? "" : '<button id="invite" class="link">Invite</button>') +
          '<button id="end" class="link">' +
          (watching ? "Leave" : "End") +
          '</button></div><details open><summary>Room chat</summary><div id="messages" role="log"></div><form id="talk"><input required maxlength="250" placeholder="Message the room" aria-label="Chat message"><button class="dark">Send</button></form></details>';
        $("#end").onclick = () =>
          watching ? location.replace("./") : socket.close(1000);
        if (!watching)
          $("#invite").onclick = async () => {
            const url = location.href.split("#")[0] + "#watch=" + code;
            try {
              await navigator.clipboard.writeText(url);
              $("#invite").textContent = "Copied";
            } catch {
              prompt("Copy spectator link", url);
            }
          };
        $("#talk").onsubmit = (event) => {
          event.stopPropagation();
          event.preventDefault();
          const input = $("#talk input");
          if (input.value.trim())
            send({ type: "chat", text: input.value.trim() });
          input.value = "";
        };
        statusLine();
        publishDraft();
        break;
      case "board":
        board(m.text);
        break;
      case "chat": {
        const line = document.createElement("p");
        line.textContent = m.text;
        const log = $("#messages");
        log.append(line);
        if (log.children.length > 80) log.firstChild.remove();
        log.scrollTop = log.scrollHeight;
        break;
      }
      case "count":
        viewers = m.n;
        statusLine();
        break;
      case "peer":
        makePeer(m.id, true);
        break;
      case "signal":
        signal(m);
        break;
      case "left":
        peers.get(m.id)?.close();
        peers.delete(m.id);
        statusLine();
    }
  };
}
if (watching) {
  $("aside").remove();
  main.innerHTML =
    '<div class="banner">' +
    jersey(0) +
    jersey(1) +
    '<div class="vs">VS</div></div><pre id="score"></pre>';
  start();
} else idle();
