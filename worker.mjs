export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (path === "/api/room") {
      try {
        if (
          req.method !== "POST" ||
          !req.headers.get("content-type")?.startsWith("application/json")
        )
          throw Error("Invalid request");
        const raw = await req.text();
        if (raw.length > 100000) throw Error("Limit reached");
        const m = JSON.parse(raw),
          actor = identity(req, env);
        const result =
          typeof m.action === "string" && m.action.startsWith("plan")
            ? await plan(m, env.DB, actor)
            : ["panel", "addMember", "removeMember"].includes(m.action)
              ? await dashboard(m, env, actor)
              : await room(m, env.DB, actor);
        return Response.json(result, {
          headers: { "Cache-Control": "no-store" },
        });
      } catch (e) {
        return Response.json(
          {
            error: e.message.startsWith("D1")
              ? "Room storage unavailable"
              : e.message,
          },
          { status: 400 },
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
      },
    });
  },
};
