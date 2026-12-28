const publicError=message=>Object.assign(Error(message),{publicMessage:true});
const encoded=value=>btoa(String.fromCharCode(...new Uint8Array(value))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
export async function conference(m,env,actor){
 const r=await room({action:"read",id:m.id,access:m.access},env.DB,actor);
 if(!r.huddle||r.closed||r.huddle.id!==m.call||!env.LIVEKIT_SECRET)throw publicError("Call unavailable. Check the invitation.");
 const now=Math.floor(Date.now()/1000);
 const part=v=>encoded(bytes.encode(JSON.stringify(v)));
 const unsigned=part({alg:"HS256",typ:"JWT"})+"."+part({iss:env.LIVEKIT_KEY,sub:crypto.randomUUID(),name:r.role===2?"Organiser":teams[r.role]||"Guest "+crypto.randomUUID().slice(0,4),nbf:now-10,exp:Math.min(now+300,Math.floor(r.huddle.until/1000)),video:{roomJoin:true,room:"draft-"+r.huddle.id,canPublish:true,canSubscribe:true,canPublishData:false,canPublishSources:["camera","microphone"]}});
 const key=await crypto.subtle.importKey("raw",bytes.encode(env.LIVEKIT_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 return {url:env.LIVEKIT_URL,token:unsigned+"."+encoded(await crypto.subtle.sign("HMAC",key,bytes.encode(unsigned)))};
}
let sportCache;
export async function sportFeed(env){
 if(!sportCache||Date.now()>sportCache.until){
   sportCache={until:Date.now()+90000,value:(async()=>{
    try{
      const url=new URL("https://cricket.sportmonks.com/api/v2.0/livescores");
      url.searchParams.set("api_token",env.SPORTMONKS_KEY);
      url.searchParams.set("include","localteam,visitorteam,runs,league,venue");
      const res=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(7500)});
      if(!res.ok)return {status:res.status};
      const payload=await res.json();
      return {status:200,at:Date.now(),games:payload.data.map(f=>({
       league:f.league?.name||f.type||"Cricket",status:f.note||f.status,id:f.id,venue:f.venue?.name,
       teams:[f.localteam,f.visitorteam].map(t=>({name:t?.name||"TBC",score:(f.runs||[]).filter(i=>i.team_id===t?.id).map(i=>i.score+"/"+i.wickets+" ("+i.overs+" ov)").join(" & ")||"Yet to bat"}))
      }))};
    }catch{return {status:503}}
   })()};
 }
 return Response.json(await sportCache.value,{headers:{"Cache-Control":"public,max-age=60"}});
}
export async function coach(env){
 const hour=Math.floor(Date.now()/3600000);
 const previous=await env.DB.prepare("SELECT * FROM cup_tips WHERE id=1").first();
 if(previous?.hour===hour)return {tip:previous.tip};
 const lock=await env.DB.prepare("INSERT INTO cup_tips VALUES (1,?,NULL) ON CONFLICT(id) DO UPDATE SET hour=excluded.hour WHERE hour<excluded.hour").bind(hour).run();
 if(!lock.meta.changes)return {tip:previous?.tip};
 try{
 const res=await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",{method:"POST",headers:{"x-goog-api-key":env.GEMINI_KEY,"Content-Type":"application/json"},body:JSON.stringify({contents:[{parts:[{text:"Give one specific and playful street cricket tip for "+["facing spin","defending six runs","calling singles","a lofted catch","bowling yorkers","batting against pace"][hour%6]+". Under 25 words. Plain English only."}]}],generationConfig:{maxOutputTokens:110,thinkingConfig:{thinkingBudget:0}}}),signal:AbortSignal.timeout(9000)});
 if(!res.ok)return {status:res.status,tip:previous?.tip};
 const tip=(await res.json()).candidates?.[0]?.content?.parts?.[0]?.text?.slice(0,300);
 if(tip)await env.DB.prepare("UPDATE cup_tips SET tip=? WHERE id=1").bind(tip).run();
 return {tip};
 }catch{return {tip:previous?.tip}}
}
export async function notifySquad(env,actor,origin){
 if(actor.role!==2||!(await pushConfig(env)).appId)throw publicError("Push is not configured for this account.");
 const res=await fetch("https://api.onesignal.com/notifications",{method:"POST",headers:{"Authorization":"Key "+env.ONESIGNAL_KEY,"Content-Type":"application/json"},body:JSON.stringify({app_id:env.ONESIGNAL_APP_ID,included_segments:["Subscribed Users"],target_channel:"push",headings:{en:"Prime Draft"},contents:{en:"Check the match planner and confirm if you’re playing."},url:origin+"/"})});
 if(!res.ok||!(await res.json()).id)throw publicError("No push sent. Check subscribers and app settings.");
 return {sent:true};
}

let pushReady;
export async function pushConfig(env){
  const id=env.ONESIGNAL_APP_ID;
  if(!id||!env.ONESIGNAL_KEY)return {appId:null};
  if(pushReady?.until>Date.now())return pushReady.data;
  try{
    const res=await fetch("https://api.onesignal.com/sync/"+encodeURIComponent(id)+"/web",{signal:AbortSignal.timeout(4500)});
    const value=await res.json();
    const data={appId:res.ok&&value.success!==false?id:null};
    pushReady={data,until:Date.now()+120000};
    return data;
  }catch{return {appId:null}}
}
