export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (path === "/regulars.js" && env.PUBLIC_LINEUP)
      return new Response(
        "window.initialRegulars=" +
          JSON.stringify(await sharedDefaults(env)) +
          ";",
        {
          headers: {
            "Content-Type": "text/javascript",
            "Cache-Control": "no-cache",
          },
        },
      );
    if(path==="/api/sport")return sportFeed(env);
    if(path==="/api/push-config")return Response.json(await pushConfig(env));
    if (path === "/api/weather") return conditions(req.url);
    if (path.startsWith("/api/league/")) return leagueFeed(path.slice(12));
    if (path === "/api/scores") return scores();
    if (
      path === "/api/ws" &&
      req.headers.get("Upgrade")?.toLowerCase() === "websocket"
    ) {
      const id = new URL(req.url).searchParams.get("id");
      if (
        !/^[a-f0-9-]{36}$/.test(id) ||
        req.headers.get("Origin") !== new URL(req.url).origin
      )
        return new Response(null, { status: 403 });
      const [client, server] = Object.values(new WebSocketPair());
      server.accept();
      subscribe(id, server);
      return new Response(null, { status: 101, webSocket: client });
    }
    if (path === "/api/team" && req.method === "GET") {
      try {
        return Response.json(
          await dashboard({ action: "panel" }, env, identity(req, env)),
          { headers: { "Cache-Control": "no-store" } },
        );
      } catch {
        return Response.json(
          { error: "Team storage is unavailable. Retry shortly." },
          { status: 503 },
        );
      }
    }
    const documentMode = path === "/match-page";
    if (documentMode || path === "/api/room" || path === "/match-sync") {
      const reply = (value, status = 200) => {
        const headers = {
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "Cross-Origin-Resource-Policy": "same-origin",
        };
        if (!documentMode) return Response.json(value, { status, headers });
        const safe = JSON.stringify(value)
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")
          .replaceAll(">", "&gt;");
        return new Response(
          '<!doctype html><meta charset="utf-8"><pre id="matchData">' +
            safe +
            "</pre>",
          {
            status,
            headers: {
              ...headers,
              "Content-Type": "text/html; charset=utf-8",
              "Content-Security-Policy":
                "default-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
              "X-Frame-Options": "SAMEORIGIN",
            },
          },
        );
      };
      if (documentMode) {
        const origin = req.headers.get("Origin");
        const sameSite = req.headers.get("Sec-Fetch-Site") === "same-origin";
        if (
          origin !== new URL(req.url).origin &&
          !(sameSite && (!origin || origin === "null"))
        )
          return new Response(null, { status: 403 });
      }
      try {
        if (
          req.method !== "POST" ||
          !req.headers
            .get("content-type")
            ?.startsWith(
              documentMode
                ? "application/x-www-form-urlencoded"
                : "application/json",
            )
        )
          throw Object.assign(Error("Invalid request"), {
            publicMessage: true,
          });
        const body = await req.text();
        const raw = documentMode
          ? new URLSearchParams(body).get("payload")
          : body;
        if (!raw) return reply({ error: "Empty request." }, 400);
        if (raw.length > 100000)
          throw Object.assign(Error("Limit reached"), { publicMessage: true });
        let m;
        try {
          m = JSON.parse(raw);
        } catch {
          return Response.json({ error: "Invalid request." }, { status: 400 });
        }
        if (!m || typeof m.action !== "string")
          return Response.json({ error: "Choose an action." }, { status: 400 });
        const actor = await ownerAction(m,env,identity(req,env));
        if (m.action==="ownerLogin" || m.action==="ownerLogout") return reply(actor);
        delete m.ownerSession;
        if(m.action==="joinConference")return reply(await conference(m,env,actor));
        if(m.action==="coach")return reply(await coach(env));
        if(m.action==="notifySquad")return reply(await notifySquad(env,actor,new URL(req.url).origin));
        const result =
          typeof m.action === "string" && m.action.startsWith("plan")
            ? await plan(m, env.DB, actor)
            : ["panel", "addMember", "removeMember"].includes(m.action)
              ? await dashboard(m, env, actor)
              : await room(m, env.DB, actor);
        if (result.id && result.version && m.action !== "read") publish(result);
        return reply(result);
      } catch (e) {
        return reply(
          {
            error: e?.publicMessage
              ? e.message
              : "Service temporarily unavailable. Please retry.",
          },
          e?.publicMessage ? 400 : 503,
        );
      }
    }
    const asset = files[path === "/" ? "/index.html" : path];
    const [type, body] = asset || files["/404.html"];
    const data = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
    return new Response(data, {
      status: asset ? 200 : 404,
      headers: {
        "Content-Type": type,
        "Cache-Control": "no-cache",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "Permissions-Policy":
          "camera=(self), microphone=(self), geolocation=()",
      },
    });
  },
};
