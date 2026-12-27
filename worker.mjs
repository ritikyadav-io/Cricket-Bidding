export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (path === "/regulars.js" && env.PUBLIC_LINEUP)
      return new Response(
        "window.initialRegulars=" +
          JSON.stringify(JSON.parse(env.PUBLIC_LINEUP)) +
          ";",
        {
          headers: {
            "Content-Type": "text/javascript",
            "Cache-Control": "no-cache",
          },
        },
      );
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
    if (path === "/api/room" || path === "/match-sync") {
      try {
        if (
          req.method !== "POST" ||
          !req.headers.get("content-type")?.startsWith("application/json")
        )
          throw Object.assign(Error("Invalid request"), {
            publicMessage: true,
          });
        const raw = await req.text();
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
        const actor = identity(req, env);
        const result =
          typeof m.action === "string" && m.action.startsWith("plan")
            ? await plan(m, env.DB, actor)
            : ["panel", "addMember", "removeMember"].includes(m.action)
              ? await dashboard(m, env, actor)
              : await room(m, env.DB, actor);
        if (result.id && result.version && m.action !== "read") publish(result);
        return Response.json(result, {
          headers: { "Cache-Control": "no-store" },
        });
      } catch (e) {
        return Response.json(
          {
            error: e?.publicMessage
              ? e.message
              : "Service temporarily unavailable. Please retry.",
          },
          { status: e?.publicMessage ? 400 : 503 },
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
