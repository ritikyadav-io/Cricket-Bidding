const cupView=(()=>{
 let g, frame, side=0;
 const key=(id,title)=>`<button type="button" data-cup="${id}">${title}</button>`;
 function view(room=false){
   cancelAnimationFrame(frame);
   g=null;
   setTimeout(()=>{if($("#oval")&&!g)draw(0)},0);
   return `<section class="pocket"><div class="row"><h1>Pocket Cup</h1>${room?key("close","Close"):"<b>BEST "+Number(localStorage.cupBest||0)+"</b>"}</div>
   <div class="console"><div class="speaker"></div><div class="lcd">
   <div id="cupHud"><b>PD vs PM</b><b>1 OVER</b></div>
   <canvas id="oval" width="200" height="120" aria-label="Bat when the ball crosses the striped crease"></canvas>
   <div id="cupLine" role="status">ONE OVER • TWO WICKETS</div></div>
   <div id="pad"><div>${key("side","◀  "+teams[side]+"  ▶")}</div>
   <div>${key("full","Bat & bowl")}</div><div>${key("solo","Solo chase")}${key("pair","Pass & play")}</div></div></div>
   <p id="cupHelp">Tap the team name to switch sides. Time your shot as the ball reaches the striped crease.</p>
   <button class="link" data-coach="yes">Coach tip of the hour</button><p id="cupTip" role="status"></p>
   ${room?'<div id="cupTable"></div>':''}</section>`;
 }
  function board(r) {
    const el = $("#cupTable");
    if (!el) return;
    const ranks = new Map();
    for (const m of r.chat)
      if (Number.isInteger(m.cupScore))
        ranks.set(m.author, Math.max(ranks.get(m.author) || 0, m.cupScore));
    el.innerHTML =
      "<h3>Best in recent chat</h3>" +
      ([...ranks]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(
          ([name, n], i) =>
            '<div class="row"><span>' +
            (i + 1) +
            ". " +
            esc(name) +
            "</span><b>" +
            n +
            " runs</b></div>",
        )
        .join("") || "<p>Post a score to start the leaderboard.</p>");
  }
  window.cupUpdate = (r) => {
    if (!modal.open || !$("#cupTable")) return;
    if ((r.role === r.turn && r.role >= 0 && !r.waiting) || r.result) {
      closeGame();
      if (!r.result) notice("Your pick!");
    } else board(r);
  };
 function closeGame(){cancelAnimationFrame(frame);g=null;modal.close();modal.replaceChildren()}
 function draw(t){
   const canvas=$("#oval");if(!canvas)return;
   const c=canvas.getContext("2d"), ink="#182d1d";
   function box(x,y,w,h,color=ink){c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),w,h)}
   function line(x,y,a,b,w=1){const n=Math.max(1,Math.ceil(Math.hypot(a-x,b-y)));for(let i=0;i<=n;i++)box(x+(a-x)*i/n,y+(b-y)*i/n,w,w)}
   function man(x,y,s,swing=false){
     box(x-s,y-7*s,2*s,2*s);box(x-s,y-5*s,2*s,3*s);
     line(x,y-2*s,x-s,y,s);line(x,y-2*s,x+s,y,s);
     line(x,y-5*s,x+2*s,y-3*s,s);
     if(s===3)line(x+2*s,y-3*s,x+(swing?8:3)*s,y-(swing?6:0)*s,3);
     else line(x,y-4*s,x-2*s,y-(s===2?8:3)*s,s);
   }
   c.clearRect(0,0,200,120);
   for(let x=0;x<200;x+=4)box(x,1+(x*31%7),2,7);
   box(0,10,200,2);
   for(let y=21;y<120;y++)box(80-(y-21)*.38,y,40+Math.round((y-21)*.76),1,"#c4db75");
   line(80,21,43,119);line(120,21,157,119);box(79,26,42,1);box(47,106,106,1);
   for(let i=-1;i<=1;i++){box(100+i*2,17,1,8);box(100+i*4,97,2,16)}
   box(96,17,9,1);box(96,97,10,1);
   for(let x=52;x<148;x+=4)box(x,93,2,2);
   for(const [x,y] of [[27,38],[169,40],[47,59],[159,75],[23,98],[134,28]])man(x,y,1);
   man(89,30+Math.min(t,1)*4,2);man(82,103,3,!!g?.hit);
   if(!g?.ball)return;
   const x=92+(g.lane*12+8)*t,y=31+t*62-Math.abs(Math.sin(t*Math.PI*1.45))*8*(1-t);
   const bx=g.hit?100+g.shot*95*t:x,by=g.hit?93-93*t:y;
   if(t<1.16){box(bx-4,by-4,8,8,ink);box(bx-2,by-2,4,4,"#efffac")}
 }
 function hud(msg){
   $("#cupHud").innerHTML=`<b>${g.side?"PM":"PD"} ${g.runs}/${g.out}</b><span>${g.balls}/6</span><b>${g.target?"GET "+g.target:"BAT FIRST"}</b>`;
   $("#cupLine").textContent=msg;
 }
 function innings(pair,second=false,full=false){
   const first=second?g.runs:null;
   g={side:side^Number(second),target:second?first+1:(pair||full)?0:9+Math.floor(Math.random()*14),pair,full,fielding:full&&second,runs:0,balls:0,out:0,log:[]};
   hud(teams[g.side].toUpperCase());
   $("#cupHelp").textContent="Choose Cut, Drive or Pull to match the arrow. Tap as the ball hits the stripe. A miss costs a wicket.";
   if(g.fielding)$("#cupHelp").textContent=teams[side]+" bowling. Pick a delivery, then release in the centre. Vary your deliveries to beat the batter.";
   draw(0);ready();
 }
 function ready(){
   if(g.fielding){
     $("#pad").innerHTML="<div>"+key("york","Yorker")+key("spin","Spin")+key("short","Bouncer")+"</div><div>"+key("menu","Exit")+"</div>";
     return;
   }
   $("#pad").innerHTML='<div>'+key("bowl","Bowl ball "+(g.balls+1))+key("menu","Exit")+'</div>';
 }
 function arm(kind){
   g.kind=kind;
   g.speed={york:850,spin:1390,short:1020}[kind];
   g.lane={york:0,spin:-1,short:1}[kind];
   g.wind=performance.now();
   $("#pad").innerHTML='<div class="accuracy"><em></em></div><div>'+key("release","Release · "+({york:"Yorker",spin:"Spin",short:"Bouncer"}[kind]))+'</div>';
   const marker=$(".accuracy em");
   const sweep=()=>{
     if(!marker.isConnected)return;
     g.offset=Math.sin((performance.now()-g.wind)*({spin:.004,york:.006,short:.005}[kind])-Math.PI/2);
     marker.style.left=(50+47*g.offset)+"%";
     frame=requestAnimationFrame(sweep);
   };
   sweep();
 }
 function release(){
   cancelAnimationFrame(frame);
   const error=Math.abs(g.offset)+(g.last===g.kind ? .18 : 0);
   g.last=g.kind;
   g.shot=g.lane;
   g.outcome=error<.16?"W":error<.32?0:error<.5?1:error<.68?2:error<.9?4:6;
   g.hit=false;g.start=performance.now();g.ball=true;
   $("#pad").textContent="";
   tick();
 }
 function bowl(){
   g.lane=Math.floor(Math.random()*3)-1;g.speed=1200+Math.random()*800;g.start=performance.now();g.ball=true;g.hit=false;
   hud(["◀ CUT","▲ DRIVE","PULL ▶"][g.lane+1]);
   $("#pad").innerHTML='<div>'+key("-1","◀ Cut")+key("0","▲ Drive")+key("1","Pull ▶")+'</div>';
   tick();
 }
 function tick(){
   if(!$("#oval")||!g?.ball)return;
   const t=(performance.now()-g.start)/g.speed;
   draw(t);
   if(g.fielding&&t>=1)return settle(g.outcome);
   if(t>=1.18)return settle("W");
   frame=requestAnimationFrame(tick);
 }
 function settle(n){
   cancelAnimationFrame(frame);
   const wicket=n==="W";g.balls++;if(wicket)g.out++;else g.runs+=n;
   g.log.push(n===0?"•":n);
   const done=g.balls===6||g.out===2||(g.target&&g.runs>=g.target);
   hud((wicket?"WICKET":n===0?"DOT":n===6?"SIX!":n===4?"FOUR!":n+" RUN"+(n>1?"S":""))+" · "+g.log.join(" "));
   const end=()=>{
     g.ball=false;draw(0);
     if(!done)return ready();
     if(!g.fielding)localStorage.cupBest=Math.max(g.runs,Number(localStorage.cupBest||0));
     if(!g.target){
       $("#cupHelp").textContent=g.full?"Defend "+g.runs+" runs. Take two wickets or keep the chase below "+(g.runs+1)+".":"Pass the phone to "+teams[1-side]+". Target "+(g.runs+1)+".";
       $("#pad").innerHTML="<div>"+key("next",g.full?"Start bowling":"Start chase")+key("menu","Exit")+"</div>";return;
     }
     g.finished=true;
     const result=g.runs===g.target-1?"Match tied":teams[g.runs>=g.target?g.side:1-g.side]+" won!";
     $("#cupHelp").textContent=result+" · "+teams[g.side]+" "+g.runs+"/"+g.out+" vs "+teams[1-g.side]+" "+(g.target-1);
     $("#pad").innerHTML="<div>"+key("menu","Play again")+($("#cupTable")&&!g.pair&&!g.full?key("post","Post score"):"")+"</div>";
   };
   if(wicket||!n)return end();
   g.hit=true;$("#pad").innerHTML="";const start=performance.now();
   function flight(){if(!g||!$("#oval"))return;const t=(performance.now()-start)/390;draw(t);if(t>=1)end();else frame=requestAnimationFrame(flight)}
   flight();
 }
 window.addEventListener("pagehide",()=>cancelAnimationFrame(frame));
 document.addEventListener("click",async e=>{
   const op=e.target.dataset.cup;if(!op)return;
   if(op==="open"){
     if(match.role===match.turn&&match.role>=0&&!match.waiting)return notice("Make your pick first.");
     modal.innerHTML=view(true);modal.setAttribute("aria-label","Pocket Cup");modal.showModal();board(match);return;
   }
   if(op==="close")return closeGame();
   if(op==="menu"){if($("#cupTable")){modal.innerHTML=view(true);board(match)}else main.innerHTML=view();return}
   if(op==="side"){side^=1;e.target.textContent="◀  "+teams[side]+"  ▶";return}
   if(op==="full")return innings(false,false,true);
   if(op==="next")return innings(g.pair,true,g.full);
   if(op==="solo"||op==="pair")return innings(op==="pair");
   if(["spin","york","short"].includes(op))return arm(op);
   if(op==="release")return release();
   if(op==="bowl")return bowl();
   if(op==="post"&&g?.finished){
     const n=g.runs;e.target.disabled=true;
     if(await sync("chat",{message:"Pocket Cup · "+n+" runs",cupScore:n,name:localStorage.chatAlias||"Guest"}))e.target.textContent="Posted ✓";else e.target.disabled=false;
     return;
   }
   if(g?.ball&&!g.hit&&["-1","0","1"].includes(op)){
     g.shot=Number(op);
     const d=Math.abs((performance.now()-g.start)/g.speed-1);
     settle(d>.18?"W":g.shot!==g.lane?0:d<.055?6:d<.11?4:2);
   }
 });
 return view;
})();
