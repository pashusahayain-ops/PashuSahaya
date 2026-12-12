import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Vite <= 6.4.x crashes when a source-map request carries its query *before*
// the ".map" suffix, e.g. "/src/App.jsx?.map" or "/src/App.jsx?t=1.map".
// Some browsers / DevTools build the map URL as `${moduleUrl}.map` while the
// module URL still has a (possibly empty) query. Vite detects source maps with
// `cleanUrl(url).endsWith(".map")`, which strips the query first, so such a
// request is NOT recognised as a map and falls through to the esbuild
// transform. esbuild then derives its loader from the ".map" extension and
// throws `Invalid loader value: "map"` (the red error overlay).
//
// This tiny dev-only plugin answers those malformed requests with a valid
// source map (the module's real map when available, otherwise an empty one)
// before Vite's internal middlewares run. Regular requests and normal
// "/module.js.map" requests are untouched.
function sourceMapQueryFix() {
  return {
    name: "pashusahay:sourcemap-query-fix",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url;
        const queryIndex = url ? url.indexOf("?") : -1;
        if (queryIndex === -1) return next();

        const pathname = url.slice(0, queryIndex);
        const query = url.slice(queryIndex); // includes the leading "?"

        // Only malformed "<module>?<query>.map[?more]" shapes where ".map"
        // sits *after* the query. A normal "/module.js.map" (or
        // "/module.js.map?t=1") keeps ".map" in the pathname and is left for
        // Vite's own handler.
        if (pathname.endsWith(".map")) return next();
        if (!/\.map(?:[?#]|$)/.test(query)) return next();

        const mapIndex = query.indexOf(".map");
        const moduleQuery = query.slice(1, mapIndex); // query before ".map"
        const moduleUrl = moduleQuery
          ? `${pathname}?${moduleQuery}`
          : pathname;

        let map;
        try {
          const mod =
            server.environments?.client?.moduleGraph?.getModuleByUrl?.(
              moduleUrl
            );
          map = mod?.transformResult?.map;
        } catch {
          // ignore lookup failures and fall back to an empty map
        }
        if (!map) {
          map = {
            version: 3,
            file: pathname,
            sources: [],
            sourcesContent: [],
            names: [],
            mappings: "",
          };
        }

        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(map));
      });
    },
  };
}

// PashuSahay frontend — Vite + React
// Dev server: http://localhost:5173
// The entire desktop + mobile UI is embedded in Landing.jsx (no separate HTML pages).
export default defineConfig({
  plugins: [sourceMapQueryFix(), react()],
  server: {
    host: true,
    port: 5173,
    open: false,
    // Dev-only: allow any Host header so tunnels (Cloudflare / ngrok / etc.) work.
    // Vite blocks unknown hosts by default (DNS-rebinding protection); this is
    // safe because it only affects the local dev server, never a production build.
    allowedHosts: true,
    proxy: {
      // Same behaviour as nginx in the Docker image: /api/* -> Spring Boot.
      "/api": {
        target: "http://localhost:8080",
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});