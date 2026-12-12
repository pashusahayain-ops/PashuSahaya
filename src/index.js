export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Proxy all /api/* calls (AI, Tone/Speech, Auth, Incidents, etc.) to the live Node backend
    if (url.pathname.startsWith("/api/")) {
      const backendBase = (env.BACKEND_URL || "").trim().replace(/\/+$/, "");
      if (!backendBase) {
        return new Response(
          JSON.stringify({
            error: "BACKEND_URL is not configured in Cloudflare Worker Variables.",
            hint: "Deploy backend on Render/Railway and set BACKEND_URL in Cloudflare Worker Settings -> Variables and Secrets."
          }),
          { status: 503, headers: { "Content-Type": "application/json" } }
        );
      }

      const targetUrl = `${backendBase}${url.pathname}${url.search}`;
      const proxyReq = new Request(targetUrl, request);
      return fetch(proxyReq);
    }

    // Serve static React/Vite frontend assets
    return env.ASSETS.fetch(request);
  }
};
