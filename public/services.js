(()=>{
 const script=(src,hash)=>new Promise((resolve,reject)=>{
  const el=document.createElement("script");el.src=src;
  if(hash){el.integrity=hash;el.crossOrigin="anonymous"}
  el.onload=resolve;el.onerror=reject;document.head.append(el)
 });
 let active,appId,push;
 const leave=()=>{
   const r=active;active=null;r?.disconnect();
   $("#conference")?.remove();
 };
 window.addEventListener("pagehide",leave);
 window.callCheck=r=>{if(active&&r.huddle?.id!==active.invite)leave()};
 async function join(btn){
   if(active)return $("#conference")?.scrollIntoView();
   if(window.voiceAccess)return notice("Leave room voice before joining the group.");
   btn.disabled=true;
   try{
     const call=btn.dataset.meeting;
     if(!window.LivekitClient)await script("https://cdn.jsdelivr.net/npm/livekit-client@2.15.6/dist/livekit-client.umd.js","sha384-RtOlK4yIs0igOyDOXqsZv9jMSnZaEJZKgRXXKIIDZcJgjRbBWyNcL2bhN6x4KFrA");
     const {token,url}=await request("joinConference",{call});
     const r=active=new LivekitClient.Room({adaptiveStream:true,dynacast:true});
     r.invite=call;
     const ev=LivekitClient.RoomEvent;
     const box=document.createElement("section");box.id="conference";
     box.innerHTML='<b>Connecting…</b><div></div><button data-media="mic" disabled>Unmute</button><button data-media="cam" disabled>Camera on</button><button data-media="sound">Hear audio</button><button data-media="leave">Leave</button>';
     $("#groupCall").after(box);
     const attach=track=>{
       const el=track.attach();el.playsInline=true;
       if(track===r.localParticipant.getTrackPublication("camera")?.track)el.muted=true;
       box.querySelector("div").append(el);
     };
     const detach=track=>track?.detach().forEach(el=>el.remove());
     const count=()=>box.querySelector("b").textContent="Group call · "+(r.remoteParticipants.size+1)+" joined";
     r.on(ev.TrackSubscribed,attach).on(ev.TrackUnsubscribed,detach)
      .on(ev.LocalTrackPublished,p=>{if(p.track?.kind==="video")attach(p.track)})
      .on(ev.LocalTrackUnpublished,p=>detach(p.track))
      .on(ev.ParticipantConnected,count).on(ev.ParticipantDisconnected,count)
      .on(ev.Disconnected,()=>{if(active===r){active=null;box.remove()}});
     r.on(ev.Reconnecting,()=>box.querySelector("b").textContent="Reconnecting…").on(ev.Reconnected,count);
     await r.connect(url,token,{websocketTimeout:9000,peerConnectionTimeout:12000,maxRetries:1});
     if(active!==r)return r.disconnect();
     count();box.querySelectorAll("button").forEach(b=>b.disabled=false);
     box.scrollIntoView({block:"nearest"});
   }catch{
     leave();
     if(btn.isConnected)notice("Call connection failed. Try again or open the backup meeting.");
   }
   finally{btn.disabled=false}
 }
 async function media(btn){
  const r=active;if(!r)return;
  const op=btn.dataset.media,p=r.localParticipant;
  if(op==="leave")return leave();
  btn.disabled=true;
  try{
    if(op==="mic"){await p.setMicrophoneEnabled(!p.isMicrophoneEnabled);btn.textContent=p.isMicrophoneEnabled?"Mute":"Unmute"}
    if(op==="cam"){await p.setCameraEnabled(!p.isCameraEnabled);btn.textContent=p.isCameraEnabled?"Camera off":"Camera on"}
    if(op==="sound"){await r.startAudio();btn.textContent="Audio on"}
  }catch{notice("Check your browser’s media permissions and try again.")}
  finally{btn.disabled=false}
 }
 window.pushOptions=async()=>{
  try{
   appId=(await (await fetch("/api/push-config")).json()).appId;
   if(appId)document.querySelectorAll("[data-push]").forEach(b=>b.hidden=false);
  }catch{}
 };
 async function subscribePush(b){
  if(!push){
   await script("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js");
   const sdk=window.OneSignal;
   await sdk.init({appId,serviceWorkerPath:"push-worker.js",serviceWorkerParam:{scope:"/push/"},allowLocalhostAsSecureOrigin:false});
   push=sdk.User.PushSubscription;
  }
  if(push.optedIn)await push.optOut();else await push.optIn();
  b.textContent=push.optedIn?"Disable match reminders":"Enable match reminders";
 }
 document.addEventListener("click",async e=>{
   const b=e.target;
   if(b.dataset.meeting)return join(b);
   if(b.dataset.media)return media(b);
   if(!b.dataset.push&&!b.dataset.coach)return;
   b.disabled=true;
   try{
    if(b.dataset.coach){
      const {tip}=await request("coach");
      $("#cupTip").textContent=tip?"Gemini · "+tip:"Practice drill · Call yes or no as soon as the ball leaves the bat.";
    }else if(b.dataset.push==="send"){
      if(confirm("Send an attendance reminder to all push subscribers?")){await request("notifySquad");notice("Reminder submitted.")}
    }else await subscribePush(b);
   }catch{notice("Service unavailable. Try again later.")}
   finally{b.disabled=false}
 });
})();
