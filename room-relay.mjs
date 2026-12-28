// Use the same durable rooms on every Vercel instance. Never forward incoming
// identity, authorization or cookie headers to the hosted Worker.
const origin = "https://prime-duel-cricket-726.lustrousbegonia8.chatgpt.site";
const routes = new Map([
  ["/api/team","GET"], ["/api/room","POST"], ["/match-sync","POST"],
  ["/api/sport","GET"], ["/regulars.js","GET"]
]);
export async function relay(req,res){
  const path=req.url.split("?")[0];
  if(routes.get(path)!==req.method)return false;
  res.setHeader("Cache-Control","private, no-store");
  try {
    let body;
    if(req.method==="POST"){
      if(!req.headers["content-type"]?.startsWith("application/json")){
        res.writeHead(415);res.end();return true;
      }
      req.setEncoding("utf8");
      body="";
      for await(const part of req){
        body+=part;
        if(body.length>100000){res.writeHead(413);res.end();return true;}
      }
    }
    const upstream=await fetch(origin+path,{
      method:req.method, body, headers:{"Content-Type":"application/json"},
      signal:AbortSignal.timeout(7500),redirect:"error"
    });
    const type=upstream.headers.get("content-type")||"";
    if(path==="/regulars.js"? !/javascript/.test(type):!type.includes("json"))throw Error();
    res.writeHead(upstream.status,{"Content-Type":type});
    res.end(await upstream.text());
  } catch {
    if(path==="/regulars.js"){
      res.writeHead(200,{"Content-Type":"text/javascript"});
      res.end("window.initialRegulars=[];");
    } else {
      res.writeHead(503,{"Content-Type":"application/json"});
      res.end(JSON.stringify({error:"Room service unavailable. Please reconnect."}));
    }
  }
  return true;
}
