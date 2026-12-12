import { useEffect, useRef, useState } from "react";
import Landing from "./pages/Landing.jsx";
import Citizen from "./pages/dashboard/Citizen.jsx";
import Veterinary from "./pages/dashboard/Veterinary.jsx";
import Engions from "./pages/dashboard/Engions.jsx";
import Government from "./pages/dashboard/Government.jsx";
import PashuSahayaAIAssistant from "./components/PashuSahayaAIAssistant.jsx";
import { PORTALS, portalKeyFor } from "./lib/roleRouting.js";
import { getSession, restoreSession, clearAllAuth } from "./lib/session.js";

// Same behaviour as the login bridge: empty in the built app (served by the
// backend) and Vite's /api proxy in development.
const AUTH_API_BASE =
  (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_API_BASE) || "";

function currentViewQuery() {
  try {
    const view = new URLSearchParams((window.location.hash || "").split("?")[1] || "").get("view");
    return view === "desktop" || view === "mobile" ? `?view=${view}` : "";
  } catch (e) {
    return "";
  }
}

function goToLogin() {
  const target = `#login${currentViewQuery()}`;
  if (window.location.hash !== target) window.location.hash = target;
}

function goToPortal(user) {
  const key = portalKeyFor({ username: user?.username, role: user?.role });
  const portal = PORTALS[key] || PORTALS.CITIZEN;
  const target = `${portal.hash}${currentViewQuery()}`;
  if (window.location.hash !== target) window.location.hash = target;
}

function useDashboardAuth({ required, requestedKey }) {
  const [auth, setAuth] = useState({ status: required ? "checking" : "idle", user: null });
  const activeToken = useRef("");

  useEffect(() => {
    if (!required) {
      activeToken.current = "";
      return undefined;
    }

    // A saved token is accepted only after /api/auth/me confirms it. Without
    // a valid token no dashboard renders, whatever the URL says.
    const token = getSession()?.token || "";

    if (!token) {
      clearAllAuth();
      setAuth({ status: "blocked", user: null });
      goToLogin();
      return undefined;
    }

    const allow = (user) => {
      const allowedKey = portalKeyFor({ username: user?.username, role: user?.role });
      if (requestedKey && allowedKey !== requestedKey) {
        // Keep the valid session, but send the user to their own portal.
        setAuth({ status: "checking", user });
        goToPortal(user);
        return;
      }
      setAuth({ status: "ok", user });
    };

    let cancelled = false;
    activeToken.current = token;
    setAuth({ status: "checking", user: null });

    fetch(`${AUTH_API_BASE}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`auth check failed: ${res.status}`);
        const data = await res.json();
        if (!data?.user) throw new Error("auth check returned no user");
        return data.user;
      })
      .then((user) => {
        if (cancelled || activeToken.current !== token) return;
        // Refresh only the in-memory user from the server. The token was
        // already saved at explicit sign-in and must not be rewritten here.
        restoreSession({ token, user });
        allow(user);
      })
      .catch(() => {
        if (cancelled || activeToken.current !== token) return;
        clearAllAuth();
        setAuth({ status: "blocked", user: null });
        goToLogin();
      });

    return () => { cancelled = true; };
  }, [required, requestedKey]);

  return auth;
}

// Single-page app shell lives inside Landing.jsx:
// landing fills the page (desktop/mobile by viewport) with the login shell
// in a centered inner container — same page, no separate route.
//
// Hash & path routes for the merged, responsive dashboards:
//   /#citizen    or /citizen    -> Citizen dashboard (mobile/desktop by viewport)
//   /#veterinary or /veterinary -> Veterinary dashboard (mobile/desktop by viewport)
//   /#engions /#ngo or /ngo     -> Rescue operations dashboard (mobile/desktop by viewport)
//   /#government or /government -> Government operations dashboard (mobile/desktop by viewport)
//   otherwise                   -> Landing (including legacy /#login, which now
//                                  opens the landing page and its login layer)
function activateDashboardSection(kind) {
  const report = kind === "report";
  const patterns = report
    ? [/^report (animal|emergency)$/i, /^report$/i, /new report/i, /emergency intake/i, /intake form/i, /report an animal/i]
    : [/^my cases$/i, /^track case( id)?$/i, /case tracker/i, /active cases/i, /^cases$/i];
  const nodes = Array.from(document.querySelectorAll('a,button,[role="button"],[data-page-btn]'));
  const visible = (el) => typeof el.getClientRects === "function" ? el.getClientRects().length > 0 : true;
  const target = nodes.find((el) => visible(el) && patterns.some((re) => re.test((el.textContent || "").trim())));
  if (target) {
    target.click();
    return;
  }
  const anchor = document.getElementById(report ? "report-form" : "cases-tracker");
  if (anchor && typeof anchor.scrollIntoView === "function") anchor.scrollIntoView({ behavior: "smooth" });
}

const PATH_ROUTE_SEGMENTS = new Set([
  "citizen",
  "veterinary",
  "vet",
  "engions",
  "ngo",
  "government",
  "admin",
]);

function normalizeRoutePart(value) {
  let out = String(value || "");
  // Two passes catch single and double encoding. Lowercase after each decode
  // so mixed-case escapes such as %43ITIZEN still match the known segments.
  for (let i = 0; i < 2; i += 1) {
    try {
      const next = decodeURIComponent(out).toLowerCase();
      if (next === out) break;
      out = next;
    } catch (e) {
      break;
    }
  }
  return out.toLowerCase();
}

function dashboardSegment(part) {
  const clean = normalizeRoutePart(part).replace(/^#+/, "").split("?")[0].split("&")[0];
  return clean.split("/").filter(Boolean).find((segment) => PATH_ROUTE_SEGMENTS.has(segment)) || "";
}

function useCurrentRoute() {
  const getRoute = () => {
    // Hash and path are parsed the same way, so #/veterinary, #veterinary/,
    // /dashboard/veterinary and encoded variants all hit the same auth gate.
    const rawHash = window.location.hash || "";
    if (rawHash) {
      const segment = dashboardSegment(rawHash);
      if (segment) return `#${segment}`;
      const cleanHash = normalizeRoutePart(rawHash).split("?")[0].split("&")[0];
      return cleanHash.startsWith("#") ? cleanHash : `#${cleanHash}`;
    }

    return dashboardSegment(window.location.pathname || "");
  };
  const [route, setRoute] = useState(getRoute);
  useEffect(() => {
    const update = () => setRoute(getRoute());
    window.addEventListener("hashchange", update);
    window.addEventListener("popstate", update);
    return () => {
      window.removeEventListener("hashchange", update);
      window.removeEventListener("popstate", update);
    };
  }, []);
  return route;
}

export default function App() {
  const route = useCurrentRoute();

  const isCitizen = route === "#citizen" || route === "citizen";
  const isVet = route === "#veterinary" || route === "veterinary" || route === "#vet" || route === "vet";
  const isEngions = route === "#engions" || route === "engions" || route === "#ngo" || route === "ngo";
  const isGov = route === "#government" || route === "government" || route === "#admin" || route === "admin";
  const isDashboard = isCitizen || isVet || isEngions || isGov;

  const requestedKey = isCitizen
    ? "CITIZEN"
    : isVet
      ? "VET"
      : isEngions
        ? "NGO"
        : isGov
          ? "GOV"
          : null;
  const auth = useDashboardAuth({ required: isDashboard, requestedKey });

  // Never render a dashboard while the session is missing, unverified, or
  // belongs to a different portal. This closes the direct-hash auth bypass.
  if (isDashboard && auth.status !== "ok") {
    const message = auth.status === "checking"
      ? "Checking your secure session..."
      : "Opening sign in...";
    return (
      <div
        role="status"
        aria-live="polite"
        data-auth-gate={auth.status}
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#f4faf6",
          color: "#0f4a3c",
          font: "600 15px/1.5 Inter, system-ui, sans-serif",
        }}
      >
        {message}
      </div>
    );
  }

  let PageComponent = <Landing />;
  if (isCitizen) PageComponent = <Citizen />;
  else if (isVet) PageComponent = <Veterinary />;
  else if (isEngions) PageComponent = <Engions />;
  else if (isGov) PageComponent = <Government />;

  return (
    <>
      {PageComponent}
      {isDashboard && (
        <PashuSahayaAIAssistant
          onReportClick={() => activateDashboardSection("report")}
          onTrackClick={() => activateDashboardSection("track")}
        />
      )}
    </>
  );
}
