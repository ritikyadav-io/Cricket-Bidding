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
    if (window.voiceAccess)
      return notice("Leave room voice before starting video.");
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
  const root=document.createElement("div");
  root.id="scorePage";
  root.hidden=true;
  root.setAttribute("aria-label","Cricket scores");
  document.body.append(root);
  const crex="https://crex.com/cricket-live-score";
  const leagues={"8048":"IPL","8044":"Big Bash","8604":"Men’s T20 World Cup","8674":"Women’s Championship","8653":"Bangladesh Premier League","8660":"National T20 Cup"};
  const pair=g=>g.teams.map(t=>clean(t.name)).sort().join("|");
  const link=id=>"https://www.espncricinfo.com/ci/engine/match/"+Number(id)+".html";
  let timer,epoch=0,oldTitle,offset,items=[],stamp,failed,loading;
  function parseFeed(xml){
    const doc=new DOMParser().parseFromString(xml,"application/xml");
    if(!doc.querySelector("channel"))throw Error();
    return [...doc.querySelectorAll("item")].flatMap(item=>{
      const id=item.querySelector("link")?.textContent.match(/match\/(\d+)/)?.[1];
      const parts=item.querySelector("title")?.textContent.trim().split(/\s+v(?:s\.?)?\s+/i);
      if(!id||parts?.length!==2)return [];
      return [{id,source:"ESPNcricinfo",league:"Cricket",url:link(id),teams:parts.map(part=>{
        const match=part.trim().match(/^(.+?)\s+(\d+(?:\/\d+)?(?:\s+.*)?|\*)$/);
        return {name:match?match[1]:part,score:match?.[2]||"Yet to bat"};
      })}];
    });
  }
  async function get(path,xml=false){
    const r=await fetch(path,{signal:AbortSignal.timeout(10000)});
    if(!r.ok)throw Error();
    return xml?r.text():r.json();
  }
  function draw(){
    const q=clean($("#scoreQuery").value);
    const shown=items.filter(g=>{
      const name=clean([g.league,g.venue,...g.teams.map(t=>t.name)].join(" "));
      return !q||name.includes(q)||(aliases[q]&&name.includes(clean(aliases[q])));
    });
    $("#scoreStamp").textContent=loading?"Checking scores…":failed&&!items.length?"Scores unavailable":shown.length+" "+(shown.length===1?"match":"matches")+" · Checked "+new Date(stamp).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})+(failed?" · Partial feed":"");
    $("#boardRefresh").disabled=loading;
    $("#matchCards").innerHTML=shown.map(g=>{
      const lines=g.teams.map((t,i)=>{
        const initials=t.name.split(/\s+/).map(w=>w[0]).join("").slice(0,3).toUpperCase();
        const score=String(t.score||"Yet to bat");
        return `<div class="scoreTeam"><span aria-hidden="true">${esc(initials.length>1?initials:t.name.slice(0,3).toUpperCase())}</span><b>${esc(t.name)}</b><strong class="${score.includes("*")?"striker":""}">${esc(score)}</strong></div>`;
      }).join("");
      const state=g.state==="post"?"Result":g.state==="pre"?"Upcoming":g.state==="in"?"Live":"Score";
      return `<div class="fixture"><div class="fixtureHead"><span>${esc(g.league)}</span><b>${state}</b></div>${lines}
      ${g.status?'<p>'+esc(g.status)+'</p>':""}${g.venue?'<p>'+esc(g.venue)+'</p>':""}
      <div class="fixtureFoot"><span>${g.source}</span><a href="${g.url||crex}" target="_blank" rel="noopener noreferrer">${g.url?"Full scorecard":"CREX live"}<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 12L12 4M4 4H12V12" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></a></div></div>`;
    }).join("") || (loading?'<div class="skeleton">Loading matches…</div>':`<p class="scoreEmpty">${q?"No matching teams. Try another team or competition.":failed?"Couldn’t load scores. Check your connection and refresh.":"No matches in this feed right now."}</p>`);
  }
  async function refresh(reset=false){
    const seq=++epoch,league=$("#scoreLeague").value;
    if(reset)items=[];
    loading=true;failed=false;draw();
    try{
      if(league==="all"||league==="sport"){
        const sources=[get("/api/sport").then(d=>{
          if(d.status!==200)throw Error();
          return d.games.map(g=>({...g,source:"Sportmonks",state:"in"}));
        })];
        if(league==="all")sources.push(get("/api/scores",true).then(parseFeed));
        const sets=await Promise.allSettled(sources);
        if(seq!==epoch)return;
        if(sets.every(s=>s.status==="rejected"))throw Error();
        failed=sets.some(s=>s.status==="rejected");
        const sports=sets[0].value||[],espn=sets[1]?.value||[];
        const keys=new Map(sports.map(g=>[pair(g),g]));
        items=[...sports];
        for(const g of espn){
          const same=keys.get(pair(g));
          if(same)same.url=g.url;
          else items.push(g);
        }
      }else{
        const data=await get("/api/league/"+league);
        if(seq!==epoch)return;
        items=data.games.map(g=>({...g,source:"ESPN",league:data.league,url:link(g.id),
          status:g.note||g.status||new Date(g.date).toLocaleString(),
          teams:g.teams.map(t=>({...t,score:t.innings?.map(i=>i.runs+"/"+i.wickets+" ("+i.overs+" ov)").join(" & ")||t.score}))
        }));
      }
      stamp=Date.now();
    }catch{if(seq===epoch)failed=true}
    finally{if(seq===epoch){loading=false;draw()}}
  }
  function enter(){
    if(!root.hidden)return;
    offset=scrollY;oldTitle=document.title;
    document.title="Live cricket · Prime Draft";
    root.hidden=false;
    document.body.classList.add("onScores");
    root.innerHTML=`<div class="scoreTop"><div><button id="boardBack">‹ Back</button><a target="_blank" rel="noopener noreferrer" href="${crex}">CREX live<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 12L12 4M4 4H12V12" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></a></div>
      <h1>Live cricket</h1><div><span id="scoreStamp" role="status"></span><button id="boardRefresh">↻ Refresh</button></div></div>
      <div class="scoreControls"><input id="scoreQuery" type="search" placeholder="Search teams or leagues" aria-label="Search teams or leagues">
      <select id="scoreLeague" aria-label="Competition"><option value="all">All matches</option><option value="sport">Sportmonks · Live now</option>${Object.entries(leagues).map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join("")}</select></div>
      <div id="matchCards"></div><p class="scoreHint">Scores refresh every 90 seconds. Coverage varies by competition.</p>`;
    scrollTo(0,0);
    $("#boardBack").onclick=()=>{
      if(history.state?.scores)history.back();
      else{
        const u=new URL(location.href);u.searchParams.delete("scores");
        history.replaceState(null,"",u);leave();
      }
    };
    $("#scoreQuery").oninput=draw;
    $("#scoreLeague").onchange=()=>refresh(true);
    $("#boardRefresh").onclick=()=>refresh();
    refresh(true);
    timer=setInterval(()=>{if(!document.hidden&&!loading)refresh()},90000);
  }
  function leave(){
    if(root.hidden)return;
    ++epoch;clearInterval(timer);
    root.hidden=true;root.replaceChildren();
    document.body.classList.remove("onScores");
    document.title=oldTitle;scrollTo(0,offset);
  }
  document.addEventListener("click",e=>{
    if(!e.target.closest("[data-scores]")||!root.hidden)return;
    const url=new URL(location.href);url.searchParams.set("scores","1");
    history.pushState({scores:true},"",url);enter();
  });
  const route=()=>new URL(location.href).searchParams.has("scores")?enter():leave();
  window.addEventListener("popstate",route);
  window.addEventListener("online",()=>{if(!root.hidden)refresh()});
  window.addEventListener("DOMContentLoaded",route);
})();
