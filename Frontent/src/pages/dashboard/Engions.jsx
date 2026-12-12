import { useEffect, useRef, useState } from "react";
import LanguageSelector from "../../components/LanguageSelector.jsx";
import "./veterinary.css";
import "./engions.css";
import { endSession } from "../../utils/endSession.js";
import { getSession, getToken } from "../../lib/session.js";

/* =========================================================================
 * Rescue Operations — ONE file containing both views
 * -------------------------------------------------------------------------
 * Desktop -> full NGO rescue operations portal (sidebar, live map, tables)
 * Mobile  -> phone UI (top chrome, bottom tab nav, home/cases/map/details)
 *
 * The viewport is detected at runtime and switches live on resize.
 * The two original HTML exports used different palettes under the same
 * Tailwind token names (primary, surface, ...). Both palettes are kept by
 * scoping them as CSS variables on .engions-desktop / .engions-mobile.
 * ======================================================================= */

function detectMobile() {
  if (typeof window === "undefined") return false;

  // Manual override: ?view=desktop or ?view=mobile (query may live in hash on hash routes)
  try {
    const search = (window.location.search || "").replace(/^\?/, "");
    const hashQuery = (window.location.hash || "").split("?")[1] || "";
    const view = new URLSearchParams(hashQuery).get("view") || new URLSearchParams(search).get("view");
    if (view === "desktop") return false;
    if (view === "mobile") return true;
  } catch (e) { /* ignore */ }

  const width = window.innerWidth || document.documentElement.clientWidth || 0;
  if (width <= 900) return true;

  const ua = (typeof navigator !== "undefined" && navigator.userAgent) || "";
  const uaMobile =
    /Android|iPhone|iPad|iPod|Mobile|Tablet|Silk|Kindle|Opera Mini|IEMobile|Windows Phone|webOS|BlackBerry/i.test(ua);
  const touchPoints = (typeof navigator !== "undefined" && navigator.maxTouchPoints) || 0;
  const iPadOnMac = /Macintosh/i.test(ua) && touchPoints > 1;

  let coarse = false;
  try { coarse = window.matchMedia("(pointer: coarse)").matches; } catch (e) { /* ignore */ }

  if ((uaMobile || iPadOnMac || coarse) && width <= 1180) return true;
  return false;
}

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(() => detectMobile());
  useEffect(() => {
    const onResize = () => setIsMobile(detectMobile());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return isMobile;
}

/* ============================ DESKTOP VIEW ============================ */
const DesktopEngions = (() => {
/* ------------------------------- helpers ------------------------------- */
const Icon = ({ n, c = "" }) => <span className={`material-symbols-outlined ${c}`}>{n}</span>;
const Pill = ({ c, children }) => <span className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-bold ${c}`}>{children}</span>;
const Card = ({ className = "", children }) => <section className={`bg-surface-bright rounded-lg shadow-sm ${className}`}>{children}</section>;
const Tabs = ({ items, active, onPick }) => (
  <div className="flex items-center gap-1 bg-surface-container-low p-1 rounded-lg">
    {items.map((t) => (
      <button key={t} type="button" onClick={() => onPick?.(t)} className={`px-3 py-1 rounded font-label-sm text-label-sm ${active === t ? "bg-surface-bright text-on-surface font-semibold shadow-xs" : "text-on-surface-variant hover:bg-surface-bright/60 font-medium"}`}>{t}</button>
    ))}
  </div>
);
const Th = ({ list, p = "py-3 px-4" }) => (
  <thead><tr className="bg-surface-container-low/70 text-on-surface-variant font-label text-[10px] uppercase tracking-[0.12em] font-bold border-b border-surface-container-highest">
    {list.map((h, i) => <th key={h} className={`${p} whitespace-nowrap ${i === list.length - 1 && /Action|Comms|Elapsed/.test(h) ? "text-right" : ""}`}>{h}</th>)}
  </tr></thead>
);
const CardHead = ({ title, badge, badgeCls, right }) => (
  <div className="px-space-md py-3.5 border-b border-surface-container-highest flex items-center justify-between">
    <div className="flex items-center gap-2"><h2 className="font-title text-[15px] leading-6 text-on-surface font-semibold tracking-[-0.01em]">{title}</h2><Pill c={badgeCls}>{badge}</Pill></div>
    <span className="font-label text-[11px] text-on-surface-variant">{right}</span>
  </div>
);

const PRI = { URGENT: "bg-tertiary-container text-on-tertiary-container", EMERGENCY: "bg-error-container text-on-error-container", NORMAL: "bg-surface-container-high text-on-surface-variant" };

/* -------------------------------- data -------------------------------- */
const nav = [
  ["Overview", [["grid_view", "Dashboard", null, null, true]]],
  ["Operations", [["inbox", "Incoming Cases", 12, "bg-error text-on-error"], ["emergency", "Active Rescues", 7, "bg-tertiary text-on-tertiary"], ["history", "Case History"]]],
  ["Field Response", [["groups", "Field Teams", 8, "bg-secondary text-on-secondary"], ["local_shipping", "Vehicles", 5, "bg-secondary text-on-secondary"], ["map", "Live Map"]]],
  ["Services", [["home_work", "Shelters"], ["medical_services", "Veterinary Support"], ["rv_hookup", "Transport"], ["folder_shared", "Animal Records"]]],
  ["Reports", [["assessment", "Rescue Reports"], ["receipt_long", "Activity Log"]]],
  ["Organization", [["badge", "Team Members"], ["settings", "Settings"]]],
];

const metrics = [
  ["Incoming Cases", "12", "+3 since 09:00", "bg-tertiary-container text-on-tertiary-container", "3 critical triage"],
  ["Active Rescues", "7", "In Transit: 4", "bg-secondary-fixed text-on-secondary-fixed", "3 units on-site"],
  ["Teams Available", "5", "5 of 8 On Duty", "bg-primary-container text-primary", "3 on live dispatch"],
  ["Vehicles Avail.", "3", "2 Amb, 1 Hydr.", "bg-primary-container text-primary", "Fleet operational"],
  ["Vet Referrals", "4", "Belgachia / SL", "bg-secondary-fixed text-on-secondary-fixed", "2 ICU beds booked"],
  ["Completed Today", "18", "94% SLA Met", "bg-surface-container-high text-on-surface-variant", "Avg response 22m"],
];

const mapLabels = [["top-4 left-32", "HOWRAH FORESHORE"], ["top-16 left-60", "SHYAMBAZAR 5-POINT"], ["top-28 right-24", "SALT LAKE SEC 1"], ["top-48 right-12", "KESTOPUR / RAJARHAT"], ["bottom-12 left-64", "PARK CIRCUS 7-POINT"]];
const mapPins = [
  ["top-24 left-28", "bg-error text-on-error px-2 py-1 rounded shadow-md text-[11px] font-bold", "#PS-01479 (Cow Downer)", <span key="a" className="w-2 h-2 rounded-xs bg-on-error" />],
  ["top-32 left-52 z-10", "bg-tertiary text-on-tertiary px-2 py-1 rounded-full shadow-md text-[11px] font-bold ring-2 ring-surface-bright", "#PS-01482 (Dog Fracture)", <span key="b" className="w-2 h-2 rounded-full bg-on-tertiary animate-pulse" />],
  ["top-28 left-40 z-10", "bg-secondary text-on-secondary px-2 py-0.5 rounded shadow-sm text-[10px] font-semibold", "Unit 04 (AMB-03)", <Icon key="c" n="local_shipping" c="text-[13px]" />],
  ["top-44 right-44", "bg-secondary text-on-secondary px-2 py-0.5 rounded shadow-sm text-[10px] font-semibold", "Rapid Bike 02", <Icon key="d" n="two_wheeler" c="text-[13px]" />],
  ["top-20 right-32", "bg-surface-bright text-primary border border-primary px-1.5 py-0.5 rounded shadow-sm text-[10px] font-bold", "Salt Lake Vet Polyclinic", <Icon key="e" n="local_hospital" c="text-[13px] text-primary" />],
  ["bottom-24 right-40", "bg-surface-bright text-on-tertiary-container border border-tertiary px-1.5 py-0.5 rounded shadow-sm text-[10px] font-bold", "Central Shelter", <Icon key="f" n="home" c="text-[13px] text-tertiary" />],
];
const legend = [["dot", "bg-error rounded-full", "Emergency / Urgent Case"], ["dot", "bg-secondary rounded-xs", "Field Team"], ["local_shipping", "text-secondary", "Rescue Vehicle"], ["add_box", "text-primary", "Veterinary Hospital"], ["cottage", "text-tertiary", "Registered Shelter"]];

const priority = [
  ["PS-2026-01482", "URGENT", "2.4 km", "Dog (Street Indie) • Shyambazar 5-Point", "● En Route (Unit 04 / AMB-03)", "text-secondary", "Selected", true],
  ["PS-2026-01479", "EMERGENCY", "5.8 km", "Cow (Gir) • Howrah Foreshore Downer", "○ Awaiting Assignment", "text-error", "Assign Team"],
  ["PS-2026-01488", "URGENT", "3.1 km", "Caprine (Goat) • Rajarhat Main Rd", "● Responder On-Site (Bike 02)", "text-tertiary", "Track"],
  ["PS-2026-01490", "NORMAL", "1.8 km", "Avian (Black Kite) • Salt Lake Sector 1", "○ Triage Review Pending", "text-on-surface-variant", "Review"],
];
const specs = [["Animal Subject:", "Canine (Adult Male, ~18kg)"], ["Specific Spot:", "Shyambazar Metro Gate 3"], ["Assigned Unit:", "Field Unit 04 (Lead: Arjun M.)"], ["Dispatch Vehicle:", "AMB-03 (Trauma Kit Alpha)"], ["Reporter & Target Hospital:", "Amit Pal (+91 98301 xxxxx) ➔ Belgachia State Polyclinic", true]];
const controls = [["call", "Call", "text-primary"], ["navigation", "Nav", "text-secondary"], ["published_with_changes", "Stage", "text-tertiary"], ["photo_camera", "Photos (3)", "text-on-surface-variant"]];
const timeline = [
  ["Citizen Report Received", "09:42", "Geo-verified photo + coordinates logged", "bg-primary"],
  ["Triage Reviewed", "09:47", "Triaged by Triage Desk Officer Suniti", "bg-primary"],
  ["Field Unit 04 Dispatched", "09:51", null, "bg-primary"],
  ["Reached Location", "10:18", null, "bg-secondary"],
  ["Animal Secured (Active Stage)", "10:25", "Temporary splint applied; preparing vehicle load", "bg-error", true],
];

// Per-case dossier data used by the selectable Priority Panel.
const priorityDetails = {
  "PS-2026-01482": {
    op: "RO-2026-00482", status: "Rescue In Progress", specs,
    timeline,
  },
  "PS-2026-01479": {
    op: "RO-2026-00481", status: "Awaiting Assignment",
    specs: [
      ["Animal Subject:", "Bovine (Gir Cow, ~380kg)"], ["Specific Spot:", "Howrah Foreshore Downer"],
      ["Assigned Unit:", "Heavy Bovine Squad (Lead: S. Roy)"], ["Dispatch Vehicle:", "Van 01 (Hoist rig)"],
      ["Reporter & Target Hospital:", "Control Room desk ➔ Central Shelter", true],
    ],
    timeline: [
      ["Citizen Report Received", "09:30", "Downer cow reported by herd owner", "bg-primary"],
      ["Triage Reviewed", "09:36", "Severity Grade 1 — heavy rescue required", "bg-primary"],
      ["Hoist Unit Assigned", "09:40", "Van 01 dispatched with hydraulic lift", "bg-secondary"],
      ["On-Site Stabilisation (Active Stage)", "ETA 12m", "Awaiting hoist load", "bg-error", true],
    ],
  },
  "PS-2026-01488": {
    op: "RO-2026-00478", status: "Vet Transfer",
    specs: [
      ["Animal Subject:", "Caprine (Bengal Goat, ~24kg)"], ["Specific Spot:", "Rajarhat Main Road"],
      ["Assigned Unit:", "Bike Squad 02 (Lead: P. Mondal)"], ["Dispatch Vehicle:", "Bike 02 (Trauma Kit)"],
      ["Reporter & Target Hospital:", "Ward office ➔ Belgachia Polyclinic", true],
    ],
    timeline: [
      ["Citizen Report Received", "09:12", "Goat hit by two-wheeler", "bg-primary"],
      ["Triage Reviewed", "09:18", "Wound care + vet transfer approved", "bg-primary"],
      ["Responder On-Site", "09:27", "Bike 02 reached location", "bg-secondary"],
      ["Animal Secured", "09:41", "Bandaged and loaded", "bg-primary"],
      ["Vet Transfer (Active Stage)", "ETA 6m", "En route to Belgachia", "bg-error", true],
    ],
  },
  "PS-2026-01490": {
    op: "—", status: "Triage Review Pending",
    specs: [
      ["Animal Subject:", "Avian (Black Kite)"], ["Specific Spot:", "Salt Lake Sector 1"],
      ["Assigned Unit:", "Pending triage decision"], ["Dispatch Vehicle:", "Not yet assigned"],
      ["Reporter & Target Hospital:", "Citizen report ➔ Avian Recovery Aviary", true],
    ],
    timeline: [
      ["Citizen Report Received", "10:02", "Injured kite reported on sidewalk", "bg-primary"],
      ["Triage Review Pending (Active Stage)", "—", "Awaiting severity grading", "bg-error", true],
    ],
  },
};

const incoming = [
  ["PS-2026-01495", "6m ago", "Canine", "Puppy Litter (4)", "Neonatal exposure, hypothermia risk", "Baghbazar Circular Rail Platform", "1.2 km", "URGENT", "New", "Review & Assign", "bg-primary text-on-primary hover:bg-on-primary-fixed-variant"],
  ["PS-2026-01494", "14m ago", "Bovine", "Working Bullock", "Traffic collision, heavy front leg laceration", "VIP Rd, Kestopur Bridge Incline", "4.6 km", "EMERGENCY", "Under Review", "Review & Assign", "bg-error text-on-error hover:bg-error/90", true],
  ["PS-2026-01492", "22m ago", "Feline", "Domestic Cat", "Trapped in open municipal storm shaft", "CIT Road, Beleghata Ward 33", "2.9 km", "URGENT", "Assigned", "Dispatch Van", "bg-surface-container-high text-on-surface hover:bg-surface-container-highest"],
  ["PS-2026-01489", "35m ago", "Avian", "Rock Pigeon", "Glass-coated manja wing entrapment in cable", "Ultadanga Crossing Footbridge", "1.5 km", "NORMAL", "Under Review", "Assign Volunteer", "bg-surface-container-high text-on-surface hover:bg-surface-container-highest"],
  ["PS-2026-01486", "50m ago", "Canine", "Indie Dog", "Deep maggot wound right ear, highly lethargic", "Dum Dum Park Ward 12", "5.2 km", "URGENT", "En Route", "Track Field Unit", "bg-surface-container-high text-on-surface hover:bg-surface-container-highest"],
];
const filterKey = { All: null, Emergency: "EMERGENCY", Urgent: "URGENT", Normal: "NORMAL" };

const ST = { en: "bg-secondary-fixed text-on-secondary-fixed", loc: "bg-tertiary-container text-on-tertiary-container", ok: "bg-primary-container text-primary" };
const teams = [
  ["Arjun Mukherjee", "Lead Para-Vet", "Shyambazar", "En Route", ST.en, "AMB-03", "2m ago", "Radio", "bg-surface-container-high text-on-surface hover:bg-surface-container-highest"],
  ["Rajesh Karmakar", "Restraint Specialist", "Kestopur", "At Location", ST.loc, "Van 01", "4m ago", "Comms", "bg-surface-container-high text-on-surface hover:bg-surface-container-highest"],
  ["Priya Mondal", "Avian Specialist", "Salt Lake Base", "Available", ST.ok, "Bike 02", "12m ago", "Assign", "bg-primary text-on-primary hover:bg-on-primary-fixed-variant"],
  ["Subhashish Roy", "Bovine Operator", "Central Depot", "Available", ST.ok, "Hydraulic 01", "18m ago", "Assign", "bg-primary text-on-primary hover:bg-on-primary-fixed-variant"],
];
const ops = [
  ["RO-2026-00482", "Canine", "Shyambazar", "Animal Secured", "In Progress", ST.en, "34m", true],
  ["RO-2026-00481", "Bovine", "Howrah", "Travel / En Route", "Dispatched", ST.loc, "20m"],
  ["RO-2026-00478", "Feline", "Park Circus", "Vet Transfer", "In Transit", ST.en, "65m"],
  ["RO-2026-00475", "Caprine", "Rajarhat", "Reunited", "Completed", ST.ok, "2h 5m"],
];

const vets = [["Belgachia State Vet Hospital", "1.8 km • Surgery Ready • Dr. Roy", "Belgachia Hospital", "+913324101101"], ["Salt Lake State Polyclinic", "3.2 km • 24x7 ICU • 6 Beds Avail", "Salt Lake Polyclinic", "+913324101102"], ["Beleghata Municipal Ward", "2.5 km • ABC & Wound Care • Till 20:00", "Beleghata Ward", "+913324101103"]];
const shelters = [["PashuSahay Central Shelter", "94 / 120 (78%)", 78, "bg-primary", "26 slots available • 8 medical isolation units"], ["North Suburban Foster Gaushala", "52 / 60 (86%)", 86, "bg-tertiary", "8 slots available • 4 bovine quarantine"], ["Avian Recovery Aviary", "18 / 35 (51%)", 51, "bg-secondary", "17 slots available • 3 manja-care cages"]];
const fleet = [["AMB-03", "Trauma Canine", "Sector 2 • En Route (#PS-01482)", "On Mission", ST.en], ["AMB-01", "Rapid Ambulance", "Central Base • Driver: Tapan Pal", "Ready", ST.ok], ["Van 01", "Heavy Hydraulic", "Kestopur • Driver: Subhashish Roy", "At Location", ST.loc], ["Bike 02", "Rapid Para-Vet", "Salt Lake Base • Kit: Trauma Alpha", "Ready", ST.ok]];

const ledger = [
  ["REP-2026-0941", "RO-00475", "Caprine (Local Goat)", "Rajarhat Main Rd", "Superficial laceration cleansed & dressed; returned to verified guardian", "Closed", ST.ok, 0],
  ["REP-2026-0940", "RO-00470", "Canine (Stray Indie)", "Maniktala Crossing", "Fractured right carpals set in fiberglass cast; admitted to ward 4", "Hospitalized", ST.en, 2],
  ["REP-2026-0938", "RO-00468", "Avian (Black Kite)", "Sector V Tech Zone", "Nylon thread disentangled; electrolytes administered; transferred to aviary", "Sheltered", ST.loc, 14],
];

function handleEngionsSignOut() {
  void endSession(window.location.origin + window.location.pathname);
}

/* ------------------------------ sections ------------------------------ */
function Sidebar({ activeNav = "Dashboard", setActiveNav = () => {}, collapsed = false, onToggle = () => {}, incomingCount = incoming.length }) {
  const liveNav = nav.map(([group, items]) => [group, items.map(([icon, label, badge, badgeCls, active]) => {
    let count = badge;
    if (label === "Incoming Cases") count = incomingCount;
    else if (label === "Active Rescues") count = activeMissions.length;
    else if (label === "Field Teams") count = fieldRoster.length;
    else if (label === "Vehicles") count = fleetDetail.length;
    return [icon, label, count, badgeCls, active];
  })]);
  return (
    <aside className={`fixed left-0 top-0 h-screen w-64 bg-gradient-to-b from-[#164430] to-[#0f3323] z-50 flex flex-col justify-between overflow-y-auto border-r border-[#1a5c3a] shadow-[4px_0_24px_rgba(0,0,0,0.25)] transition-transform duration-300 ease-in-out ${collapsed ? "-translate-x-full" : "translate-x-0"}`}>
      <div className="flex flex-col">
        <div className="p-space-lg border-b border-[#164436]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-space-sm min-w-0">
              <div className="w-8 h-8 rounded-lg bg-primary-fixed-dim/20 flex items-center justify-center border border-[#164436] shrink-0"><Icon n="pets" c="text-primary-fixed text-[20px]" /></div>
              <div className="min-w-0"><h1 className="font-title text-title text-on-primary tracking-tight truncate">PashuSahay</h1><p className="font-label text-label text-primary-fixed-dim truncate">Rescue Operations</p></div>
            </div>
            <button
              type="button"
              onClick={() => onToggle(true)}
              className="p-1 rounded-lg text-emerald-200/80 hover:text-white hover:bg-white/10 transition-colors shrink-0"
              title="Collapse Sidebar (Ctrl+B)"
              aria-label="Collapse Navigation Sidebar"
            >
              <Icon n="chevron_left" c="text-[18px]" />
            </button>
          </div>
        </div>
        <nav className="px-space-sm py-space-md flex flex-col gap-space-xs">
          {liveNav.map(([group, items]) => (
            <div key={group} className="flex flex-col gap-space-xs">
              <div className="px-space-sm pt-space-md first:pt-space-xs pb-space-xs font-label-sm text-label-sm text-emerald-200/70 uppercase tracking-wider">{group}</div>
              {items.map(([icon, label, badge, badgeCls, active]) => (
                <a key={label} href="#" onClick={(e) => { e.preventDefault(); setActiveNav(label); }} aria-current={activeNav === label ? "page" : undefined} className={`flex items-center justify-between px-space-md py-2.5 rounded-lg transition-all duration-200 ${activeNav === label ? "bg-emerald-500 text-white shadow-md border-l-4 border-emerald-200" : "text-white/80 hover:bg-white/10 hover:text-white"}`}>
                  <div className="flex items-center gap-space-sm"><Icon n={icon} c="text-[18px]" /><span className="font-body-medium text-body-medium">{label}</span></div>
                  {badge && <span className={`px-2 py-0.5 rounded-full font-label-sm text-label-sm ${badgeCls}`}>{badge}</span>}
                </a>
              ))}
            </div>
          ))}
        </nav>
      </div>
      <div className="p-space-md border-t border-[#164436] flex flex-col gap-space-xs">
        <a href="#" onClick={(e) => { e.preventDefault(); setActiveNav("Help & Support"); }} className="flex items-center gap-space-sm px-space-md py-space-sm rounded-lg text-emerald-100/80 hover:bg-emerald-700/40 hover:text-white transition-colors"><Icon n="help" c="text-[18px]" /><span className="font-body-medium text-body-medium">Help & Support</span></a>
        <a href="#" onClick={(e) => { e.preventDefault(); handleEngionsSignOut(); }} className="flex items-center gap-space-sm px-space-md py-space-sm rounded-lg text-red-300 hover:bg-red-900/40 hover:text-red-100 font-bold transition-colors"><Icon n="logout" c="text-[18px]" /><span className="font-body-medium text-body-medium">Sign Out</span></a>
      </div>
    </aside>
  );
}

function TopBar({ active = "Dashboard", onNavigate = () => {}, onAction = () => {}, sidebarCollapsed = false, onToggleSidebar = () => {}, extraCases = [] }) {
  const [q, setQ] = useState("");
  const [locOpen, setLocOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [location, setLocation] = useState("Kolkata Metro & North 24 Pgs");
  const [unread, setUnread] = useState(4);
  const [cleared, setCleared] = useState(false);
  const inputRef = useRef(null);
  const wrapRef = useRef(null);
  const locRef = useRef(null);
  const notifRef = useRef(null);

  const user = getSession()?.user || null;
  const orgName = user?.organization || user?.orgName || user?.fullName || user?.name || "NGO Control Room";

  const zones = [
    { name: "Kolkata Metro & North 24 Pgs", squads: "14 Squads", status: "High Activity" },
    { name: "Kolkata South & Salt Lake", squads: "8 Squads", status: "Optimal" },
    { name: "Howrah & Hooghly", squads: "11 Squads", status: "Active" },
    { name: "Rajarhat & New Town", squads: "6 Squads", status: "Standing By" }
  ];

  const index = [
    ...[...extraCases, ...incoming].map((r) => ({ label: r[0], meta: `${r[2]} • ${r[5]}`, nav: "Incoming Cases" })),
    ...activeMissions.map((m) => ({ label: m.id, meta: `${m.caseId} • ${m.animal} • ${m.team}`, nav: "Active Rescues" })),
    ...caseArchive.map((a) => ({ label: a[0], meta: `${a[1]} • ${a[2]}`, nav: "Case History" })),
    ...fieldRoster.map((m) => ({ label: m.name, meta: `${m.role} • ${m.area}`, nav: "Field Teams" })),
    ...fleetDetail.map((v) => ({ label: v.id, meta: `${v.type} • ${v.status}`, nav: "Vehicles" })),
    ...animalRegistry.map((a) => ({ label: a[0], meta: `${a[1]} • ${a[4]}`, nav: "Animal Records" })),
    ...["Dashboard", "Incoming Cases", "Active Rescues", "Case History", "Field Teams", "Vehicles", "Live Map", "Shelters", "Veterinary Support", "Transport", "Animal Records", "Rescue Reports", "Activity Log", "Team Members", "Settings", "Help & Support"].map((n) => ({ label: n, meta: "Section", nav: n })),
  ];
  const results = q.trim() ? index.filter((r) => `${r.label} ${r.meta}`.toLowerCase().includes(q.toLowerCase())).slice(0, 7) : [];

  const notifications = [
    ["emergency", "error", "Critical case PS-2026-01482 escalated", "Triage Desk • 2 min ago"],
    ["local_shipping", "secondary", "AMB-03 en route to Shyambazar", "Dispatch • 6 min ago"],
    ["warning", "tertiary", "Connectivity degraded in Rajarhat corridor", "Network • 12 min ago"],
    ["medical_services", "primary", "ICU bed confirmed at Belgachia Polyclinic", "Partner Hospital • 18 min ago"],
  ];

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        onToggleSidebar?.();
      }
      if (e.key === "Escape") {
        setQ("");
        setNotifOpen(false);
        setLocOpen(false);
      }
    };
    const onClick = (e) => {
      const t = e.target;
      if (locOpen && locRef.current && !locRef.current.contains(t)) setLocOpen(false);
      if (notifOpen && notifRef.current && !notifRef.current.contains(t)) setNotifOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [locOpen, notifOpen, onToggleSidebar]);

  const pick = (nav) => {
    onNavigate(nav);
    setQ("");
    setNotifOpen(false);
    setLocOpen(false);
  };

  return (
    <header className={`fixed top-0 right-0 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200/90 z-40 px-3 2xl:px-6 flex items-center justify-between gap-1.5 2xl:gap-4 shadow-[0_2px_12px_rgba(0,0,0,0.04)] transition-all duration-300 ease-in-out ${sidebarCollapsed ? "left-0" : "left-64"}`}>
      {/* Left: Breadcrumbs & Global Command Search */}
      <div className="flex items-center gap-1.5 2xl:gap-4 min-w-0">
        {/* Sidebar Toggle Button */}
        <button
          type="button"
          onClick={onToggleSidebar}
          className="w-9 h-9 rounded-xl hover:bg-slate-100 border border-slate-200 text-slate-600 hover:text-emerald-800 flex items-center justify-center transition-all shadow-xs shrink-0"
          title={sidebarCollapsed ? "Show Sidebar (Ctrl+B)" : "Hide Sidebar (Ctrl+B)"}
          aria-label="Toggle Navigation Sidebar"
        >
          <Icon n={sidebarCollapsed ? "menu" : "menu_open"} c="text-[20px]" />
        </button>

        <div className="flex items-center gap-2.5 shrink-0 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-800 to-teal-950 text-white flex items-center justify-center shadow-xs">
            <Icon n="pets" c="text-[17px] text-emerald-300" />
          </div>
          <div className="flex items-center gap-1.5 leading-tight">
            <button
              type="button"
              onClick={() => pick("Dashboard")}
              className="hidden xl:inline text-xs font-bold text-slate-500 uppercase tracking-wider hover:text-emerald-700 cursor-pointer transition-colors"
            >
              Rescue Operations
            </button>
            <span className="hidden xl:inline text-slate-300 text-sm">/</span>
            <span className="text-[14px] font-extrabold text-slate-900 tracking-tight">
              {active}
            </span>
            <span className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded text-[9.5px] font-mono font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300 tracking-wider uppercase ml-1">
              OPS GRID
            </span>
          </div>
        </div>

        {/* Global Search (Ctrl+K) */}
        {/* Narrower desktop widths keep the sidebar open, so the search box
            must shrink below xl or the right-hand controls get clipped. */}
        <div className="relative w-40 xl:w-72 2xl:w-96" ref={wrapRef}>
          <Icon n="search" c="absolute left-3.5 top-2.5 text-slate-400 text-[18px]" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onFocus={() => { setNotifOpen(false); setLocOpen(false); }}
            className="w-full h-10 pl-10 pr-20 rounded-xl bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200 hover:border-slate-300 focus:border-emerald-600 text-slate-900 placeholder:text-slate-400 text-xs font-medium focus:outline-none focus:ring-4 focus:ring-emerald-500/10 shadow-xs transition-all"
            placeholder="Search cases, animals, locations…"
            type="text"
          />
          <kbd className="absolute right-2.5 top-2 px-2 py-0.5 rounded-md border border-slate-200 text-[10.5px] font-mono font-bold text-slate-500 bg-white shadow-xs select-none">
            Ctrl K
          </kbd>

          {/* Search Dropdown */}
          {results.length > 0 && (
            <div className="absolute left-0 right-0 top-12 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden z-50 divide-y divide-slate-100 animate-in fade-in zoom-in-95 duration-100">
              <div className="px-3.5 py-1.5 bg-slate-50 text-[10.5px] font-mono uppercase font-bold text-slate-400">
                Quick Results ({results.length})
              </div>
              <div className="max-h-80 overflow-y-auto">
                {results.map((r, i) => (
                  <button
                    key={`${r.label}-${i}`}
                    type="button"
                    onClick={() => pick(r.nav)}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-emerald-50/70 transition-colors flex items-center justify-between gap-3 group"
                  >
                    <span className="min-w-0">
                      <span className="block text-xs font-bold text-slate-900 group-hover:text-emerald-800 truncate">
                        {r.label}
                      </span>
                      <span className="block text-[11px] text-slate-500 truncate">
                        {r.meta}
                      </span>
                    </span>
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 shrink-0">
                      <span>{r.nav}</span>
                      <Icon n="north_east" c="text-[13px]" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {q.trim() && results.length === 0 && (
            <div className="absolute left-0 right-0 top-12 bg-white border border-slate-200 rounded-xl shadow-2xl px-4 py-5 text-center text-xs text-slate-500 z-50">
              No matching records found for &ldquo;<span className="font-bold text-slate-800">{q}</span>&rdquo;.
            </div>
          )}
        </div>
      </div>

      {/* Right Controls: Location, Sync, Lang, Notif, Org */}
      <div className="flex items-center gap-1 2xl:gap-3 min-w-0">
        {/* Operating Zone */}
        <div className="relative" ref={locRef}>
          <button
            type="button"
            onClick={() => { setLocOpen(!locOpen); setNotifOpen(false); }}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all shadow-xs ${
              locOpen
                ? "bg-emerald-50 border-emerald-500 text-emerald-900 ring-2 ring-emerald-500/20"
                : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800 hover:border-slate-300"
            }`}
          >
            <Icon n="location_on" c="text-[16px] text-amber-600 shrink-0" />
            <span className="hidden xl:inline max-w-[140px] xl:max-w-[170px] 2xl:max-w-[210px] truncate">{location}</span>
            <Icon n="expand_more" c={`hidden xl:inline text-[15px] text-slate-400 transition-transform ${locOpen ? "rotate-180" : ""}`} />
          </button>

          {locOpen && (
            <div className="absolute right-0 top-11 w-72 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden z-50 py-1.5 animate-in fade-in duration-100">
              <div className="px-3.5 py-1.5 border-b border-slate-100 flex items-center justify-between text-[10.5px] font-mono uppercase font-bold text-slate-400">
                <span>Dispatch Jurisdiction</span>
                <span>Squads</span>
              </div>
              <div className="py-1">
                {zones.map((z) => {
                  const isCurrent = z.name === location;
                  return (
                    <button
                      key={z.name}
                      type="button"
                      onClick={() => {
                        setLocation(z.name);
                        setLocOpen(false);
                        onAction(`Operating zone set to ${z.name}`);
                      }}
                      className={`w-full text-left px-3.5 py-2.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-2 ${
                        isCurrent ? "bg-emerald-50/70 text-emerald-900 font-bold" : "text-slate-800"
                      }`}
                    >
                      <div className="min-w-0 pr-1">
                        <div className="text-xs truncate">{z.name}</div>
                        <div className="text-[10px] text-slate-500 font-normal">{z.status}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10.5px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
                          {z.squads}
                        </span>
                        {isCurrent && <Icon n="check" c="text-[16px] text-emerald-600" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Language Selector */}
        <LanguageSelector variant="desktop" theme="light" quickPillsClassName="hidden 2xl:flex" />

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
              notifOpen
                ? "bg-slate-100 text-slate-900"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            }`}
            aria-label="Notifications"
            onClick={() => { setNotifOpen(!notifOpen); setLocOpen(false); }}
          >
            <Icon n="notifications" c="text-[20px]" />
            {unread > 0 && (
              <span className="absolute top-0 right-0 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] flex items-center justify-center font-extrabold shadow-xs ring-2 ring-white">
                {unread}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-11 w-80 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden z-50 animate-in fade-in duration-100">
              <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold text-slate-900">Notifications</span>
                  {unread > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                      {unread} new
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setUnread(0)}
                    className="text-[11px] text-emerald-700 font-bold hover:underline"
                  >
                    Mark all read
                  </button>
                  <span className="w-px h-3 bg-slate-200" />
                  <button
                    type="button"
                    onClick={() => { setUnread(0); setCleared(true); onAction("Notifications cleared"); }}
                    className="text-[11px] text-slate-500 font-medium hover:text-slate-800 hover:underline"
                  >
                    Clear all
                  </button>
                </div>
              </div>
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {cleared && (
                  <div className="px-4 py-8 text-center text-xs text-slate-400">
                    <Icon n="notifications_off" c="block text-[28px] mb-1.5 text-slate-300 mx-auto" />
                    All caught up. No pending dispatch alerts.
                  </div>
                )}
                {!cleared && notifications.map(([icon, tone, title, meta]) => (
                  <button
                    key={title}
                    type="button"
                    onClick={() => {
                      setUnread((u) => Math.max(0, u - 1));
                      pick(icon === "emergency" ? "Incoming Cases" : icon === "local_shipping" ? "Live Map" : icon === "warning" ? "Activity Log" : "Veterinary Support");
                    }}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 transition-colors flex items-start gap-3 group"
                  >
                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 shadow-xs ${toneMap[tone] || "bg-slate-100 text-slate-700"}`}>
                      <Icon n={icon} c="text-[15px]" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-bold text-slate-900 group-hover:text-emerald-800 leading-snug">
                        {title}
                      </span>
                      <span className="block text-[11px] text-slate-500 mt-0.5">
                        {meta}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => pick("Activity Log")}
                className="w-full px-3 py-2 border-t border-slate-100 text-xs font-bold text-emerald-800 hover:bg-slate-50 transition-colors text-center"
              >
                View full activity log →
              </button>
            </div>
          )}
        </div>

        {/* Divider */}
        <div className="hidden 2xl:block h-7 w-px bg-slate-200" />

        {/* NGO Control Room User Profile Card */}
        <button
          type="button"
          className="flex items-center gap-3 pl-1 pr-2 py-1 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-200 transition-all cursor-pointer select-none group"
          onClick={() => pick("Settings")}
          title="NGO Operations Profile & Control Settings"
          aria-label="Open profile and settings"
        >
          <div className="text-right leading-tight hidden 2xl:block">
            <div className="flex items-center justify-end gap-1.5">
              <span className="font-display font-bold text-[13px] text-slate-900 tracking-tight group-hover:text-emerald-800 transition-colors">
                {orgName}
              </span>
              <span className="px-1.5 py-0.5 text-[8.5px] font-extrabold rounded bg-emerald-100 text-emerald-800 border border-emerald-300 uppercase tracking-wider">
                Accredited
              </span>
            </div>
            <div className="flex items-center justify-end gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
              <span className="text-[10.5px] font-semibold text-emerald-700 font-mono">
                Org Active • Squad-04
              </span>
            </div>
          </div>
          <div className="relative flex items-center justify-center shrink-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-800 via-teal-900 to-emerald-950 text-white font-bold text-xs flex items-center justify-center shadow-xs border border-emerald-700/30 group-hover:scale-105 transition-transform">
              <Icon n="shield" c="text-[18px] text-emerald-300" />
            </div>
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
          </div>
        </button>

      </div>
    </header>
  );
}

function MapPanel({ onAction = () => {} }) {
  const mapRef = useRef(null);
  const fullscreen = () => {
    const el = mapRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else el.requestFullscreen?.();
    onAction("Map fullscreen toggled");
  };
  return (
    <Card className="lg:col-span-7 flex flex-col overflow-hidden">
      <div className="p-space-md flex flex-wrap items-center justify-between gap-space-sm border-b border-surface-container-highest">
        <div className="flex items-center gap-2">
          <span className="font-title text-[15px] leading-6 text-on-surface font-semibold tracking-[-0.01em]">Live Rescue Operations</span>
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-primary-container text-primary font-label-sm text-label-sm font-semibold"><span className="w-2 h-2 rounded-full bg-primary animate-ping" /><span>{activeMissions.length} Active Missions</span></div>
        </div>
        <div className="flex items-center gap-1 bg-surface-container-low p-1 rounded-lg">
          <button onClick={() => onAction("Map layers panel opened")} className="px-2.5 py-1 text-label font-body-medium rounded bg-surface-bright text-on-surface shadow-xs" type="button">Layers</button>
          <button onClick={() => onAction("Filter applied — showing all case types")} className="px-2.5 py-1 text-label font-body-medium rounded hover:bg-surface-bright/70 text-on-surface-variant" type="button">Filter (All)</button>
          <button onClick={() => onAction("Map re-centred on current field location")} className="px-2.5 py-1 text-label font-body-medium rounded hover:bg-surface-bright/70 text-on-surface-variant" type="button">Current Location</button>
          <button onClick={fullscreen} aria-label="Toggle Fullscreen" className="p-1 rounded hover:bg-surface-bright/70 text-on-surface-variant" type="button"><Icon n="fullscreen" c="text-[18px]" /></button>
        </div>
      </div>
      <div ref={mapRef} className="relative w-full flex-1 min-h-[660px] lg:min-h-[560px] bg-[#E5ECE7] overflow-hidden select-none">
        <iframe
          title="Kolkata Rescue Map"
          src="https://www.openstreetmap.org/export/embed.html?bbox=88.25%2C22.45%2C88.55%2C22.75&layer=mapnik&marker=22.5726%2C88.3639"
          className="absolute inset-0 w-full h-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
        <div className="absolute inset-0 z-10 pointer-events-none">
          {mapPins.map(([pos, cls, text, icon]) => (
            <div key={text} className={`absolute px-2 py-1 rounded shadow-md font-label-sm text-[10px] font-bold ${pos} ${cls}`}>{icon}<span className="ml-1">{text}</span></div>
          ))}
        </div>
        <div className="absolute bottom-2.5 right-2.5 flex flex-col items-end gap-1.5 z-10 pointer-events-none">
          <div className="px-2 py-1 rounded bg-surface-bright/90 shadow-sm flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" /><span className="font-label-sm text-label-sm text-on-surface font-semibold tracking-wider">GRID: KOL-N-12</span></div>
          <div className="w-7 h-7 rounded bg-surface-bright/90 text-on-surface-variant flex items-center justify-center shadow-sm"><span className="font-label-sm text-[10px] font-bold">N ↑</span></div>
        </div>
      </div>
      <div className="px-space-md py-2.5 bg-surface-container-low flex flex-wrap items-center justify-between text-label font-label text-on-surface-variant border-t border-surface-container-highest">
        <div className="flex flex-wrap items-center gap-4">
          {legend.map(([k, c, t]) => (
            <div key={t} className="flex items-center gap-1.5">{k === "dot" ? <span className={`w-2.5 h-2.5 ${c}`} /> : <Icon n={k} c={`text-[14px] ${c}`} />}<span>{t}</span></div>
          ))}
        </div>
        <div className="font-label-sm text-[11px] font-medium">GPS Telemetry Refresh: <span className="text-primary font-bold">15s</span></div>
      </div>
    </Card>
  );
}

function PriorityPanel({ onAction = () => {} }) {
  const [selectedId, setSelectedId] = useState(priority[0][0]);
  const selected = priority.find((r) => r[0] === selectedId) || priority[0];
  const [id, pri, dist, desc, status, statusCls, btn] = selected;
  const detail = priorityDetails[id] || priorityDetails[priority[0][0]];
  const urgentCount = priority.filter((r) => r[1] === "URGENT" || r[1] === "EMERGENCY").length;
  return (
    <Card className="lg:col-span-5 flex flex-col divide-y divide-surface-container-highest">
      <div className="p-space-md flex items-center justify-between">
        <div className="flex items-center gap-2"><h2 className="font-title text-[15px] leading-6 text-on-surface font-semibold tracking-[-0.01em]">Priority Cases</h2><span className="px-2 py-0.5 rounded-full bg-error text-on-error font-label-sm text-label-sm font-semibold">{urgentCount} Urgent</span></div>
        <span className="font-label text-label text-on-surface-variant">Action Required</span>
      </div>
      <div className="divide-y divide-surface-container-highest">
        {priority.map(([cid, cpri, cdist, cdesc, cstatus, cstatusCls, cbtn]) => {
          const isSel = cid === selectedId;
          return (
            <div key={cid} className={`p-3 flex items-center justify-between transition-colors ${isSel ? "bg-primary-container/40 hover:bg-primary-container/60" : "hover:bg-surface-container-low"}`}>
              <button type="button" onClick={() => setSelectedId(cid)} aria-pressed={isSel} className="min-w-0 space-y-0.5 text-left">
                <div className="flex items-center gap-2"><span className={`font-label text-label font-bold ${isSel ? "text-primary" : "text-on-surface"}`}>{cid}</span><span className={`px-1.5 rounded font-label-sm text-[10px] font-bold ${PRI[cpri]}`}>{cpri}</span><span className="font-label-sm text-[11px] text-on-surface-variant">{cdist}</span></div>
                <p className="font-body-medium text-body-medium text-on-surface truncate">{cdesc}</p>
                <p className={`font-label-sm text-label-sm font-medium ${cstatusCls}`}>{cstatus}</p>
              </button>
              <button type="button" onClick={() => onAction(`${cbtn} — ${cid}`)} className={`shrink-0 px-2.5 py-1 rounded font-label-sm text-label-sm ${isSel ? "bg-primary text-on-primary font-medium hover:bg-on-primary-fixed-variant" : "bg-surface-container-high text-on-surface hover:bg-surface-container-highest"} transition-colors`}>{cbtn}</button>
            </div>
          );
        })}
      </div>
      <div className="p-space-md bg-surface-container-low space-y-space-md">
        <div>
          <div className="flex items-center gap-2"><span className="font-title-sm text-title-sm font-bold text-on-surface">Operation {detail.op}</span><span className="px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed font-label-sm text-label-sm font-bold">{detail.status}</span></div>
          <p className="font-label text-label text-on-surface-variant">Linked Case ID: #{id} • {dist}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 text-label font-label bg-surface-bright p-3 rounded-lg shadow-xs">
          {detail.specs.map(([k, v, wide]) => <div key={k} className={wide ? "col-span-2" : ""}><span className="text-on-surface-variant block font-normal">{k}</span><span className="text-on-surface font-medium block">{v}</span></div>)}
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {controls.map(([ic, l, c]) => <button key={l} type="button" onClick={() => onAction(`${l} opened for ${detail.op}`)} className="py-1.5 px-2 rounded bg-surface-bright hover:bg-surface-container-high text-on-surface font-label-sm text-[11px] font-medium flex items-center justify-center gap-1 shadow-xs"><Icon n={ic} c={`text-[15px] ${c}`} /><span>{l}</span></button>)}
        </div>
        <div className="space-y-2 pt-1">
          <span className="font-label text-label font-bold text-on-surface uppercase tracking-wider block">Operational Timeline</span>
          <div className="relative pl-5 space-y-3.5 before:content-[''] before:absolute before:left-2 before:top-1.5 before:bottom-1.5 before:w-0.5 before:bg-outline">
            {detail.timeline.map(([t, time, sub, dot, hot]) => (
              <div key={t} className="relative text-label font-label">
                {hot && <span className="absolute -left-5 top-1 w-2.5 h-2.5 rounded-full bg-error animate-ping" />}
                <span className={`absolute -left-5 top-1 w-2.5 h-2.5 rounded-full ${dot} ${hot ? "" : "ring-2 ring-surface-container-low"}`} />
                <div className="flex items-center justify-between"><strong className={`font-body-medium ${hot ? "text-error" : "text-on-surface"}`}>{t}</strong><span className={`font-label-sm text-label-sm ${hot ? "text-error font-bold" : "text-on-surface-variant"}`}>{time}</span></div>
                {sub && <p className="text-on-surface-variant font-label-sm text-label-sm">{sub}</p>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}

function IncomingTable({ onViewAll = () => {}, onAction = () => {}, extraCases = [], assignedIds = [], onAssign }) {
  const [tab, setTab] = useState("All");
  const allCases = [...extraCases, ...incoming];
  const rows = allCases.filter((r) => !filterKey[tab] || r[7] === filterKey[tab]);
  const tabs = Object.keys(filterKey).map((k) => `${k} (${filterKey[k] ? allCases.filter((r) => r[7] === filterKey[k]).length : allCases.length})`);
  const unassigned = allCases.filter((r) => r[8] === "New").length;
  const td = "py-3 px-4";
  return (
    <Card className="overflow-hidden">
      <div className="p-space-md border-b border-surface-container-highest flex flex-wrap items-center justify-between gap-space-sm">
        <div className="flex items-center gap-3"><h2 className="font-title text-[15px] leading-6 text-on-surface font-semibold tracking-[-0.01em]">Incoming Rescue Requests</h2><span className="px-2.5 py-0.5 rounded-full bg-tertiary-container text-on-tertiary-container font-label-sm text-label-sm font-bold">{unassigned} Unassigned</span></div>
        <div className="flex items-center gap-space-sm"><Tabs items={tabs} active={`${tab} (${rows.length})`} onPick={(l) => setTab(l.replace(/ \(\d+\)$/, ""))} /><button className="text-primary font-body-medium text-body-medium hover:underline" type="button" onClick={onViewAll}>View All Incoming →</button></div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <Th list={["Case ID", "Reported", "Animal / Species", "Condition / Pathology", "Location", "Dist.", "Priority", "Status", "Action"]} />
          <tbody className="divide-y divide-surface-container-highest font-body text-body">
            {rows.map(([id, ago, sp, sub, cond, loc, dist, pri, status, btn, btnCls, red]) => (
              <tr key={id} className="hover:bg-surface-container-low transition-colors">
                <td className={`${td} font-body-medium text-body-medium text-on-surface font-semibold`}>{id}</td>
                <td className={`${td} text-on-surface-variant font-label text-label`}>{ago}</td>
                <td className={td}><span className="font-body-medium text-body-medium text-on-surface">{sp}</span><span className="block text-on-surface-variant font-label-sm text-label-sm">{sub}</span></td>
                <td className={`${td} ${red ? "text-error font-medium" : "text-on-surface"}`}>{cond}</td>
                <td className={`${td} text-on-surface`}>{loc}</td>
                <td className={`${td} text-on-surface-variant font-label text-label`}>{dist}</td>
                <td className={td}><span className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-bold ${PRI[pri]}`}>{pri}</span></td>
                <td className={td}><span className={`px-2 py-0.5 rounded font-label-sm text-label-sm ${assignedIds.includes(id) || status === "Assigned" || status === "En Route" ? ST.en : "bg-surface-container-high text-on-surface"}`}>{assignedIds.includes(id) ? "Assigned" : status}</span></td>
                <td className={`${td} text-right`}><button type="button" disabled={assignedIds.includes(id)} onClick={() => (onAssign ? onAssign(id) : onAction(`${btn} — ${id}`))} className={`px-3 py-1 rounded font-body-medium text-body-medium transition-colors disabled:opacity-60 ${btnCls}`}>{assignedIds.includes(id) ? "Assigned" : btn}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Logistics({ onAction = () => {} }) {
  const td = "py-2.5 px-3";
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-space-lg">
      <Card className="overflow-hidden flex flex-col">
        <CardHead title="Field Team Status" badge={`${teams.filter((t) => t[3] !== "Available").length} of ${teams.length} On Duty`} badgeCls="bg-primary-container text-primary" right="Live Dispatch" />
        <div className="overflow-x-auto flex-1"><table className="w-full text-left border-collapse">
          <Th p="py-2.5 px-3" list={["Lead Responder", "Area", "Status", "Vehicle", "Updated", "Comms"]} />
          <tbody className="divide-y divide-surface-container-highest font-body text-body">
            {teams.map(([n, role, area, st, stCls, veh, upd, btn, btnCls]) => (
              <tr key={n}>
                <td className={td}><span className="font-body-medium text-body-medium text-on-surface">{n}</span><span className="block text-on-surface-variant font-label-sm text-label-sm">{role}</span></td>
                <td className={`${td} text-on-surface`}>{area}</td>
                <td className={td}><span className={`px-2 py-0.5 rounded font-label-sm text-[11px] font-bold ${stCls}`}>{st}</span></td>
                <td className={`${td} text-on-surface-variant font-label text-label`}>{veh}</td>
                <td className={`${td} text-on-surface-variant font-label text-label`}>{upd}</td>
                <td className={`${td} text-right`}><button type="button" onClick={() => onAction(`${btn} — ${n}`)} className={`px-2.5 py-1 rounded font-label-sm text-label-sm ${btnCls}`}>{btn}</button></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </Card>
      <Card className="overflow-hidden flex flex-col">
        <CardHead title="Active Rescue Operations" badge={`${ops.filter((o) => o[4] !== "Completed").length} In Progress`} badgeCls="bg-secondary-fixed text-on-secondary-fixed" right="Live Stage Tracking" />
        <div className="overflow-x-auto flex-1"><table className="w-full text-left border-collapse">
          <Th p="py-2.5 px-3" list={["Operation", "Species", "Location", "Stage", "Status", "Elapsed"]} />
          <tbody className="divide-y divide-surface-container-highest font-body text-body">
            {ops.map(([id, sp, loc, stage, st, stCls, el, hot]) => (
              <tr key={id}>
                <td className={`${td} font-body-medium text-body-medium font-semibold ${hot ? "text-primary" : "text-on-surface"}`}>{id}</td>
                <td className={`${td} text-on-surface`}>{sp}</td><td className={`${td} text-on-surface`}>{loc}</td>
                <td className={`${td} text-on-surface font-medium`}>{stage}</td>
                <td className={td}><span className={`px-2 py-0.5 rounded font-label-sm text-[11px] font-bold ${stCls}`}>{st}</span></td>
                <td className={`${td} text-right text-on-surface-variant font-label text-label`}>{el}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </Card>
    </div>
  );
}

function Services({ onAction = () => {} }) {
  const Head = ({ icon, iconCls, title, right, rightCls }) => (
    <div className="flex items-center justify-between pb-space-sm border-b border-surface-container-highest">
      <div className="flex items-center gap-2"><Icon n={icon} c={`${iconCls} text-[20px]`} /><h3 className="font-title-sm text-title-sm text-on-surface font-semibold">{title}</h3></div>
      <span className={`font-label-sm text-label-sm font-bold ${rightCls}`}>{right}</span>
    </div>
  );
  const Foot = ({ children }) => <div className="pt-2 text-right"><button onClick={() => onAction(`${children}`)} className="text-primary font-label-sm text-label-sm font-semibold hover:underline" type="button">{children}</button></div>;
  const box = "p-space-md flex flex-col justify-between space-y-space-md";
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-space-lg">
      <Card className={box}><div>
        <Head icon="medical_services" iconCls="text-primary" title="Veterinary Support" right="3 Facilities Active" rightCls="text-primary" />
        <div className="divide-y divide-surface-container-highest">
          {vets.map(([n, sub, aria, phone]) => (
            <div key={n} className="py-2.5 flex items-center justify-between">
              <div className="min-w-0"><h4 className="font-body-medium text-body-medium text-on-surface truncate">{n}</h4><p className="font-label-sm text-label-sm text-on-surface-variant">{sub}</p></div>
              <div className="flex items-center gap-1 shrink-0"><a aria-label={`Call ${aria}`} href={`tel:${phone}`} className="p-1 rounded hover:bg-surface-container-low text-primary" ><Icon n="call" c="text-[18px]" /></a><button onClick={() => onAction(`Referral created for ${n}`)} className="px-2 py-0.5 rounded bg-surface-container-high text-on-surface font-label-sm text-label-sm hover:bg-surface-container-highest" type="button">Refer</button></div>
            </div>
          ))}
        </div></div><Foot>Hospital Directory & Shifts →</Foot></Card>

      <Card className={box}><div>
        <Head icon="roofing" iconCls="text-tertiary" title="Shelter & Foster Hubs" right="Total Cap: 215" rightCls="text-on-surface-variant" />
        <div className="divide-y divide-surface-container-highest">
          {shelters.map(([n, cap, pct, bar, sub]) => (
            <div key={n} className="py-2.5 space-y-1.5">
              <div className="flex justify-between items-center text-label font-label"><span className="font-medium text-on-surface">{n}</span><span className="text-on-surface-variant font-bold">{cap}</span></div>
              <div className="w-full bg-surface-container-high h-2 rounded-full overflow-hidden"><div className={`${bar} h-full rounded-full`} style={{ width: `${pct}%` }} /></div>
              <span className="font-label-sm text-[11px] text-on-surface-variant block">{sub}</span>
            </div>
          ))}
        </div></div><Foot>Shelter Intakes & Quarantine →</Foot></Card>

      <Card className={box}><div>
        <Head icon="local_shipping" iconCls="text-secondary" title="Transport Fleet Status" right="4 Active Units" rightCls="text-secondary" />
        <div className="divide-y divide-surface-container-highest">
          {fleet.map(([id, type, sub, st, stCls]) => (
            <div key={id} className="py-2 flex items-center justify-between">
              <div className="min-w-0"><div className="flex items-center gap-1.5"><h4 className="font-body-medium text-body-medium text-on-surface">{id}</h4><span className="text-on-surface-variant font-label-sm text-[10px]">{type}</span></div><p className="font-label-sm text-label-sm text-on-surface-variant">{sub}</p></div>
              <span className={`px-2 py-0.5 rounded font-label-sm text-[10px] font-bold ${stCls}`}>{st}</span>
            </div>
          ))}
        </div></div><Foot>Fleet Fuel & Telematics →</Foot></Card>
    </div>
  );
}

function Ledger() {
  const periods = { Today: 0, "7 Days": 7, "30 Days": 30 };
  const [tab, setTab] = useState("Today");
  const rows = ledger.filter((r) => r[7] <= periods[tab]);
  const tabLabels = Object.keys(periods).map((p) => `${p} (${ledger.filter((r) => r[7] <= periods[p]).length})`);
  const td = "py-3 px-4";
  return (
    <Card className="overflow-hidden">
      <div className="p-space-md border-b border-surface-container-highest flex flex-wrap items-center justify-between gap-space-sm">
        <div className="flex items-center gap-3"><h2 className="font-title text-[15px] leading-6 text-on-surface font-semibold tracking-[-0.01em]">Finalized Rescue Ledger & Reports</h2><span className="font-label-sm text-label-sm text-on-surface-variant">Official NGO Action Records</span></div>
        <Tabs items={tabLabels} active={`${tab} (${rows.length})`} onPick={(label) => setTab(label.replace(/ \(\d+\)$/, ""))} />
      </div>
      <div className="overflow-x-auto"><table className="w-full text-left border-collapse">
        <Th list={["Report ID", "Operation ID", "Species", "Location", "Clinical Outcome & Resolution", "Disposition", "Action"]} />
        <tbody className="divide-y divide-surface-container-highest font-body text-body">
          {rows.map(([id, op, sp, loc, out, disp, dispCls]) => (
            <tr key={id} className="hover:bg-surface-container-low transition-colors">
              <td className={`${td} font-body-medium text-body-medium text-on-surface`}>{id}</td>
              <td className={`${td} font-body-medium text-body-medium text-primary`}>{op}</td>
              <td className={`${td} text-on-surface`}>{sp}</td><td className={`${td} text-on-surface`}>{loc}</td><td className={`${td} text-on-surface`}>{out}</td>
              <td className={td}><span className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-bold ${dispCls}`}>{disp}</span></td>
              <td className={td}><button type="button" className="px-2.5 py-1 rounded bg-surface-container-high text-on-surface hover:bg-surface-container-highest font-label-sm text-label-sm flex items-center gap-1 ml-auto" onClick={() => downloadReportPdf([id, op, sp, loc, out, disp])}><Icon n="picture_as_pdf" c="text-[14px]" /><span>Download PDF</span></button></td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </Card>
  );
}

/* ======================= redesigned NGO sections ======================= */
const toneMap = {
  primary: "bg-primary-container text-primary",
  secondary: "bg-secondary-container text-secondary",
  tertiary: "bg-tertiary-container text-on-tertiary-container",
  error: "bg-error-container text-on-error-container",
  neutral: "bg-surface-container-high text-on-surface-variant",
};
const toneDot = {
  primary: "bg-primary",
  secondary: "bg-secondary",
  tertiary: "bg-tertiary",
  error: "bg-error",
  neutral: "bg-outline",
};

function downloadCsv(filename, rows) {
  const csv = rows
    .map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Minimal dependency-free PDF writer for a single-page rescue report.
function downloadReportPdf(rep) {
  const [id, op, sp, loc, out, disp] = rep;
  const clean = (s) => String(s ?? "").replace(/[^\x20-\x7E]/g, "?");
  const esc = (s) => clean(s).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const lines = [
    "PashuSahay - Finalized Rescue Report",
    "",
    `Report ID: ${id}`,
    `Operation: ${op}`,
    `Species: ${sp}`,
    `Location: ${loc}`,
    `Clinical Outcome: ${out}`,
    `Disposition: ${disp}`,
  ];
  const content = lines.map((line, i) => `BT /F1 11 Tf 50 ${800 - i * 22} Td (${esc(line)}) Tj ET`).join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objs.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((o) => { pdf += `${String(o).padStart(10, "0")} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  const blob = new Blob([pdf], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${clean(id) || "rescue-report"}.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Chips({ items, active, onPick }) {
  return (
    <div className="flex flex-wrap items-center gap-1 bg-surface-container-low p-1 rounded-lg">
      {items.map(([label, value]) => (
        <button
          key={value}
          type="button"
          onClick={() => onPick(value)}
          className={`px-3 py-1 rounded font-label-sm text-label-sm transition-colors ${
            active === value
              ? "bg-surface-bright text-on-surface font-semibold shadow-xs"
              : "text-on-surface-variant hover:bg-surface-bright/60 font-medium"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function SectionHeader({ title, subtitle, badge, onExport, exportLabel = "Export CSV", onNew, newLabel = "New Entry", newIcon = "add_circle" }) {
  return (
    <section className="flex flex-col md:flex-row md:items-end justify-between gap-space-md pb-space-md border-b border-surface-container-highest">
      <div className="space-y-1.5 min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-headline text-[26px] md:text-[28px] leading-[1.15] text-on-surface font-semibold tracking-[-0.025em]">{title}</h1>
          {badge && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-primary/20 bg-primary-container/80 text-primary font-label text-[10px] leading-none font-bold uppercase tracking-[0.09em]">
              <span className="w-1.5 h-1.5 rounded-full bg-primary" />
              {badge}
            </span>
          )}
        </div>
        <p className="font-body text-[13px] leading-relaxed text-on-surface-variant max-w-2xl">{subtitle}</p>
      </div>
      <div className="flex items-center gap-space-sm shrink-0">
        {onExport && (
          <button
            type="button"
            onClick={onExport}
            className="flex items-center gap-2 h-10 px-3.5 rounded-lg border border-outline bg-surface-bright text-on-surface font-body-medium text-[13px] hover:bg-surface-container-low hover:border-outline-variant transition-colors"
          >
            <Icon n="download" c="text-[17px] text-on-surface-variant" />
            <span>{exportLabel}</span>
          </button>
        )}
        {onNew && (
          <button
            type="button"
            onClick={onNew}
            className="flex items-center gap-2 h-10 px-3.5 rounded-lg bg-primary text-on-primary font-body-medium text-[13px] hover:bg-on-primary-fixed-variant transition-colors shadow-sm"
          >
            <Icon n={newIcon} c="text-[17px]" />
            <span>{newLabel}</span>
          </button>
        )}
      </div>
    </section>
  );
}

function StatRow({ items }) {
  return (
    <Card>
      <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-surface-container-highest">
        {items.map(([label, value, hint, tone]) => (
          <div key={label} className="p-space-md flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <p className="font-label text-[10px] leading-none text-on-surface-variant uppercase tracking-[0.14em] font-bold">{label}</p>
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${toneDot[tone] || toneDot.neutral}`} />
            </div>
            <p className="font-display text-[30px] leading-none text-on-surface font-semibold tracking-[-0.03em] tabular-nums">{value}</p>
            <p className="flex items-center gap-1.5 font-label text-[11px] leading-tight text-on-surface-variant">
              <span className={`w-1 h-1 rounded-full shrink-0 ${toneDot[tone] || toneDot.neutral}`} />
              <span className="truncate">{hint}</span>
            </p>
          </div>
        ))}
      </div>
    </Card>
  );
}

function Panel({ title, subtitle, badge, badgeCls, right, children, className = "" }) {
  return (
    <Card className={`overflow-hidden ${className}`}>
      <div className="px-space-md py-3.5 border-b border-surface-container-highest flex flex-wrap items-center justify-between gap-space-sm">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-title text-[15px] leading-6 text-on-surface font-semibold tracking-[-0.01em]">{title}</h2>
            {badge && <span className={`inline-flex items-center px-2 py-0.5 rounded font-label text-[10px] leading-none font-bold uppercase tracking-[0.08em] ${badgeCls || "bg-primary-container text-primary"}`}>{badge}</span>}
          </div>
          {subtitle && <p className="font-label text-[11px] leading-4 text-on-surface-variant mt-1">{subtitle}</p>}
        </div>
        {right}
      </div>
      {children}
    </Card>
  );
}

const STAGE_LABELS = ["Reported", "Triaged", "Assigned", "En Route", "On Site", "Secured"];

const activeMissions = [
  { id: "RO-2026-00482", caseId: "PS-2026-01482", animal: "Canine (Indie Dog)", location: "Shyambazar 5-Point, Ward 12", team: "Field Unit 04", lead: "Arjun Mukherjee", vehicle: "AMB-03", stage: 5, elapsed: "34m", priority: "URGENT", next: "Transit to Belgachia State Polyclinic", tone: "secondary" },
  { id: "RO-2026-00481", caseId: "PS-2026-01479", animal: "Bovine (Gir Cow)", location: "Howrah Foreshore Downer", team: "Heavy Bovine Squad", lead: "Subhashish Roy", vehicle: "Van 01", stage: 3, elapsed: "20m", priority: "EMERGENCY", next: "On-site stabilisation & hoist load", tone: "error" },
  { id: "RO-2026-00478", caseId: "PS-2026-01488", animal: "Caprine (Bengal Goat)", location: "Rajarhat Main Road", team: "Bike Squad 02", lead: "Priya Mondal", vehicle: "Bike 02", stage: 4, elapsed: "1h 05m", priority: "URGENT", next: "Veterinary transfer to Belgachia", tone: "tertiary" },
  { id: "RO-2026-00475", caseId: "PS-2026-01486", animal: "Avian (Black Kite)", location: "Salt Lake Sector 1", team: "Avian Unit", lead: "Priya Mondal", vehicle: "Bike 02", stage: 5, elapsed: "48m", priority: "NORMAL", next: "Aviary admission & recovery watch", tone: "primary" },
];

const caseArchive = [
  ["PS-2026-01470", "Canine (Indie)", "Maniktala Crossing", "Fractured carpals set in fibreglass cast", "Hospitalized", "11 Nov 2026", "secondary"],
  ["PS-2026-01468", "Avian (Black Kite)", "Sector V Tech Zone", "Manja thread removed; electrolytes given", "Sheltered", "11 Nov 2026", "tertiary"],
  ["PS-2026-01461", "Caprine (Local Goat)", "Rajarhat Main Road", "Laceration cleansed and dressed", "Reunited", "10 Nov 2026", "primary"],
  ["PS-2026-01455", "Feline (Domestic Cat)", "CIT Road, Beleghata", "Rescued from storm shaft; dehydrated", "Rehomed", "10 Nov 2026", "primary"],
  ["PS-2026-01448", "Bovine (Working Bullock)", "VIP Road Incline", "Traffic collision; orthopaedic review", "Hospitalized", "09 Nov 2026", "secondary"],
  ["PS-2026-01440", "Canine (Puppy Litter)", "Baghbazar Platform", "Neonatal hypothermia protocol", "Sheltered", "09 Nov 2026", "tertiary"],
];

const fieldRoster = [
  { name: "Arjun Mukherjee", role: "Lead Para-Vet", area: "Shyambazar", status: "En Route", tone: "secondary", vehicle: "AMB-03", phone: "+91 98301 11042", shift: "06:00 – 14:00", cases: 34 },
  { name: "Rajesh Karmakar", role: "Restraint Specialist", area: "Kestopur", status: "At Location", tone: "tertiary", vehicle: "Van 01", phone: "+91 98301 11043", shift: "06:00 – 14:00", cases: 29 },
  { name: "Priya Mondal", role: "Avian Specialist", area: "Salt Lake Base", status: "Available", tone: "primary", vehicle: "Bike 02", phone: "+91 98301 11044", shift: "08:00 – 16:00", cases: 22 },
  { name: "Subhashish Roy", role: "Bovine Operator", area: "Central Depot", status: "Available", tone: "primary", vehicle: "Hydraulic 01", phone: "+91 98301 11045", shift: "08:00 – 16:00", cases: 27 },
  { name: "Suniti Sen", role: "Chief Surgeon", area: "Belgachia OT", status: "On Duty", tone: "primary", vehicle: "—", phone: "+91 98301 11046", shift: "09:00 – 18:00", cases: 41 },
  { name: "Rohan Banerjee", role: "Shelter Ward Lead", area: "Central Shelter", status: "Available", tone: "primary", vehicle: "—", phone: "+91 98301 11047", shift: "07:00 – 15:00", cases: 18 },
];

const fleetDetail = [
  { id: "AMB-03", type: "Trauma Ambulance", driver: "Tapan Ghosh", zone: "Sector 2 • En Route", status: "On Mission", tone: "secondary", fuel: 72, odo: "48,210 km", next: "Service due in 1,200 km" },
  { id: "AMB-01", type: "Rapid Ambulance", driver: "Tapan Pal", zone: "Central Base", status: "Ready", tone: "primary", fuel: 94, odo: "31,880 km", next: "Service due in 4,100 km" },
  { id: "Van 01", type: "Heavy Hydraulic", driver: "Subhashish Roy", zone: "Kestopur • On Scene", status: "At Location", tone: "tertiary", fuel: 48, odo: "62,540 km", next: "Hydraulic check in 300 km" },
  { id: "Bike 02", type: "Rapid Para-Vet", driver: "Priya Mondal", zone: "Salt Lake Base", status: "Ready", tone: "primary", fuel: 88, odo: "12,430 km", next: "Service due in 2,600 km" },
  { id: "Hydraulic 01", type: "Bovine Recovery", driver: "Ramesh Das", zone: "Workshop • Maintenance", status: "Maintenance", tone: "error", fuel: 35, odo: "74,120 km", next: "Hoist repair — ETA 4h" },
];

const animalRegistry = [
  ["AN-2026-0412", "Indie Dog", "Male", "Adult • ~18kg", "In Treatment", "Belgachia Polyclinic", "11 Nov 2026", "secondary"],
  ["AN-2026-0411", "Gir Cow", "Female", "Adult • ~380kg", "In Transit", "Bovine Squad 01", "11 Nov 2026", "tertiary"],
  ["AN-2026-0409", "Black Kite", "Unknown", "Juvenile • ~600g", "Sheltered", "Avian Recovery Aviary", "11 Nov 2026", "primary"],
  ["AN-2026-0402", "Bengal Goat", "Female", "Adult • ~24kg", "In Treatment", "Belgachia Polyclinic", "10 Nov 2026", "secondary"],
  ["AN-2026-0398", "Domestic Cat", "Female", "Adult • ~3.2kg", "Rehomed", "Foster Network", "10 Nov 2026", "primary"],
  ["AN-2026-0391", "Indie Dog", "Male", "Senior • ~21kg", "Sheltered", "PashuSahay Central Shelter", "09 Nov 2026", "primary"],
];

const transportJobs = [
  ["TR-2026-0182", "PS-2026-01482", "Canine • Trauma", "Shyambazar → Belgachia Polyclinic", "AMB-03", "En Route", "secondary", "ETA 8 min"],
  ["TR-2026-0181", "PS-2026-01479", "Bovine • Downer", "Howrah Foreshore → Central Shelter", "Van 01", "Loading", "tertiary", "Hoist engaged"],
  ["TR-2026-0179", "PS-2026-01488", "Caprine • Wound", "Rajarhat → Belgachia Polyclinic", "Bike 02", "In Transit", "secondary", "ETA 12 min"],
  ["TR-2026-0176", "PS-2026-01486", "Avian • Wing", "Salt Lake → Avian Aviary", "AMB-01", "Completed", "primary", "Delivered 10:40"],
];

const activityFeed = [
  ["emergency", "error", "Case PS-2026-01482 escalated to CRITICAL", "Triage Desk • Suniti Sen", "2 minutes ago"],
  ["local_shipping", "secondary", "AMB-03 departed Central Base for Shyambazar", "Dispatch • Auto-assign", "6 minutes ago"],
  ["person_add", "primary", "Arjun Mukherjee assigned to Field Unit 04", "Coordinator • R. Banerjee", "9 minutes ago"],
  ["medical_services", "tertiary", "Belgachia Polyclinic confirmed ICU bed reservation", "Partner Hospital", "14 minutes ago"],
  ["home_work", "primary", "Central Shelter admitted 3 animals from Ward 12", "Shelter Ward • R. Banerjee", "22 minutes ago"],
  ["sync", "neutral", "Offline queue synced — 14 cached operations pushed", "Telemetry Gateway", "31 minutes ago"],
  ["assessment", "primary", "Rescue report REP-2026-0941 filed and signed", "Field Unit 04", "48 minutes ago"],
  ["warning", "tertiary", "Limited connectivity detected in Rajarhat corridor", "Network Monitor", "1 hour ago"],
];

const helpTopics = [
  ["menu_book", "Standard Operating Procedures", "Rescue dispatch, triage and transport protocols", "primary"],
  ["gavel", "Compliance & Legal", "ABC rules, cruelty case filing and documentation", "secondary"],
  ["support_agent", "Contact Control Room", "24×7 coordinator line and escalation matrix", "tertiary"],
  ["school", "Field Training", "Para-vet certification and refresher modules", "primary"],
];

const faqList = [
  ["How do I assign a rescue team to a new case?", "Open Incoming Cases, select the case row and press “Review & Assign”. Choose an available field unit from the dispatch panel; the unit receives the route and case dossier instantly."],
  ["What happens when field connectivity drops?", "Reports are queued locally on the device and auto-synced when the network returns. The dashboard banner shows how many operations are cached."],
  ["How are shelter capacity limits enforced?", "Each shelter has a configured capacity. When occupancy crosses 85%, new admissions are routed to the nearest partner shelter automatically."],
  ["Can I export official rescue records?", "Yes. Data sections provide a contextual export action (for example Export Cases, Export Fleet or Export Reports), and each finalized report can be downloaded individually from Rescue Reports."],
];

/* ------------------------------- sections ------------------------------- */
function IncomingCasesPage({ extraCases = [], assignedIds = [], onAssign, onNew, onAction }) {
  const [q, setQ] = useState("");
  const [pri, setPri] = useState("All");
  const all = [...extraCases, ...incoming];
  const rows = all.filter((r) => {
    const matchPri = pri === "All" || r[7] === pri;
    const text = `${r[0]} ${r[2]} ${r[3]} ${r[5]}`.toLowerCase();
    return matchPri && text.includes(q.toLowerCase());
  });
  const count = (p) => all.filter((r) => r[7] === p).length;
  const td = "py-3 px-4";

  return (
    <div className="flex flex-col w-full gap-space-lg">
      <SectionHeader
        title="Incoming Cases"
        subtitle="Triage queue for citizen reports, field alerts and partner dispatches."
        badge={`${all.filter((r) => r[8] === "New").length} New`}
        onExport={() => downloadCsv("incoming-cases.csv", [["Case ID", "Reported", "Species", "Subject", "Condition", "Location", "Distance", "Priority", "Status"], ...all.map((r) => r.slice(0, 9))])}
        onNew={onNew}
        exportLabel="Export Cases"
        newLabel="New Case"
      />
      <StatRow
        items={[
          ["Emergency", count("EMERGENCY"), "Immediate dispatch", "error"],
          ["Urgent", count("URGENT"), "Assign within 10 min", "tertiary"],
          ["Normal", count("NORMAL"), "Routine triage", "neutral"],
          ["Avg. Triage", "4m 12s", "Target under 6 min", "primary"],
        ]}
      />
      <Panel
        title="Triage Queue"
        subtitle="Newest reports first • geo-verified"
        badge={`${rows.length} shown`}
        right={
          <div className="flex flex-wrap items-center gap-space-sm">
            <div className="relative">
              <Icon n="search" c="absolute left-2.5 top-2 text-on-surface-variant text-[16px]" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search cases…"
                className="h-8 w-56 pl-8 pr-2 rounded-lg bg-surface border border-outline text-on-surface placeholder:text-on-surface-variant font-body text-body focus:outline-none focus:border-primary"
              />
            </div>
            <Chips items={[["All", "All"], ["Emergency", "EMERGENCY"], ["Urgent", "URGENT"], ["Normal", "NORMAL"]]} active={pri} onPick={setPri} />
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <Th list={["Case ID", "Reported", "Animal / Species", "Condition / Pathology", "Location", "Dist.", "Priority", "Status", "Action"]} />
            <tbody className="divide-y divide-surface-container-highest font-body text-body">
              {rows.map(([id, ago, sp, sub, cond, loc, dist, priority, status, btn, btnCls, red]) => {
                const isAssigned = assignedIds.includes(id);
                const viewStatus = isAssigned ? "Assigned" : status;
                return (
                <tr key={id} className="hover:bg-surface-container-low transition-colors">
                  <td className={`${td} font-body-medium text-body-medium text-on-surface font-semibold`}>{id}</td>
                  <td className={`${td} text-on-surface-variant font-label text-label`}>{ago}</td>
                  <td className={td}>
                    <span className="font-body-medium text-body-medium text-on-surface">{sp}</span>
                    <span className="block text-on-surface-variant font-label-sm text-label-sm">{sub}</span>
                  </td>
                  <td className={`${td} ${red ? "text-error font-medium" : "text-on-surface"}`}>{cond}</td>
                  <td className={`${td} text-on-surface`}>{loc}</td>
                  <td className={`${td} text-on-surface-variant font-label text-label`}>{dist}</td>
                  <td className={td}><span className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-bold ${PRI[priority]}`}>{priority}</span></td>
                  <td className={td}><span className={`px-2 py-0.5 rounded font-label-sm text-label-sm ${viewStatus === "Assigned" || viewStatus === "En Route" ? ST.en : "bg-surface-container-high text-on-surface"}`}>{viewStatus}</span></td>
                  <td className={`${td} text-right`}>
                    <button
                      type="button"
                      disabled={isAssigned}
                      onClick={() => (onAssign ? onAssign(id) : onAction?.(`Case ${id} queued for assignment`))}
                      className={`px-3 py-1 rounded font-body-medium text-body-medium transition-colors disabled:opacity-60 ${isAssigned ? "bg-surface-container-high text-on-surface" : btnCls}`}
                    >
                      {isAssigned ? "Assigned" : btn}
                    </button>
                  </td>
                </tr>
                );
              })}
              {rows.length === 0 && (
                <tr><td colSpan={9} className="py-10 text-center text-on-surface-variant font-body text-body">No cases match your filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function ActiveRescuesPage({ onNavigate, onAction, onNew }) {
  return (
    <div className="flex flex-col w-full gap-space-lg">
      <SectionHeader
        title="Active Rescues"
        subtitle="Live mission board with field stage tracking for every dispatched unit."
        badge={`${activeMissions.length} Live`}
        onExport={() => downloadCsv("active-rescues.csv", [["Operation", "Case", "Animal", "Location", "Team", "Vehicle", "Stage", "Elapsed", "Next step"], ...activeMissions.map((m) => [m.id, m.caseId, m.animal, m.location, m.team, m.vehicle, STAGE_LABELS[m.stage], m.elapsed, m.next])])}
        onNew={onNew}
        exportLabel="Export Missions"
        newIcon="emergency"
        newLabel="Dispatch Rescue"
      />
      <StatRow
        items={[
          ["Active Missions", String(activeMissions.length), `${activeMissions.filter((m) => m.stage >= 3 && m.stage < 5).length} en route`, "secondary"],
          ["On Site", String(activeMissions.filter((m) => m.stage >= 5).length), "Units stabilising", "tertiary"],
          ["Avg. Response", "22 min", "SLA target 30 min", "primary"],
          ["Completed Today", String(ledger.length + caseArchive.length), "94% SLA met", "neutral"],
        ]}
      />
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-space-lg">
        {activeMissions.map((m) => (
          <Card key={m.id} className="p-space-md flex flex-col gap-space-md">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-title text-[16px] leading-6 text-on-surface font-semibold tracking-[-0.01em]">{m.id}</h3>
                  <span className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-bold ${PRI[m.priority]}`}>{m.priority}</span>
                </div>
                <p className="font-label text-label text-on-surface-variant mt-0.5">Case {m.caseId} • {m.elapsed} elapsed</p>
              </div>
              <span className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-bold ${toneMap[m.tone]}`}>{STAGE_LABELS[m.stage]}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm text-body font-body">
              <div className="flex items-start gap-2"><Icon n="pets" c="text-[18px] text-primary mt-0.5" /><div><span className="text-on-surface-variant block font-label text-label">Animal</span><span className="text-on-surface font-medium">{m.animal}</span></div></div>
              <div className="flex items-start gap-2"><Icon n="location_on" c="text-[18px] text-tertiary mt-0.5" /><div><span className="text-on-surface-variant block font-label text-label">Location</span><span className="text-on-surface font-medium">{m.location}</span></div></div>
              <div className="flex items-start gap-2"><Icon n="groups" c="text-[18px] text-secondary mt-0.5" /><div><span className="text-on-surface-variant block font-label text-label">Team</span><span className="text-on-surface font-medium">{m.team} • {m.lead}</span></div></div>
              <div className="flex items-start gap-2"><Icon n="local_shipping" c="text-[18px] text-secondary mt-0.5" /><div><span className="text-on-surface-variant block font-label text-label">Vehicle</span><span className="text-on-surface font-medium">{m.vehicle}</span></div></div>
            </div>

            <div className="space-y-2">
              <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(m.stage / (STAGE_LABELS.length - 1)) * 100}%` }} />
              </div>
              <div className="flex items-center justify-between font-label-sm text-[10px] text-on-surface-variant">
                {STAGE_LABELS.map((s, i) => (
                  <span key={s} className={i <= m.stage ? "text-primary font-bold" : ""}>{s}</span>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 p-space-sm rounded-lg bg-surface-container-low">
              <Icon n="flag" c="text-[16px] text-primary" />
              <span className="font-label text-label text-on-surface-variant">Next step: <span className="text-on-surface font-medium">{m.next}</span></span>
            </div>

            <div className="flex flex-wrap items-center gap-space-sm">
              <button type="button" onClick={() => onNavigate("Live Map")} className="flex-1 min-w-[110px] px-3 py-2 rounded-lg bg-primary text-on-primary font-body-medium text-body-medium hover:bg-on-primary-fixed-variant transition-colors">Track on Map</button>
              <button type="button" onClick={() => onAction?.(`Radio channel opened for ${m.team}`)} className="flex-1 min-w-[110px] px-3 py-2 rounded-lg bg-surface-container-high text-on-surface font-body-medium text-body-medium hover:bg-surface-container-highest transition-colors">Radio Comms</button>
              <button type="button" onClick={() => onAction?.(`Operation ${m.id} flagged for review`)} className="px-3 py-2 rounded-lg bg-surface-bright text-on-surface-variant font-body-medium text-body-medium hover:bg-surface-container-low transition-colors shadow-sm">Flag</button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function CaseHistoryPage({ onAction }) {
  const [q, setQ] = useState("");
  const [disp, setDisp] = useState("All");
  const rows = caseArchive.filter((r) => {
    const matchDisp = disp === "All" || r[4] === disp;
    return matchDisp && `${r[0]} ${r[1]} ${r[2]} ${r[3]}`.toLowerCase().includes(q.toLowerCase());
  });
  const td = "py-3 px-4";
  return (
    <div className="flex flex-col w-full gap-space-lg">
      <SectionHeader
        title="Case History"
        subtitle="Closed and archived rescue cases with clinical outcomes and dispositions."
        badge="482 archived"
        onExport={() => downloadCsv("case-history.csv", [["Case", "Species", "Location", "Outcome", "Disposition", "Closed"], ...caseArchive.map((r) => r.slice(0, 6))])}
        onNew={() => onAction?.("Archive import started — select a CSV export to import")}
        exportLabel="Export Archive"
        newIcon="upload_file"
        newLabel="Import Archive"
      />
      <StatRow
        items={[
          ["Total Archived", "482", "Last 30 days", "neutral"],
          ["Reunited / Rehomed", "431", "89% success", "primary"],
          ["Hospitalized", "38", "Under treatment", "secondary"],
          ["Sheltered", "13", "In long-term care", "tertiary"],
        ]}
      />
      <Panel
        title="Archived Cases"
        subtitle="Official NGO action records"
        badge={`${rows.length} results`}
        right={
          <div className="flex flex-wrap items-center gap-space-sm">
            <div className="relative">
              <Icon n="search" c="absolute left-2.5 top-2 text-on-surface-variant text-[16px]" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search archive…" className="h-8 w-56 pl-8 pr-2 rounded-lg bg-surface border border-outline text-on-surface placeholder:text-on-surface-variant font-body text-body focus:outline-none focus:border-primary" />
            </div>
            <Chips items={[["All", "All"], ["Reunited", "Reunited"], ["Hospitalized", "Hospitalized"], ["Sheltered", "Sheltered"]]} active={disp} onPick={setDisp} />
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <Th list={["Case ID", "Species", "Location", "Clinical Outcome", "Disposition", "Closed On", "Action"]} />
            <tbody className="divide-y divide-surface-container-highest font-body text-body">
              {rows.map(([id, sp, loc, out, d, date, tone]) => (
                <tr key={id} className="hover:bg-surface-container-low transition-colors">
                  <td className={`${td} font-body-medium text-body-medium text-on-surface font-semibold`}>{id}</td>
                  <td className={`${td} text-on-surface`}>{sp}</td>
                  <td className={`${td} text-on-surface`}>{loc}</td>
                  <td className={`${td} text-on-surface-variant`}>{out}</td>
                  <td className={td}><span className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-bold ${toneMap[tone]}`}>{d}</span></td>
                  <td className={`${td} text-on-surface-variant font-label text-label`}>{date}</td>
                  <td className={`${td} text-right`}>
                    <button type="button" onClick={() => onAction?.(`Dossier for ${id} opened`)} className="px-2.5 py-1 rounded bg-surface-container-high text-on-surface hover:bg-surface-container-highest font-label-sm text-label-sm">View Dossier</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function FieldTeamsPage({ onAction, onNavigate }) {
  const onDuty = fieldRoster.filter((m) => m.status !== "Available").length;
  return (
    <div className="flex flex-col w-full gap-space-lg">
      <SectionHeader
        title="Field Teams"
        subtitle="Responder roster, live availability and dispatch readiness across all zones."
        badge={`${onDuty} of ${fieldRoster.length} on duty`}
        onExport={() => downloadCsv("field-teams.csv", [["Name", "Role", "Area", "Status", "Vehicle", "Shift", "Cases"], ...fieldRoster.map((m) => [m.name, m.role, m.area, m.status, m.vehicle, m.shift, m.cases])])}
        onNew={() => onAction?.("Add responder form opened")}
        exportLabel="Export Roster"
        newIcon="person_add"
        newLabel="Add Responder"
      />
      <StatRow
        items={[
          ["Total Responders", String(fieldRoster.length), `Across zones`, "neutral"],
          ["On Duty", String(onDuty), `${fieldRoster.filter((m) => m.status === "En Route" || m.status === "At Location").length} units in field`, "primary"],
          ["Available", String(fieldRoster.length - onDuty), "Ready to dispatch", "secondary"],
          ["Avg. Response", "22 min", "SLA target 30 min", "tertiary"],
        ]}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-space-lg">
        {fieldRoster.map((m) => (
          <Card key={m.name} className="p-space-md flex flex-col gap-space-sm">
            <div className="flex items-start gap-space-sm">
              <div className="w-11 h-11 rounded-full bg-primary-container text-primary flex items-center justify-center font-title text-title font-bold shrink-0">
                {m.name.split(" ").map((n) => n[0]).join("")}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-body-medium text-body-medium text-on-surface font-semibold truncate">{m.name}</h3>
                <p className="font-label-sm text-label-sm text-on-surface-variant truncate">{m.role}</p>
              </div>
              <span className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-bold shrink-0 ${toneMap[m.tone]}`}>{m.status}</span>
            </div>
            <div className="grid grid-cols-2 gap-space-sm pt-space-xs border-t border-surface-container-highest text-label font-label">
              <div><span className="text-on-surface-variant block">Zone</span><span className="text-on-surface font-medium">{m.area}</span></div>
              <div><span className="text-on-surface-variant block">Vehicle</span><span className="text-on-surface font-medium">{m.vehicle}</span></div>
              <div><span className="text-on-surface-variant block">Shift</span><span className="text-on-surface font-medium">{m.shift}</span></div>
              <div><span className="text-on-surface-variant block">Cases handled</span><span className="text-on-surface font-medium">{m.cases}</span></div>
            </div>
            <div className="flex items-center gap-space-sm pt-space-xs">
              <a href={`tel:${m.phone.replace(/\s/g, "")}`} className="flex-1 px-3 py-1.5 rounded-lg bg-primary text-on-primary font-label text-label font-semibold text-center hover:bg-on-primary-fixed-variant transition-colors">Call</a>
              <button type="button" onClick={() => onAction?.(`Message sent to ${m.name}`)} className="flex-1 px-3 py-1.5 rounded-lg bg-surface-container-high text-on-surface font-label text-label font-semibold hover:bg-surface-container-highest transition-colors">Message</button>
              <button type="button" onClick={() => onNavigate("Live Map")} className="px-3 py-1.5 rounded-lg bg-surface-bright text-on-surface-variant font-label text-label font-semibold shadow-sm hover:bg-surface-container-low transition-colors">Map</button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function VehiclesPage({ onAction }) {
  return (
    <div className="flex flex-col w-full gap-space-lg">
      <SectionHeader
        title="Vehicles"
        subtitle="Fleet readiness, telematics and maintenance for every rescue unit."
        badge="5 vehicles"
        onExport={() => downloadCsv("fleet.csv", [["Vehicle", "Type", "Driver", "Zone", "Status", "Fuel %", "Odometer", "Maintenance"], ...fleetDetail.map((v) => [v.id, v.type, v.driver, v.zone, v.status, v.fuel, v.odo, v.next])])}
        onNew={() => onAction?.("Vehicle onboarding form opened")}
        exportLabel="Export Fleet"
        newLabel="Add Vehicle"
      />
      <StatRow
        items={[
          ["Fleet Size", "5", "2 ambulances", "neutral"],
          ["Ready", "2", "Fueled & checked", "primary"],
          ["On Mission", "1", "AMB-03 dispatched", "secondary"],
          ["Maintenance", "1", "Hydraulic 01", "error"],
        ]}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-space-lg">
        {fleetDetail.map((v) => (
          <Card key={v.id} className="p-space-md flex flex-col gap-space-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-space-sm min-w-0">
                <div className="w-10 h-10 rounded-lg bg-secondary-container text-secondary flex items-center justify-center shrink-0"><Icon n="local_shipping" c="text-[20px]" /></div>
                <div className="min-w-0">
                  <h3 className="font-title text-[16px] leading-6 text-on-surface font-semibold tracking-[-0.01em]">{v.id}</h3>
                  <p className="font-label-sm text-label-sm text-on-surface-variant truncate">{v.type} • {v.driver}</p>
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-bold shrink-0 ${toneMap[v.tone]}`}>{v.status}</span>
            </div>
            <div className="flex items-center gap-2 font-label text-label text-on-surface-variant"><Icon n="location_on" c="text-[15px] text-tertiary" /><span>{v.zone}</span></div>
            <div className="space-y-1">
              <div className="flex items-center justify-between font-label text-label"><span className="text-on-surface-variant">Fuel level</span><span className="font-semibold text-on-surface">{v.fuel}%</span></div>
              <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                <div className={`h-full rounded-full ${v.fuel > 60 ? "bg-primary" : v.fuel > 40 ? "bg-tertiary" : "bg-error"}`} style={{ width: `${v.fuel}%` }} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-space-sm pt-space-xs border-t border-surface-container-highest font-label text-label">
              <div><span className="text-on-surface-variant block">Odometer</span><span className="text-on-surface font-medium">{v.odo}</span></div>
              <div><span className="text-on-surface-variant block">Maintenance</span><span className="text-on-surface font-medium">{v.next}</span></div>
            </div>
            <div className="flex items-center gap-space-sm pt-space-xs">
              <button type="button" onClick={() => onAction?.(`Telematics opened for ${v.id}`)} className="flex-1 px-3 py-1.5 rounded-lg bg-surface-container-high text-on-surface font-label text-label font-semibold hover:bg-surface-container-highest transition-colors">Telematics</button>
              <button type="button" onClick={() => onAction?.(`Dispatch request created for ${v.id}`)} className="flex-1 px-3 py-1.5 rounded-lg bg-primary text-on-primary font-label text-label font-semibold hover:bg-on-primary-fixed-variant transition-colors">Dispatch</button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function LiveMapPage({ onAction, onNew }) {
  return (
    <div className="flex flex-col w-full gap-space-lg">
      <SectionHeader
        title="Live Map"
        subtitle="Real-time rescue operations map with unit positions, cases and partner facilities."
        badge={`${activeMissions.length} Active Missions`}
        onExport={() => downloadCsv("live-map-units.csv", [["Unit", "Vehicle", "Stage", "Location", "Elapsed"], ...activeMissions.map((m) => [m.team, m.vehicle, STAGE_LABELS[m.stage], m.location, m.elapsed])])}
        onNew={onNew}
        exportLabel="Export Units"
        newLabel="New Mission"
      />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg">
        <MapPanel onAction={onAction} />
        <Card className="lg:col-span-5 flex flex-col overflow-hidden">
          <div className="p-space-md border-b border-surface-container-highest flex items-center justify-between">
            <h2 className="font-title text-[15px] leading-6 text-on-surface font-semibold tracking-[-0.01em]">Units In Field</h2>
            <span className="px-2 py-0.5 rounded-full bg-primary-container text-primary font-label-sm text-label-sm font-bold">{activeMissions.length} live</span>
          </div>
          <div className="divide-y divide-surface-container-highest">
            {activeMissions.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onAction?.(`Focused ${m.team} on map`)}
                className="w-full text-left p-space-md hover:bg-surface-container-low transition-colors flex items-center justify-between gap-space-sm"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-body-medium text-body-medium text-on-surface font-semibold">{m.team}</span>
                    <span className={`px-1.5 rounded font-label-sm text-[10px] font-bold ${PRI[m.priority]}`}>{m.priority}</span>
                  </div>
                  <p className="font-label-sm text-label-sm text-on-surface-variant truncate">{m.vehicle} • {m.location}</p>
                </div>
                <div className="text-right shrink-0">
                  <span className={`block px-2 py-0.5 rounded font-label-sm text-label-sm font-bold ${toneMap[m.tone]}`}>{STAGE_LABELS[m.stage]}</span>
                  <span className="font-label-sm text-[10px] text-on-surface-variant">{m.elapsed}</span>
                </div>
              </button>
            ))}
          </div>
          <div className="mt-auto p-space-md bg-surface-container-low border-t border-surface-container-highest grid grid-cols-3 gap-space-sm text-center">
            {[["On Route", String(activeMissions.filter((m) => m.stage < 5).length), "text-secondary"], ["On Site", String(activeMissions.filter((m) => m.stage >= 5).length), "text-tertiary"], ["Returning", "0", "text-primary"]].map(([l, v, c]) => (
              <div key={l}><p className={`font-title text-title font-bold ${c}`}>{v}</p><p className="font-label-sm text-label-sm text-on-surface-variant">{l}</p></div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

function SheltersPage({ onAction, onNew }) {
  const shelterDetail = [
    { name: "PashuSahay Central Shelter", cap: "94 / 120", pct: 78, slots: 26, iso: "8 medical isolation units", ward: "Bidhannagar", tone: "primary" },
    { name: "North Suburban Foster Gaushala", cap: "52 / 60", pct: 86, slots: 8, iso: "4 bovine quarantine bays", ward: "Dum Dum", tone: "tertiary" },
    { name: "Avian Recovery Aviary", cap: "18 / 35", pct: 51, slots: 17, iso: "3 manja-care cages", ward: "Salt Lake", tone: "secondary" },
    { name: "Howrah Partner Shelter", cap: "61 / 80", pct: 76, slots: 19, iso: "6 post-op recovery pens", ward: "Howrah", tone: "primary" },
  ];
  return (
    <div className="flex flex-col w-full gap-space-lg">
      <SectionHeader
        title="Shelters"
        subtitle="Capacity, isolation units and intake availability across all partner shelters."
        badge="Total capacity 295"
        onExport={() => downloadCsv("shelters.csv", [["Shelter", "Occupancy", "Occupancy %", "Free slots", "Isolation", "Ward"], ...shelterDetail.map((s) => [s.name, s.cap, s.pct, s.slots, s.iso, s.ward])])}
        onNew={() => onAction?.("New intake registered — select a shelter to admit")}
        exportLabel="Export Shelters"
        newLabel="New Intake"
      />
      <StatRow
        items={[
          ["Total Capacity", "295", "Across 4 shelters", "neutral"],
          ["Occupied", "225", "76% utilisation", "secondary"],
          ["Free Slots", "70", "Ready for intake", "primary"],
          ["Isolation Units", "21", "8 currently free", "tertiary"],
        ]}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-space-lg">
        {shelterDetail.map((s) => (
          <Card key={s.name} className="p-space-md flex flex-col gap-space-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-space-sm min-w-0">
                <div className="w-10 h-10 rounded-lg bg-primary-container text-primary flex items-center justify-center shrink-0"><Icon n="home_work" c="text-[20px]" /></div>
                <div className="min-w-0">
                  <h3 className="font-body-medium text-body-medium text-on-surface font-semibold truncate">{s.name}</h3>
                  <p className="font-label-sm text-label-sm text-on-surface-variant">{s.ward} • {s.iso}</p>
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-bold shrink-0 ${toneMap[s.tone]}`}>{s.cap}</span>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between font-label text-label"><span className="text-on-surface-variant">Occupancy</span><span className="font-semibold text-on-surface">{s.pct}%</span></div>
              <div className="w-full h-2.5 rounded-full bg-surface-container-high overflow-hidden">
                <div className={`h-full rounded-full ${s.pct >= 85 ? "bg-tertiary" : "bg-primary"}`} style={{ width: `${s.pct}%` }} />
              </div>
            </div>
            <div className="flex items-center justify-between pt-space-xs border-t border-surface-container-highest">
              <span className="font-label text-label text-on-surface-variant"><span className="font-semibold text-primary">{s.slots}</span> slots available</span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => onAction?.(`Intake sheet opened for ${s.name}`)} className="px-2.5 py-1 rounded bg-surface-container-high text-on-surface hover:bg-surface-container-highest font-label-sm text-label-sm">Intake</button>
                <button type="button" onClick={() => onAction?.(`Transfer request sent to ${s.name}`)} className="px-2.5 py-1 rounded bg-primary text-on-primary hover:bg-on-primary-fixed-variant font-label-sm text-label-sm">Transfer</button>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function VeterinaryPage({ onAction, onNew }) {
  const vetDetail = [
    { name: "Belgachia State Vet Hospital", dist: "1.8 km", beds: "4 / 12 ICU", surgery: "Surgery ready", lead: "Dr. S. Roy", tone: "primary", status: "Accepting", phone: "+913324101101" },
    { name: "Salt Lake State Polyclinic", dist: "3.2 km", beds: "6 / 10 ICU", surgery: "24×7 OT", lead: "Dr. A. Bose", tone: "secondary", status: "Accepting", phone: "+913324101102" },
    { name: "Beleghata Municipal Ward", dist: "2.5 km", beds: "2 / 6 ICU", surgery: "Wound care", lead: "Dr. P. Das", tone: "tertiary", status: "Limited", phone: "+913324101103" },
    { name: "WBUAFS Apex Referral", dist: "5.4 km", beds: "8 / 16 ICU", surgery: "Ortho + Neuro", lead: "Dr. M. Ghosh", tone: "primary", status: "Accepting", phone: "+913324101104" },
  ];
  return (
    <div className="flex flex-col w-full gap-space-lg">
      <SectionHeader
        title="Veterinary Support"
        subtitle="Partner hospitals, ICU availability and referral coordination."
        badge="4 facilities"
        onExport={() => downloadCsv("veterinary-support.csv", [["Facility", "Distance", "ICU Beds", "Surgery", "Lead", "Status"], ...vetDetail.map((v) => [v.name, v.dist, v.beds, v.surgery, v.lead, v.status])])}
        onNew={() => onAction?.("Referral form opened — choose a case to refer")}
        exportLabel="Export Referrals"
        newLabel="New Referral"
      />
      <StatRow
        items={[
          ["Partner Facilities", "4", "2 apex hospitals", "neutral"],
          ["ICU Beds Free", "20", "Of 44 total", "primary"],
          ["Referrals Today", "4", "2 ICU booked", "secondary"],
          ["Avg. Handover", "11 min", "From field to OT", "tertiary"],
        ]}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-space-lg">
        {vetDetail.map((v) => (
          <Card key={v.name} className="p-space-md flex flex-col gap-space-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-space-sm min-w-0">
                <div className="w-10 h-10 rounded-lg bg-tertiary-container text-on-tertiary-container flex items-center justify-center shrink-0"><Icon n="medical_services" c="text-[20px]" /></div>
                <div className="min-w-0">
                  <h3 className="font-body-medium text-body-medium text-on-surface font-semibold truncate">{v.name}</h3>
                  <p className="font-label-sm text-label-sm text-on-surface-variant">{v.dist} • {v.lead}</p>
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-bold shrink-0 ${v.status === "Accepting" ? toneMap.primary : toneMap.tertiary}`}>{v.status}</span>
            </div>
            <div className="grid grid-cols-2 gap-space-sm pt-space-xs border-t border-surface-container-highest font-label text-label">
              <div><span className="text-on-surface-variant block">ICU Beds</span><span className="text-on-surface font-medium">{v.beds}</span></div>
              <div><span className="text-on-surface-variant block">Surgery</span><span className="text-on-surface font-medium">{v.surgery}</span></div>
            </div>
            <div className="flex items-center gap-space-sm pt-space-xs">
              <a href={`tel:${v.phone}`} className="flex-1 px-3 py-1.5 rounded-lg bg-surface-container-high text-on-surface font-label text-label font-semibold text-center hover:bg-surface-container-highest transition-colors">Call Hospital</a>
              <button type="button" onClick={() => onAction?.(`Referral sent to ${v.name}`)} className="flex-1 px-3 py-1.5 rounded-lg bg-primary text-on-primary font-label text-label font-semibold hover:bg-on-primary-fixed-variant transition-colors">Refer Case</button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function TransportPage({ onAction, onNew }) {
  const td = "py-3 px-4";
  return (
    <div className="flex flex-col w-full gap-space-lg">
      <SectionHeader
        title="Transport"
        subtitle="Active transport jobs, ambulance routing and fleet availability."
        badge="4 jobs"
        onExport={() => downloadCsv("transport.csv", [["Job", "Case", "Animal", "Route", "Vehicle", "Status", "ETA"], ...transportJobs.map((r) => r.slice(0, 7))])}
        onNew={() => onAction?.("New transport job created — assign a vehicle and route")}
        exportLabel="Export Jobs"
        newLabel="New Transport"
      />
      <StatRow
        items={[
          ["Active Jobs", "3", "1 loading", "secondary"],
          ["Vehicles Free", "2", "AMB-01, Bike 02", "primary"],
          ["Completed Today", "11", "Avg 19 min", "neutral"],
          ["Delayed", "0", "On schedule", "tertiary"],
        ]}
      />
      <Panel
        title="Transport Jobs"
        subtitle="Live routing and handover tracking"
        badge={`${transportJobs.length} total`}
        right={<button type="button" onClick={() => onAction?.("Transport manifest exported")} className="px-3 py-1.5 rounded-lg bg-surface-container-high text-on-surface font-label text-label font-semibold hover:bg-surface-container-highest">Manifest</button>}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <Th list={["Job ID", "Case", "Animal", "Route", "Vehicle", "Status", "ETA", "Action"]} />
            <tbody className="divide-y divide-surface-container-highest font-body text-body">
              {transportJobs.map(([id, cs, animal, route, veh, status, tone, eta]) => (
                <tr key={id} className="hover:bg-surface-container-low transition-colors">
                  <td className={`${td} font-body-medium text-body-medium text-on-surface font-semibold`}>{id}</td>
                  <td className={`${td} text-primary font-medium`}>{cs}</td>
                  <td className={`${td} text-on-surface`}>{animal}</td>
                  <td className={`${td} text-on-surface-variant`}>{route}</td>
                  <td className={`${td} text-on-surface`}>{veh}</td>
                  <td className={td}><span className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-bold ${toneMap[tone]}`}>{status}</span></td>
                  <td className={`${td} text-on-surface-variant font-label text-label`}>{eta}</td>
                  <td className={`${td} text-right`}><button type="button" onClick={() => onAction?.(`Tracking ${id} live`)} className="px-2.5 py-1 rounded bg-surface-container-high text-on-surface hover:bg-surface-container-highest font-label-sm text-label-sm">Track</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function AnimalRecordsPage({ onAction, onNew }) {
  const [q, setQ] = useState("");
  const rows = animalRegistry.filter((r) => `${r[0]} ${r[1]} ${r[4]} ${r[5]}`.toLowerCase().includes(q.toLowerCase()));
  const td = "py-3 px-4";
  return (
    <div className="flex flex-col w-full gap-space-lg">
      <SectionHeader
        title="Animal Records"
        subtitle="Unified registry of every animal under NGO care, treatment or observation."
        badge={`${animalRegistry.length} records`}
        onExport={() => downloadCsv("animal-records.csv", [["Animal ID", "Species", "Sex", "Age / Weight", "Status", "Facility", "Intake"], ...animalRegistry.map((r) => r.slice(0, 7))])}
        onNew={() => onAction?.("Animal registration form opened")}
        exportLabel="Export Registry"
        newIcon="pets"
        newLabel="Register Animal"
      />
      <StatRow
        items={[
          ["Registered", "412", "All time", "neutral"],
          ["In Treatment", "23", "Vet supervised", "secondary"],
          ["Sheltered", "17", "Awaiting rehoming", "tertiary"],
          ["Released", "372", "90% success", "primary"],
        ]}
      />
      <Panel
        title="Animal Registry"
        subtitle="Search by ID, species, status or facility"
        badge={`${rows.length} shown`}
        right={
          <div className="relative">
            <Icon n="search" c="absolute left-2.5 top-2 text-on-surface-variant text-[16px]" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search animals…" className="h-8 w-56 pl-8 pr-2 rounded-lg bg-surface border border-outline text-on-surface placeholder:text-on-surface-variant font-body text-body focus:outline-none focus:border-primary" />
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <Th list={["Animal ID", "Species", "Sex", "Age / Weight", "Status", "Facility", "Intake", "Action"]} />
            <tbody className="divide-y divide-surface-container-highest font-body text-body">
              {rows.map(([id, sp, sex, age, status, facility, date, tone]) => (
                <tr key={id} className="hover:bg-surface-container-low transition-colors">
                  <td className={`${td} font-body-medium text-body-medium text-on-surface font-semibold`}>{id}</td>
                  <td className={`${td} text-on-surface`}>{sp}</td>
                  <td className={`${td} text-on-surface-variant`}>{sex}</td>
                  <td className={`${td} text-on-surface`}>{age}</td>
                  <td className={td}><span className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-bold ${toneMap[tone]}`}>{status}</span></td>
                  <td className={`${td} text-on-surface`}>{facility}</td>
                  <td className={`${td} text-on-surface-variant font-label text-label`}>{date}</td>
                  <td className={`${td} text-right`}><button type="button" onClick={() => onAction?.(`Medical record opened for ${id}`)} className="px-2.5 py-1 rounded bg-surface-container-high text-on-surface hover:bg-surface-container-highest font-label-sm text-label-sm">Record</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function RescueReportsPage({ onAction, onNew }) {
  const td = "py-3 px-4";
  return (
    <div className="flex flex-col w-full gap-space-lg">
      <SectionHeader
        title="Rescue Reports"
        subtitle="Finalized rescue documentation ready for signature, audit and download."
        badge="18 today"
        onExport={() => downloadCsv("rescue-reports.csv", [["Report ID", "Operation", "Species", "Location", "Outcome", "Disposition"], ...ledger.map((r) => r.slice(0, 6))])}
        onNew={() => onAction?.("New rescue report draft created — complete clinical findings to finalise")}
        exportLabel="Export Reports"
        newLabel="New Report"
      />
      <StatRow
        items={[
          ["Filed Today", "18", "94% SLA met", "primary"],
          ["Pending Signature", "2", "Awaiting vet sign-off", "tertiary"],
          ["Hospitalized", "5", "Under treatment", "secondary"],
          ["Closed", "11", "Disposition complete", "neutral"],
        ]}
      />
      <Panel title="Report Ledger" subtitle="Official NGO action records" badge="Signed & audited">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <Th list={["Report ID", "Operation ID", "Species", "Location", "Clinical Outcome & Resolution", "Disposition", "Action"]} />
            <tbody className="divide-y divide-surface-container-highest font-body text-body">
              {ledger.map(([id, op, sp, loc, out, disp, dispCls]) => (
                <tr key={id} className="hover:bg-surface-container-low transition-colors">
                  <td className={`${td} font-body-medium text-body-medium text-on-surface`}>{id}</td>
                  <td className={`${td} font-body-medium text-body-medium text-primary`}>{op}</td>
                  <td className={`${td} text-on-surface`}>{sp}</td>
                  <td className={`${td} text-on-surface`}>{loc}</td>
                  <td className={`${td} text-on-surface-variant`}>{out}</td>
                  <td className={td}><span className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-bold ${dispCls}`}>{disp}</span></td>
                  <td className={td}>
                    <div className="flex items-center justify-end gap-1">
                      <button type="button" onClick={() => onAction?.(`Report ${id} opened for review`)} className="px-2.5 py-1 rounded bg-surface-container-high text-on-surface hover:bg-surface-container-highest font-label-sm text-label-sm">Review</button>
                      <button type="button" onClick={() => downloadCsv(`${id}.csv`, [["Report", "Operation", "Species", "Location", "Outcome", "Disposition"], [id, op, sp, loc, out, disp]])} className="px-2.5 py-1 rounded bg-primary text-on-primary hover:bg-on-primary-fixed-variant font-label-sm text-label-sm flex items-center gap-1"><Icon n="download" c="text-[14px]" /><span>Download</span></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function ActivityLogPage({ onAction, onNew }) {
  const [type, setType] = useState("All");
  const types = { All: null, Alerts: ["emergency", "warning"], Dispatch: ["local_shipping", "person_add"], Clinical: ["medical_services", "home_work"], System: ["sync", "assessment"] };
  const rows = activityFeed.filter((r) => !types[type] || types[type].includes(r[0]));
  return (
    <div className="flex flex-col w-full gap-space-lg">
      <SectionHeader
        title="Activity Log"
        subtitle="Chronological audit trail of every dispatch, clinical action and system event."
        badge="Live"
        onExport={() => downloadCsv("activity-log.csv", [["Event", "Actor", "Time"], ...activityFeed.map((r) => [r[2], r[3], r[4]])])}
        onNew={() => onAction?.("Note added to the activity log")}
        exportLabel="Export Log"
        newIcon="edit_note"
        newLabel="Add Note"
      />
      <StatRow
        items={[
          ["Events Today", "146", "Across all modules", "neutral"],
          ["Dispatch Events", "38", "Field operations", "secondary"],
          ["Clinical Events", "24", "Vet & shelter", "tertiary"],
          ["System Events", "84", "Sync & telemetry", "primary"],
        ]}
      />
      <Panel
        title="Event Timeline"
        subtitle="Newest first"
        badge={`${rows.length} events`}
        right={<Chips items={[["All", "All"], ["Alerts", "Alerts"], ["Dispatch", "Dispatch"], ["Clinical", "Clinical"], ["System", "System"]]} active={type} onPick={setType} />}
      >
        <div className="p-space-md">
          <div className="relative pl-8 space-y-4 before:content-[''] before:absolute before:left-[15px] before:top-2 before:bottom-2 before:w-px before:bg-outline-variant">
            {rows.map(([icon, tone, title, actor, time], i) => (
              <div key={i} className="relative">
                <span className={`absolute -left-8 top-0 w-8 h-8 rounded-full flex items-center justify-center ${toneMap[tone]}`}><Icon n={icon} c="text-[16px]" /></span>
                <div className="pl-space-sm">
                  <p className="font-body-medium text-body-medium text-on-surface">{title}</p>
                  <div className="flex flex-wrap items-center gap-x-2 font-label-sm text-label-sm text-on-surface-variant mt-0.5">
                    <span>{actor}</span><span>•</span><span>{time}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Panel>
    </div>
  );
}

function TeamMembersPage({ onAction, onNew }) {
  const td = "py-3 px-4";
  return (
    <div className="flex flex-col w-full gap-space-lg">
      <SectionHeader
        title="Team Members"
        subtitle="Full organization roster with roles, shifts and current availability."
        badge={`${fieldRoster.length} members`}
        onExport={() => downloadCsv("team-members.csv", [["Name", "Role", "Zone", "Status", "Shift", "Cases"], ...fieldRoster.map((m) => [m.name, m.role, m.area, m.status, m.shift, m.cases])])}
        onNew={() => onAction?.("Invitation sent — the new member will receive an email")}
        exportLabel="Export Roster"
        newIcon="person_add"
        newLabel="Invite Member"
      />
      <StatRow
        items={[
          ["Total Members", String(fieldRoster.length), "Across zones", "neutral"],
          ["On Shift", String(fieldRoster.filter((m) => m.status !== "Available").length), "Currently active", "primary"],
          ["Volunteers", "12", "Registered network", "secondary"],
          ["Open Roles", "2", "Para-vet, driver", "tertiary"],
        ]}
      />
      <Panel title="Organization Roster" subtitle="Roles and shift coverage">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <Th list={["Member", "Role", "Zone", "Status", "Shift", "Cases", "Action"]} />
            <tbody className="divide-y divide-surface-container-highest font-body text-body">
              {fieldRoster.map((m) => (
                <tr key={m.name} className="hover:bg-surface-container-low transition-colors">
                  <td className={td}>
                    <div className="flex items-center gap-space-sm">
                      <div className="w-8 h-8 rounded-full bg-primary-container text-primary flex items-center justify-center font-label text-label font-bold shrink-0">{m.name.split(" ").map((n) => n[0]).join("")}</div>
                      <div><span className="font-body-medium text-body-medium text-on-surface block">{m.name}</span><span className="font-label-sm text-label-sm text-on-surface-variant">{m.phone}</span></div>
                    </div>
                  </td>
                  <td className={`${td} text-on-surface`}>{m.role}</td>
                  <td className={`${td} text-on-surface-variant`}>{m.area}</td>
                  <td className={td}><span className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-bold ${toneMap[m.tone]}`}>{m.status}</span></td>
                  <td className={`${td} text-on-surface-variant font-label text-label`}>{m.shift}</td>
                  <td className={`${td} text-on-surface font-medium`}>{m.cases}</td>
                  <td className={`${td} text-right`}><button type="button" onClick={() => onAction?.(`Profile opened for ${m.name}`)} className="px-2.5 py-1 rounded bg-surface-container-high text-on-surface hover:bg-surface-container-highest font-label-sm text-label-sm">Profile</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

const DEFAULT_PREFS = { telemetry: true, sms: true, autosync: true, compact: false, dark: false, weekly: true };
function SettingsPage({ onAction }) {
  const [prefs, setPrefs] = useState(() => {
    try { return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem("engions_prefs") || "{}") }; } catch { return DEFAULT_PREFS; }
  });
  const toggle = (key) => {
    setPrefs((p) => ({ ...p, [key]: !p[key] }));
    onAction?.(`Setting updated — ${key} ${prefs[key] ? "disabled" : "enabled"}`);
  };
  const save = () => {
    try { localStorage.setItem("engions_prefs", JSON.stringify(prefs)); } catch { /* storage unavailable */ }
    onAction?.("Settings saved successfully");
  };
  const groups = [
    {
      title: "Notifications & Alerts",
      items: [
        ["telemetry", "Live telemetry alerts", "Show critical case and lab alerts in real time"],
        ["sms", "SMS escalation", "Send SMS to district control room on emergencies"],
        ["weekly", "Weekly digest", "Email a weekly summary of rescue performance"],
      ],
    },
    {
      title: "Operations",
      items: [
        ["autosync", "Auto-save", "Save field data locally every 15 minutes"],
        ["compact", "Compact tables", "Show more rows in case and report tables"],
      ],
    },
    {
      title: "Appearance",
      items: [["dark", "High-contrast mode", "Increase contrast for outdoor field use"]],
    },
  ];
  return (
    <div className="flex flex-col w-full gap-space-lg">
      <SectionHeader
        title="Settings"
        subtitle="Control alerts, operations preferences and workspace behaviour."
        badge="Preferences"
        onNew={save}
        newIcon="save"
        newLabel="Save Changes"
      />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-space-lg">
        {groups.map((g) => (
          <Card key={g.title} className="p-space-md">
            <h2 className="font-title text-[15px] leading-6 text-on-surface font-semibold tracking-[-0.01em] mb-space-sm">{g.title}</h2>
            <div className="space-y-space-sm">
              {g.items.map(([key, label, desc]) => (
                <div key={key} className="flex items-center justify-between gap-space-sm p-space-sm bg-surface-container-low rounded-lg">
                  <div className="min-w-0">
                    <p className="font-body-medium text-body-medium text-on-surface">{label}</p>
                    <p className="font-label-sm text-label-sm text-on-surface-variant">{desc}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={prefs[key]}
                    aria-label={label}
                    onClick={() => toggle(key)}
                    className={`w-11 h-6 rounded-full relative transition-colors shrink-0 ${prefs[key] ? "bg-primary" : "bg-surface-dim"}`}
                  >
                    <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-all ${prefs[key] ? "right-0.5" : "left-0.5"}`} />
                  </button>
                </div>
              ))}
            </div>
          </Card>
        ))}
        <Card className="p-space-md flex flex-col justify-between gap-space-sm">
          <div>
            <h2 className="font-title text-[15px] leading-6 text-on-surface font-semibold tracking-[-0.01em] mb-space-sm">Data & Storage</h2>
            <div className="space-y-space-sm font-label text-label">
              {[["Storage backend", "Local offline store"], ["Local mirror", "backend/storage (local docs)"], ["Cloud sync", "Disabled"], ["Records indexed", "Local registry"]].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between p-space-sm bg-surface-container-low rounded-lg"><span className="text-on-surface-variant">{k}</span><span className="text-on-surface font-medium">{v}</span></div>
              ))}
            </div>
          </div>
          <button type="button" disabled title="Cloud sync is disabled in this offline build" className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-primary text-on-primary font-label text-label font-semibold opacity-60 cursor-not-allowed"><Icon n="sync" c="text-[16px]" /><span>Cloud Sync Off</span></button>
        </Card>
      </div>
    </div>
  );
}

function HelpSupportPage({ onAction }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="flex flex-col w-full gap-space-lg">
      <SectionHeader
        title="Help & Support"
        subtitle="Guides, standard procedures and direct escalation to the control room."
        badge="24×7 Support"
        onNew={() => onAction?.("Support ticket created — coordinator will call you")}
        newIcon="support_agent"
        newLabel="Raise Ticket"
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-space-lg">
        {helpTopics.map(([icon, title, desc, tone]) => (
          <Card key={title} className="p-space-md flex items-start gap-space-sm">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${toneMap[tone]}`}><Icon n={icon} c="text-[20px]" /></div>
            <div className="min-w-0 flex-1">
              <h3 className="font-body-medium text-body-medium text-on-surface font-semibold">{title}</h3>
              <p className="font-label text-label text-on-surface-variant mt-0.5">{desc}</p>
            </div>
            <button type="button" onClick={() => onAction?.(`${title} opened`)} className="px-3 py-1 rounded bg-surface-container-high text-on-surface hover:bg-surface-container-highest font-label-sm text-label-sm shrink-0">Open</button>
          </Card>
        ))}
      </div>
      <Panel title="Frequently Asked Questions" subtitle="Field handbook — quick answers" badge="4 articles">
        <div className="divide-y divide-surface-container-highest">
          {faqList.map(([q, a], i) => (
            <div key={q}>
              <button type="button" onClick={() => setOpen(open === i ? -1 : i)} className="w-full flex items-center justify-between gap-space-sm p-space-md text-left hover:bg-surface-container-low transition-colors">
                <span className="font-body-medium text-body-medium text-on-surface">{q}</span>
                <Icon n={open === i ? "expand_less" : "expand_more"} c="text-[20px] text-on-surface-variant shrink-0" />
              </button>
              {open === i && <p className="px-space-md pb-space-md font-body text-body text-on-surface-variant">{a}</p>}
            </div>
          ))}
        </div>
      </Panel>
      <Card className="p-space-md flex flex-col md:flex-row items-start md:items-center justify-between gap-space-md">
        <div>
          <h3 className="font-title text-[16px] leading-6 text-on-surface font-semibold tracking-[-0.01em]">Still need help?</h3>
          <p className="font-body text-body text-on-surface-variant">Reach the NGO control room any time — average pickup under 30 seconds.</p>
        </div>
        <div className="flex items-center gap-space-sm">
          <a href="tel:+913323456789" className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-on-primary font-body-medium text-body-medium hover:bg-on-primary-fixed-variant transition-colors"><Icon n="call" c="text-[18px]" /><span>Call Control Room</span></a>
          <button type="button" onClick={() => onAction?.("Live chat opened with a coordinator")} className="px-4 py-2.5 rounded-lg bg-surface-container-high text-on-surface font-body-medium text-body-medium hover:bg-surface-container-highest transition-colors">Live Chat</button>
        </div>
      </Card>
    </div>
  );
}

function SectionRouter({ activeNav, onNavigate, onAction, onNew, extraCases, onAssign, assignedIds }) {
  switch (activeNav) {
    case "Incoming Cases":
      return <IncomingCasesPage extraCases={extraCases} assignedIds={assignedIds} onAssign={onAssign} onNew={onNew} onAction={onAction} />;
    case "Active Rescues":
      return <ActiveRescuesPage onNavigate={onNavigate} onAction={onAction} onNew={onNew} />;
    case "Case History":
      return <CaseHistoryPage onAction={onAction} />;
    case "Field Teams":
      return <FieldTeamsPage onAction={onAction} onNavigate={onNavigate} />;
    case "Vehicles":
      return <VehiclesPage onAction={onAction} />;
    case "Live Map":
      return <LiveMapPage onAction={onAction} onNew={onNew} />;
    case "Shelters":
      return <SheltersPage onAction={onAction} onNew={onNew} />;
    case "Veterinary Support":
      return <VeterinaryPage onAction={onAction} onNew={onNew} />;
    case "Transport":
      return <TransportPage onAction={onAction} onNew={onNew} />;
    case "Animal Records":
      return <AnimalRecordsPage onAction={onAction} onNew={onNew} />;
    case "Rescue Reports":
      return <RescueReportsPage onAction={onAction} onNew={onNew} />;
    case "Activity Log":
      return <ActivityLogPage onAction={onAction} onNew={onNew} />;
    case "Team Members":
      return <TeamMembersPage onAction={onAction} onNew={onNew} />;
    case "Settings":
      return <SettingsPage onAction={onAction} />;
    case "Help & Support":
      return <HelpSupportPage onAction={onAction} />;
    default:
      return <IncomingCasesPage extraCases={extraCases} assignedIds={assignedIds} onAssign={onAssign} onNew={onNew} onAction={onAction} />;
  }
}

const EMPTY_CASE_FORM = { species: "Canine", subject: "", location: "", priority: "URGENT", condition: "" };
const EMPTY_GENERIC_FORM = { subject: "", details: "" };
const NEW_ACTION_CONFIG = {
  "New Case": { kind: "case", title: "New Rescue Case", subtitle: "Log a citizen report or field alert" },
  "Dispatch Rescue": { kind: "case", title: "Dispatch Rescue", subtitle: "Create a new rescue operation from an incoming case" },
  "Add Responder": { kind: "generic", title: "Add Responder", subtitle: "Register a new field responder" },
  "Add Vehicle": { kind: "generic", title: "Add Vehicle", subtitle: "Register a vehicle in the fleet" },
  "New Mission": { kind: "generic", title: "New Mission", subtitle: "Plan a new rescue mission" },
  "New Intake": { kind: "generic", title: "New Shelter Intake", subtitle: "Register an animal intake" },
  "New Referral": { kind: "generic", title: "New Referral", subtitle: "Book a veterinary referral" },
  "New Transport": { kind: "generic", title: "New Transport Job", subtitle: "Schedule a transport job" },
  "Register Animal": { kind: "generic", title: "Register Animal", subtitle: "Add an animal to the registry" },
  "New Report": { kind: "generic", title: "New Rescue Report", subtitle: "Draft a new rescue report" },
  "Add Note": { kind: "generic", title: "Add Activity Note", subtitle: "Record an activity log note" },
  "Invite Member": { kind: "generic", title: "Invite Team Member", subtitle: "Invite a new member to the organization" },
  "Save Changes": { kind: "generic", title: "Save Changes", subtitle: "Confirm settings changes" },
  "Raise Ticket": { kind: "generic", title: "Raise Support Ticket", subtitle: "Describe the issue for the control room" },
};
const NEW_LABEL_FOR_SECTION = {
  "Incoming Cases": "New Case", "Active Rescues": "Dispatch Rescue", "Field Teams": "Add Responder",
  "Vehicles": "Add Vehicle", "Live Map": "New Mission", "Shelters": "New Intake",
  "Veterinary Support": "New Referral", "Transport": "New Transport", "Animal Records": "Register Animal",
  "Rescue Reports": "New Report", "Activity Log": "Add Note", "Team Members": "Invite Member",
  "Settings": "Save Changes", "Help & Support": "Raise Ticket",
};

function NewCaseModal({ open, onClose, onSubmit, onGenericSubmit, config }) {
  const { kind = "case", title = "New Rescue Case", subtitle = "Log a citizen report or field alert" } = config || {};
  const isCase = kind === "case";
  const [form, setForm] = useState(EMPTY_CASE_FORM);
  const [generic, setGeneric] = useState(EMPTY_GENERIC_FORM);
  const dialogRef = useRef(null);
  const closeRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setForm(EMPTY_CASE_FORM);
    setGeneric(EMPTY_GENERIC_FORM);
    const t = setTimeout(() => closeRef.current?.focus(), 0);
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
      if (e.key === "Tab" && dialogRef.current) {
        const els = dialogRef.current.querySelectorAll('button, input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!els.length) return;
        const first = els[0], last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => { clearTimeout(t); document.removeEventListener("keydown", onKey); };
  }, [open, onClose]);

  if (!open) return null;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setG = (k) => (e) => setGeneric((f) => ({ ...f, [k]: e.target.value }));
  const submit = (e) => {
    e.preventDefault();
    if (isCase) {
      if (!form.location.trim()) return;
      onSubmit(form);
      setForm(EMPTY_CASE_FORM);
    } else {
      if (!generic.subject.trim()) return;
      if (onGenericSubmit) onGenericSubmit(config, generic);
      setGeneric(EMPTY_GENERIC_FORM);
    }
  };
  const field = "w-full h-10 px-3 rounded-lg bg-surface border border-outline text-on-surface font-body text-body focus:outline-none focus:border-primary";
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} className="w-full max-w-lg bg-surface-bright rounded-xl shadow-2xl overflow-hidden">
        <form onSubmit={submit}>
          <div className="px-space-md py-3 border-b border-surface-container-highest flex items-center justify-between">
            <div>
              <h2 className="font-title text-[18px] leading-7 text-on-surface font-semibold tracking-[-0.02em]">{title}</h2>
              <p className="font-label text-label text-on-surface-variant">{subtitle}</p>
            </div>
            <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-low"><Icon n="close" c="text-[20px]" /></button>
          </div>
          <div className="p-space-md space-y-space-sm">
            {isCase ? (
              <>
                <label className="block">
                  <span className="block font-label text-label text-on-surface-variant mb-1">Animal species</span>
                  <select value={form.species} onChange={set("species")} className={field}>
                    {["Canine", "Feline", "Bovine", "Caprine", "Avian", "Equine", "Other"].map((s) => <option key={s}>{s}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="block font-label text-label text-on-surface-variant mb-1">Subject / breed</span>
                  <input value={form.subject} onChange={set("subject")} placeholder="e.g. Street Indie, ~18kg" className={field} />
                </label>
                <label className="block">
                  <span className="block font-label text-label text-on-surface-variant mb-1">Location *</span>
                  <input required value={form.location} onChange={set("location")} placeholder="Landmark, ward or address" className={field} />
                </label>
                <label className="block">
                  <span className="block font-label text-label text-on-surface-variant mb-1">Priority</span>
                  <select value={form.priority} onChange={set("priority")} className={field}>
                    {["EMERGENCY", "URGENT", "NORMAL"].map((p) => <option key={p}>{p}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="block font-label text-label text-on-surface-variant mb-1">Condition / notes</span>
                  <textarea value={form.condition} onChange={set("condition")} rows={3} placeholder="Describe the injury or situation" className="w-full px-3 py-2 rounded-lg bg-surface border border-outline text-on-surface font-body text-body focus:outline-none focus:border-primary resize-none" />
                </label>
              </>
            ) : (
              <>
                <label className="block">
                  <span className="block font-label text-label text-on-surface-variant mb-1">Subject *</span>
                  <input required value={generic.subject} onChange={setG("subject")} placeholder="Name, ID or short title" className={field} />
                </label>
                <label className="block">
                  <span className="block font-label text-label text-on-surface-variant mb-1">Details</span>
                  <textarea value={generic.details} onChange={setG("details")} rows={4} placeholder="Enter the relevant details" className="w-full px-3 py-2 rounded-lg bg-surface border border-outline text-on-surface font-body text-body focus:outline-none focus:border-primary resize-none" />
                </label>
              </>
            )}
          </div>
          <div className="px-space-md py-3 border-t border-surface-container-highest flex items-center justify-end gap-space-sm">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg bg-surface-container-high text-on-surface font-body-medium text-body-medium hover:bg-surface-container-highest">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-primary text-on-primary font-body-medium text-body-medium hover:bg-on-primary-fixed-variant">{isCase ? "Create Case" : "Submit"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------- page -------------------------------- */
function RescueOperationsDashboard() {
  const [activeNav, setActiveNav] = useState("Dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [extraCases, setExtraCases] = useState(() => {
    try { return JSON.parse(localStorage.getItem("engions_extra_cases") || "[]"); } catch { return []; }
  });
  const [assignedIds, setAssignedIds] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalConfig, setModalConfig] = useState(NEW_ACTION_CONFIG["New Case"]);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const notify = (message) => {
    if (!message) return;
    setToast(String(message));
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  };
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);
  useEffect(() => {
    try { localStorage.setItem("engions_extra_cases", JSON.stringify(extraCases)); } catch { /* storage unavailable */ }
  }, [extraCases]);

  const openNew = () => {
    const label = NEW_LABEL_FOR_SECTION[activeNav] || "New Case";
    setModalConfig(NEW_ACTION_CONFIG[label] || NEW_ACTION_CONFIG["New Case"]);
    setModalOpen(true);
  };

  const handleGenericSubmit = (config, generic) => {
    notify(`${config?.title || "Entry"} “${generic.subject}” submitted`);
  };

  const handleAssign = (id) => {
    if (assignedIds.includes(id)) return;
    setAssignedIds((ids) => [...ids, id]);
    notify(`Case ${id} assigned to the nearest available field unit`);
  };

  const createCase = (form) => {
    const id = `PS-2026-0${1496 + extraCases.length}`;
    const row = [
      id,
      "just now",
      form.species,
      form.subject || "Unspecified",
      form.condition || "Reported via control room intake",
      form.location,
      "—",
      form.priority,
      "New",
      "Review & Assign",
      "bg-primary text-on-primary hover:bg-on-primary-fixed-variant",
      form.priority === "EMERGENCY",
    ];
    setExtraCases((c) => [row, ...c]);
    setModalOpen(false);
    setActiveNav("Incoming Cases");
    notify(`Case ${id} created and added to the triage queue`);
  };

  const openCases = [...extraCases, ...incoming];
  const liveMetrics = [
    ["Incoming Cases", String(openCases.length), `+${openCases.filter((r) => r[8] === "New").length} new`, metrics[0][3], `${openCases.filter((r) => r[7] === "EMERGENCY").length} critical triage`],
    ["Active Rescues", String(activeMissions.length), `${activeMissions.filter((m) => m.stage >= 4).length} on-site`, metrics[1][3], `${activeMissions.filter((m) => m.stage < 4).length} units in transit`],
    ["Teams Available", String(fieldRoster.filter((m) => m.status === "Available").length), `${fieldRoster.filter((m) => m.status !== "Available").length} of ${fieldRoster.length} On Duty`, metrics[2][3], `${fieldRoster.filter((m) => m.status === "En Route").length} on live dispatch`],
    ["Vehicles Avail.", String(fleetDetail.filter((v) => v.status === "Ready").length), `${fleetDetail.filter((v) => v.status === "Ready").length} Ready / ${fleetDetail.length} fleet`, metrics[3][3], "Fleet operational"],
    ["Vet Referrals", String(vets.length), "Partner facilities", metrics[4][3], "Referral network"],
    ["Completed Today", String(ledger.length + caseArchive.length), "Finalized + archived", metrics[5][3], "94% SLA Met"],
  ];

  // Loads the fonts and Material Symbols used by this view.
  useEffect(() => {
    const add = (href) => { if (!document.querySelector(`link[href="${href}"]`)) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; document.head.appendChild(l); } };
    add("https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap");
    add("https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap");
  }, []);

  return (
    <div className="engions-desktop bg-surface font-body text-on-surface antialiased min-h-screen">
      <Sidebar activeNav={activeNav} setActiveNav={setActiveNav} collapsed={sidebarCollapsed} onToggle={setSidebarCollapsed} incomingCount={openCases.length} />
      <div className={`transition-all duration-300 ease-in-out ${sidebarCollapsed ? "pl-0" : "pl-64"}`}>
        <TopBar active={activeNav} onNavigate={setActiveNav} onAction={notify} sidebarCollapsed={sidebarCollapsed} onToggleSidebar={() => setSidebarCollapsed(!sidebarCollapsed)} extraCases={extraCases} />
        <main className="w-full pt-16 bg-surface px-space-lg py-space-lg min-h-screen">
          {activeNav === "Dashboard" ? (
          <div className="flex flex-col w-full gap-space-lg">
            <aside aria-label="Connectivity warning" className="w-full bg-tertiary-container text-on-tertiary-container px-space-md py-2.5 rounded-lg flex items-center justify-between text-body shadow-sm">
              <div className="flex items-center gap-2.5 min-w-0"><Icon n="warning" c="text-tertiary text-[20px] shrink-0" /><p className="font-body text-body truncate"><strong className="font-body-medium">Limited field connectivity detected in Sector 4 (Rajarhat corridor)</strong> — 2 field units operating offline; updates queued and auto-syncing.</p></div>
              <div className="flex items-center gap-space-sm shrink-0 font-label-sm text-label-sm">
                <button className="px-2.5 py-1 rounded bg-surface-bright text-tertiary font-body-medium hover:bg-tertiary/10 transition-colors" type="button" onClick={() => setActiveNav("Dashboard")}>Retry Sync</button>
                <span className="text-outline">|</span>
                <button className="px-2.5 py-1 rounded bg-surface-bright text-on-surface-variant font-body-medium hover:bg-surface-container-high transition-colors" type="button" onClick={() => setActiveNav("Activity Log")}>View Cached Operations (14)</button>
              </div>
            </aside>

            <section className="flex flex-col md:flex-row md:items-end justify-between gap-space-md pb-space-md border-b border-surface-container-highest">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5"><h1 className="font-headline text-[26px] md:text-[28px] leading-[1.15] text-on-surface font-semibold tracking-[-0.025em]">Rescue Operations Dashboard</h1><span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-primary/20 bg-primary-container/80 text-primary font-label text-[10px] leading-none font-bold uppercase tracking-[0.09em]"><span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />Live Feed</span></div>
                <p className="font-body text-[13px] leading-relaxed text-on-surface-variant max-w-2xl">Monitor incoming reports, coordinate field teams and manage active animal rescue operations.</p>
                <div className="flex flex-wrap items-center gap-x-2 text-on-surface-variant font-label text-[11px] leading-4 pt-1"><span>Last updated: 2 minutes ago</span><span className="text-outline-variant">•</span><span>Location: Kolkata, West Bengal</span><span className="text-outline-variant">•</span><span>Municipal Ward 1–28 Grid</span><span className="text-outline-variant">•</span><span className="font-semibold text-primary">Rescue Operations</span></div>
              </div>
              <div className="flex items-center gap-space-sm shrink-0">
                <button className="h-10 px-3.5 rounded-lg border border-outline bg-surface-bright text-on-surface font-body-medium text-[13px] hover:bg-surface-container-low hover:border-outline-variant transition-colors" type="button" onClick={() => setActiveNav("Incoming Cases")}>View All Cases</button>
                <button className="flex items-center gap-2 h-10 px-3.5 rounded-lg bg-primary text-on-primary font-body-medium text-[13px] hover:bg-on-primary-fixed-variant transition-colors shadow-sm" type="button" onClick={() => { setModalConfig(NEW_ACTION_CONFIG["New Case"]); setModalOpen(true); }}><Icon n="add_circle" c="text-[17px]" /><span>New Rescue Operation</span></button>
              </div>
            </section>

            <Card>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 divide-y lg:divide-y-0 lg:divide-x divide-surface-container-highest">
                {liveMetrics.map(([l, v, b, bc, sub]) => (
                  <div key={l} className="p-space-md flex flex-col justify-between">
                    <span className="font-label text-label text-on-surface-variant uppercase tracking-wider">{l}</span>
                    <div className="mt-2 flex items-baseline gap-2"><span className="font-display text-display text-on-surface font-bold">{v}</span><span className={`px-1.5 py-0.5 rounded font-label-sm text-label-sm ${bc}`}>{b}</span></div>
                    <span className="font-label-sm text-label-sm text-on-surface-variant mt-1">{sub}</span>
                  </div>
                ))}
              </div>
            </Card>

            <section className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg"><MapPanel onAction={notify} /><PriorityPanel onAction={notify} /></section>
            <IncomingTable onViewAll={() => setActiveNav("Incoming Cases")} onAction={notify} extraCases={extraCases} assignedIds={assignedIds} onAssign={handleAssign} />
            <Logistics onAction={notify} />
            <Services onAction={notify} />
            <Ledger />

            <footer className="w-full bg-[#061e16] text-[#A0D1BB] px-space-md py-3 rounded-lg flex flex-col md:flex-row items-center justify-between gap-2 text-label-sm font-label-sm border border-[#164436]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-surface-dim"><span className="font-bold text-on-primary">PashuSahay Rescue Network</span><span>•</span><span>Registered SPCA Partner</span><span>•</span><span>Reg: WB/2016/00412</span><span>•</span><span>Jurisdiction: Kolkata Municipal Corporation (Wards 1–50)</span></div>
              <div className="flex items-center gap-4 shrink-0 text-primary-fixed"><span className="flex items-center gap-1"><Icon n="podcasts" c="text-[14px]" /><span>Field VHF: 156.800 MHz</span></span><span>•</span><span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-primary-fixed animate-pulse" /><span>1962 Telemetry Gateway Active</span></span></div>
            </footer>
          </div>
          ) : (
          <SectionRouter
            activeNav={activeNav}
            onNavigate={setActiveNav}
            onAction={notify}
            onNew={openNew}
            extraCases={extraCases}
            assignedIds={assignedIds}
            onAssign={handleAssign}
          />
          )}
        </main>
      </div>
      <NewCaseModal open={modalOpen} onClose={() => setModalOpen(false)} onSubmit={createCase} onGenericSubmit={handleGenericSubmit} config={modalConfig} />
      {toast && (
        <div role="status" aria-live="polite" className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[80] max-w-[420px] bg-on-surface text-surface px-4 py-2.5 rounded-xl shadow-xl font-body text-body flex items-center gap-2">
          <Icon n="check_circle" c="text-[18px] text-primary-fixed shrink-0" />
          <span className="flex-1">{toast}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss notification" className="text-surface-dim hover:text-surface transition-colors">
            <Icon n="close" c="text-[16px]" />
          </button>
        </div>
      )}
    </div>
  );
}

return RescueOperationsDashboard;
})();

/* ============================= MOBILE VIEW ============================= */
const MobileEngions = (() => {
const CSS = `.pb-safe{padding-bottom:env(safe-area-inset-bottom,0px)}.pt-safe{padding-top:env(safe-area-inset-top,0px)}.no-scrollbar::-webkit-scrollbar,::-webkit-scrollbar{display:none}body{margin:0;overscroll-behavior:none} *{scrollbar-width:none} *::-webkit-scrollbar{display:none}`;
const U = "https://lh3.googleusercontent.com/aida-public/";
const IMG = {
  cam: U + "AB6AXuD3MrPNiM-tTRaIrlvsC-M-z7Zic_e7BZqcVkB6MGn_ZfQZgtbflKDdhUsnv9ZNoWsh6A-88eHFjKjZsexNAr8DCSZ6fttka3LWMKOf_6jyzNn7hab3DjN1ISIH0gyhBfwpDfvA2gXLCfuB0O5QNnQxF-FTq4FaxFpCNSOtYs90Cghi3vpLfEi4gRcRY7rOzPmr8xgeHywPZpASJ6i0xKHPWVmjxC9R-PsFhw4dhsF4-8hjZnn3QjnW",
  hero: U + "AB6AXuBWLKepOE3lCfDzaYiywwEaw3gCPBrZw7HsrxT9lVPfhuaIhMDNo1zEfUPDOLgMe9kYMpmQx26p8uGJisUpffUIVLeHxWYQs85Auk9uDwxGSHbOSNnBKB_zoB0OOUZ-cpzqyoiJx03sUwVXcMy3KNTcO9bjfbZZZLrVnGTgR0KanxS3w2zH34V4u7ggURfa7OOM7Lkgi6KiCNkxstIwKEqielDepowAcqXg61s1I7ORTwdn4qQjyCwO",
  c1: U + "AB6AXuCD68Ea7WoRnGeHU13dezAZTNIR6qP-FrC7_QS8Kw1wKqUtvQJKE0vqNChXUuUUmC9Eis7h7MKl5nE5lpuCfeNZ6N2ruJdOVK5Jb-TNw488Z5-ViNF6mV82DyyOj_wfWeG2L4CzAKpzH2Z7nxLJWE0YjDBdc2-RPnZsNIuUYczG0CgdNZH37JePobMJsmlSwIVRTb1ILfMe1UvsH-3Ou-L1xxENGIQbjXDtK9Zh-lcoko9G4_hY6LLP",
  c2: U + "AB6AXuAaKZR_louwAx0qm7wJzv_7PPa8ndgYo_MZihaL2ZtkGBcbVFjTfguKg_3Y2y1XCjBYzmY_GTZ_UTYwdKzD10ftcTTg2PkF20PkSuWoCEN_XjXIx9H06l-69_VNIzI48vLw-z-VRhzXpVYyQpganremNLe-0TXGAatwIMDkLwHJCXga7nZj6OCvOQQ3ozk5R8SFX1E7xHVRiEFf6DY8tVvG1nI3sII91dKSBzSL_GYiDcOSPh4_L0YX",
  c3: U + "AB6AXuCNt2KzwWHZWBOLeMDIxZaj2XXjIjK2PWcWrddefxigJZnPplUXHboo7VNFiaza6TZAUUOV2yClnBcF8WtbM2GrTMPKDzw2Q0DsJ9FQLXtOBJ5KU2U23m8UdHAmmzsNt8cQV3ABpO4r-basrTdpAXXEqje3KZNqKwNetJcUZBdGc7vkPk_QBys05byPnWJWuwKfqwgdEH35LUDynNlyWPbyo7D1MugHvrYDk3SdyOUuGMonJWePU_J4",
  c4: U + "AB6AXuApwsdLKu2TT4UQTm5dvekAphpvVnVF1zyxhbIILoAs8ByKZ8BT5Ow1YYRmC4aAAWRjKzl-ULvWiMu0ZZ0TMPZklnoNrhJLzmIfN4Fty_Kw8ixLm4AOL-DulUCi5ILBmNe2tfW6w3pVjrde8C9x69_LFi4wI4Ul6AnjtAuI_1M5HiJy9aBqN-Yc4u-6AuCURzt3Zz5NkN5nBP4RLu-ULVwPs2Llkr3cLDImIB7OBAK_kxx4U948C3f_",
  det: U + "AB6AXuCV6cuqVQbGwMy_8UQce38F3kdxZKUBo6RI4DVjsh2CUMy4BRmn1ia-UymF7Z3CM7lY5elSDNN-ndvOZj_UjTnsfYVepd1Wmw_3-0HnjcxbVxliVRByz9EIgqQygteUBfN6NNNFNDD5qtTffrOI6p8RQ4a6axGPy3k6fubZvgNkZX24AB7WoqCdan85Q1ki03MpbeQ5jtzlNut6KYJMaATpynUEBUsxFw7Sv5RFEUZsoiKwLjAiCtvy",
};

/* ------------------------------ helpers ------------------------------ */
const Icon = ({ n, c = "" }) => <span className={`material-symbols-outlined ${c}`}>{n}</span>;
const FIX = "fixed left-1/2 -translate-x-1/2 w-full max-w-[430px]";
const Card = ({ className = "", children }) => <section className={`bg-surface-bright rounded-lg shadow-sm ${className}`}>{children}</section>;
const Badge = ({ c, children }) => <span className={`font-label-sm text-label-sm px-2 py-0.5 rounded ${c}`}>{children}</span>;
/* In-page feedback so every control does something visible (no native alerts). */
const notify = (message) => {
  if (!message) return;
  try {
    window.dispatchEvent(new CustomEvent("pashu-mobile-toast", { detail: String(message) }));
  } catch (e) { /* non-browser environments */ }
};
const downloadCsvMobile = (filename, rows) => {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/* -------------------------------- data -------------------------------- */
const tabs = [["home", "Home", "shield"], ["cases", "Cases", "emergency"], ["map", "Map", "map"], ["teams", "Teams", "group"], ["more", "More", "apps"]];

const quick = [
  ["New Intake", "add_circle", "bg-primary text-on-primary hover:bg-on-primary-container", "bg-white/10 group-hover:bg-white/20", ""],
  ["SOS Dispatch", "e911_emergency", "bg-error text-on-error hover:opacity-95", "bg-white/15 animate-pulse", ""],
  ["Ambulance", "airport_shuttle", "bg-secondary-container text-on-secondary-container hover:bg-secondary-fixed", "bg-secondary/15", "text-secondary"],
  ["Tele-Triage", "medical_services", "bg-surface-bright text-on-surface hover:bg-surface-dim", "bg-tertiary-fixed", "text-tertiary"],
];
const census = [
  ["Incoming", "12", "+3", "bg-surface", "text-on-surface-variant", "text-on-surface", "text-primary font-bold"],
  ["Critical SOS", "04", null, "bg-error-container", "text-on-error-container font-semibold", "text-error", ""],
  ["Active Run", "07", "field", "bg-secondary-container", "text-secondary font-semibold", "text-on-secondary-container", "text-secondary font-medium"],
  ["Squads", "5", "/8", "bg-surface", "text-on-surface-variant", "text-primary", "text-on-surface-variant"],
];
const infra = [["local_shipping", "text-secondary", "3 Ready", "Vehicles"], ["local_hospital", "text-tertiary", "4 Queued", "Vet Ref"], ["pets", "text-primary", "18 Beds", "Shelter Open"]];
const roster = [
  ["SS", "bg-primary-container text-on-primary-container", "Dr. Suniti Sen", "On Duty", "bg-primary text-on-primary", "Chief Surgeon • Trauma OT Polyclinic", "call", "text-primary"],
  ["AM", "bg-secondary-container text-on-secondary-container", "Arjun Mukherjee", "En Route", "bg-secondary-container text-on-secondary-container", "Lead Para-Vet • Unit 04 (Canine Spec)", "chat", "text-secondary"],
  ["RB", "bg-tertiary-fixed text-on-tertiary-fixed", "Rohan Banerjee", "Shelter Ward", "bg-surface-dim text-on-surface-variant", "Critical Inpatient Triage (18 Beds Open)", "call", "text-on-surface"],
];

const chips = [
  ["all", "All", "12", "bg-surface-bright/20 text-on-primary"],
  ["critical", "Critical", "4", "bg-error-container text-on-error-container font-semibold", "bg-error"],
  ["high", "High", "3", "bg-surface-dim text-on-surface-variant", "bg-tertiary"],
  ["medium", "Medium", "3", "bg-surface-dim text-on-surface-variant"],
  ["unassigned", "Unassigned", "5", "bg-error text-on-error", null, "warning"],
  ["assigned", "Assigned", "7", "bg-primary-container text-on-primary-container"],
  ["vet", "Under Vet Care", "4", "bg-secondary-container text-secondary"],
];

const cases = [
  { id: "01482", dossier: true, tags: ["critical", "assigned"], bar: "bg-error", src: ["bolt", "Citizen Direct SOS", "text-error"], time: "11:42 AM (6m ago)",
    badges: [["CRITICAL", "bg-error text-on-error font-bold uppercase tracking-wider"], ["Assigned / En Route", "bg-secondary-container text-secondary font-semibold"]],
    icon: ["pets", "text-primary"], animal: "Canine", sub: "(Indie Dog, ~18kg)", img: IMG.c1,
    box: ["medical_services", "text-error", "bg-error-container text-on-error-container", "Trauma:", "Compound tibia-fibula fracture, pulsatile arterial hemorrhage. Vehicular collision on transit corridor.", ""],
    geo: [["pin_drop", "text-primary", "Shyambazar 5-Point Crossing, Ward 12", "text-on-surface font-medium", "0.8 km away", "text-primary font-bold bg-primary-container px-1.5 py-0.5 rounded"], ["airport_shuttle", "text-secondary", "Field Unit 04 (Arjun M.) • AMB-02", "", "ETA 4 min", "text-secondary font-semibold"]],
    acts: [["View Dossier", "visibility", "flex-1 py-2 bg-primary text-on-primary font-bold hover:bg-on-primary-container", true], ["Call Unit", "call", "px-3 py-2 bg-secondary-container text-secondary font-semibold hover:bg-secondary hover:text-on-secondary"], ["", "navigation", "w-9 h-9 bg-surface-dim text-on-surface-variant hover:bg-surface-container-highest"]] },
  { id: "01479", tags: ["critical", "assigned"], bar: "bg-error", src: ["local_police", "Traffic Police Dispatch", "text-secondary"], time: "11:15 AM (33m ago)",
    badges: [["EMERGENCY", "bg-error text-on-error font-bold uppercase tracking-wider"], ["At Location / Securing", "bg-primary-container text-on-primary-container font-semibold"]],
    icon: ["cruelty_free", "text-tertiary"], animal: "Bovine", sub: "(Indigenous Cow, ~380kg)", img: IMG.c2,
    box: ["error_med", "text-tertiary", "bg-surface-dim text-on-surface", "Condition:", "Downer cow presentation, suspected pelvic impact trauma, severe heat dehydration. Recumbent blocking left carriageway.", "text-on-surface-variant"],
    geo: [["pin_drop", "text-primary", "Kestopur Bridge Incline, VIP Road", "text-on-surface font-medium", "2.4 km away", "text-on-surface-variant bg-surface-dim px-1.5 py-0.5 rounded"], ["rv_hookup", "text-primary", "Heavy Bovine Squad (Hydraulic Van 01)", "", "On Scene", "text-primary font-semibold"]],
    acts: [["View Dossier", "visibility", "flex-1 py-2 bg-surface-dim text-on-surface font-bold hover:bg-surface-container-highest"], ["Update Status", "assignment_turned_in", "flex-1 py-2 bg-primary text-on-primary font-bold hover:bg-on-primary-container"]] },
  { id: "01495", tags: ["high", "unassigned"], ring: true, bar: "bg-tertiary", src: ["volunteer_activism", "Feeder Network Call", "text-tertiary"], time: "11:38 AM (10m ago)",
    badges: [["HIGH PRIORITY", "bg-tertiary text-on-tertiary font-bold uppercase tracking-wider"], ["Unassigned • Action Needed", "bg-error-container text-error font-bold animate-pulse"]],
    icon: ["pest_control_rodent", "text-primary"], animal: "Canine Litter", sub: "(4 Pups, ~10 days old)", img: IMG.c3,
    box: ["flood", "text-error", "bg-surface-dim text-on-surface", "Urgent Alert:", "Open stormwater drain breach with rising water runoff. Severe neonate hypothermia risk, mother dog untraceable.", "text-on-surface-variant"],
    geo: [["pin_drop", "text-primary", "Baghbazar Circular Rail Platform, North Track", "text-on-surface font-medium", "1.2 km away", "text-primary font-bold bg-primary-container px-1.5 py-0.5 rounded"], ["person_off", "", "No Squad Assigned Yet", "", "Immediate Dispatch", "", "text-error font-semibold"]],
    acts: [["Assign Team Now", "person_add", "flex-1 py-2.5 bg-primary text-on-primary font-bold shadow-sm hover:bg-on-primary-container"], ["Dossier", "", "px-3 py-2.5 bg-surface-dim text-on-surface font-medium hover:bg-surface-container-highest"]] },
  { id: "01488", tags: ["medium", "vet"], bar: "bg-secondary", src: ["location_city", "Municipal Ward Call", "text-on-surface-variant"], time: "10:50 AM",
    badges: [["MEDIUM", "bg-secondary-container text-secondary font-bold uppercase tracking-wider"], ["Veterinary Transfer", "bg-surface-dim text-on-surface-variant font-semibold"]],
    icon: ["egg_alt", "text-primary"], animal: "Caprine", sub: "(Bengal Goat, Female)", img: IMG.c4,
    plain: ["Status:", "Deep canine bite laceration on cervical region; hemostasis achieved on-site. Transferred for surgical debridement and rabies titration."],
    geo: [["pin_drop", "text-primary", "Rajarhat Main Road • Transit Corridor", "text-on-surface", "3.1 km away", "text-on-surface-variant"], ["two_wheeler", "", "Bike Squad 02 → Belgachia State Clinic", "", "Transit 12m", "text-on-surface-variant", "text-secondary font-medium"]],
    acts: [["View Dossier", "", "flex-1 py-2 bg-surface-dim text-on-surface font-semibold hover:bg-surface-container-highest"], ["Transfer Slip", "receipt_long", "flex-1 py-2 bg-secondary-container text-secondary font-semibold hover:bg-secondary hover:text-on-secondary"]] },
  { id: "01465", tags: ["medium"], routine: true, bar: "bg-outline", src: [null, "Volunteer Rescue", "text-on-surface-variant"], time: "09:12 AM",
    badges: [["ROUTINE", "bg-surface-dim text-on-surface-variant font-bold uppercase tracking-wider"], ["Treated & Monitored", "bg-primary-container text-on-primary-container font-semibold"]],
    icon: ["raven", "text-primary"], animal: "Avian", sub: "(Black Kite Raptor)",
    plain: [null, "Glass-coated manja kite thread entrapment on right wing. Feathers carefully disentangled, antiseptic applied, test flight successful in aviary."] },
];

const stages = [
  ["01. Citizen Report Received", "11:42 AM", "Geo-tagged photographic evidence logged by bystander"],
  ["02. Incident Triaged & Verified", "11:45 AM", "Validated by Central Coordinator Dr. S. Roy"],
  ["03. Priority Assigned: Critical", "11:46 AM", "Code Red Protocol: Immediate dispatch authorized", "text-error font-medium"],
  ["04. Field Team Assigned", "11:48 AM", "Unit 04 acknowledged and locked route"],
  ["05. Team En Route", "11:50 AM", "Navigated via Central Ave at 42 km/h avg"],
  ["06. On-Site Stabilization", "ACTIVE NOW", "Hemorrhage control, bilateral limb splint, and initial IV fluids in progress."],
  ["07. Animal Secured in Ambulance", "Queued", "Hydraulic stretcher transfer into AMB-02"],
  ["08. Transit to Veterinary Hospital", "Queued", "Direct routing to WBUAFS Belgachia Minor OT 1"],
  ["09. Shelter Admission & Handover", "Queued", "Post-op intake to PashuSahay Isolation Bay 04"],
  ["10. Post-Op Recovery & Case Closed", "Pending", "Vaccination, sterilization recovery, street re-integration"],
];
const deploy = [
  ["medical_services", "bg-primary text-on-primary", "Field Unit 04", "Arjun Mukherjee (Para-Vet) • Tapan Ghosh", ["call", "bg-primary text-on-primary"]],
  ["ambulance", "bg-secondary-container text-secondary", "Ambulance 02 (AMB-02)", "Trauma Splint Kit • Hoist Active", ["radio", "bg-secondary text-on-secondary"]],
  ["local_hospital", "bg-tertiary-fixed text-on-tertiary-fixed", "WBUAFS Belgachia Veterinary Hospital", "Partner Apex OT Alerted • ETA: 8 mins post-loading"],
  ["roofing", "bg-primary-container text-on-primary-container", "PashuSahay Central Shelter Bidhannagar", "Post-Op Isolation Bay 04 Reserved"],
];
const vitals = [["Heart Rate", "142 bpm", "Elevated", "text-error"], ["Respiration", "36 bpm", "Rapid/Shallow", "text-tertiary"], ["Body Temp", "37.8 °C", "Normal range", "text-primary"]];

/* ---------------------- Drive content → view models ---------------------- */
const TONE_TEXT = { primary: "text-primary", secondary: "text-secondary", tertiary: "text-tertiary", error: "text-error", neutral: "text-on-surface-variant" };
const TONE_BG = { primary: "bg-primary text-on-primary", secondary: "bg-secondary-container text-secondary", tertiary: "bg-tertiary-fixed text-on-tertiary-fixed", neutral: "bg-primary-container text-on-primary-container" };
const CENSUS_TONES = {
  primary: ["bg-surface", "text-on-surface-variant", "text-primary", "text-on-surface-variant"],
  error: ["bg-error-container", "text-on-error-container font-semibold", "text-error", ""],
  secondary: ["bg-secondary-container", "text-secondary font-semibold", "text-on-secondary-container", "text-secondary font-medium"],
  neutral: ["bg-surface", "text-on-surface-variant", "text-on-surface", "text-primary font-bold"],
};
const ROSTER_TONES = {
  primary: ["bg-primary-container text-on-primary-container", "bg-primary text-on-primary", "text-primary"],
  secondary: ["bg-secondary-container text-on-secondary-container", "bg-secondary-container text-on-secondary-container", "text-secondary"],
  tertiary: ["bg-tertiary-fixed text-on-tertiary-fixed", "bg-tertiary-fixed text-on-tertiary-fixed", "text-tertiary"],
  neutral: ["bg-surface-dim text-on-surface-variant", "bg-surface-dim text-on-surface-variant", "text-on-surface"],
};
const PRIORITY_TONES = {
  critical: ["bg-error", "bg-error text-on-error font-bold uppercase tracking-wider", false],
  high: ["bg-tertiary", "bg-tertiary text-on-tertiary font-bold uppercase tracking-wider", true],
  medium: ["bg-secondary", "bg-secondary-container text-secondary font-bold uppercase tracking-wider", false],
  low: ["bg-outline", "bg-surface-dim text-on-surface-variant font-bold uppercase tracking-wider", false],
};

function mapCensus(items) {
  if (!Array.isArray(items) || !items.length) return census;
  return items.map((it) => {
    const [bg, lc, vc, xc] = CENSUS_TONES[it.tone] || CENSUS_TONES.neutral;
    return [it.label, it.value, it.hint || null, bg, lc, vc, xc];
  });
}
function mapInfra(items) {
  if (!Array.isArray(items) || !items.length) return infra;
  return items.map((it) => [it.icon, TONE_TEXT[it.tone] || TONE_TEXT.primary, it.label, it.sub]);
}
function mapRoster(items) {
  if (!Array.isArray(items) || !items.length) return roster;
  return items.map((it) => {
    const [av, tag, ac] = ROSTER_TONES[it.tone] || ROSTER_TONES.neutral;
    return [it.initials, av, it.name, it.tag, tag, it.role, it.action || "call", ac];
  });
}
function mapCases(items) {
  if (!Array.isArray(items) || !items.length) return cases;
  return items.map((c) => {
    const [bar, badge, ring] = PRIORITY_TONES[c.priority] || PRIORITY_TONES.medium;
    const routine = c.routine || c.priority === "low";
    return {
      id: c.id,
      tags: c.tags || [],
      routine,
      ring,
      bar,
      src: [c.sourceIcon || null, c.source || "Field Report", c.sourceIcon === "bolt" ? "text-error" : "text-on-surface-variant"],
      time: c.time || "",
      badges: [[String(c.priority || "medium").toUpperCase(), badge], [c.status || "Open", "bg-surface-dim text-on-surface-variant font-semibold"]],
      icon: ["pets", "text-primary"],
      animal: c.animal || "Animal",
      sub: c.sub || "",
      img: c.image ? IMG[c.image] : IMG.c1,
      plain: ["Status:", c.condition || ""],
      geo: [
        ["pin_drop", "text-primary", c.location || "Kolkata", "text-on-surface font-medium", c.distance || "", "text-primary font-bold bg-primary-container px-1.5 py-0.5 rounded"],
        ["airport_shuttle", "text-secondary", c.unit || "Unassigned", "", c.eta || "", "text-secondary font-semibold"],
      ],
      acts: [["View Dossier", "visibility", "flex-1 py-2 bg-primary text-on-primary font-bold hover:bg-on-primary-container", true], ["Update Status", "assignment_turned_in", "flex-1 py-2 bg-surface-dim text-on-surface font-bold hover:bg-surface-container-highest"]],
    };
  });
}
function mapTeams(items) {
  if (!Array.isArray(items) || !items.length) return roster;
  return items.map((it) => {
    const [av, tag, ac] = ROSTER_TONES[it.tone] || ROSTER_TONES.neutral;
    return [it.initials, av, it.name, it.status, tag, it.sub, it.action || "call", ac];
  });
}
function mapCoverage(items) {
  const fallback = [["North", "3", "text-primary"], ["Central", "2", "text-secondary"], ["South", "3", "text-tertiary"]];
  if (!Array.isArray(items) || !items.length) return fallback;
  return items.map((it) => [it.zone, String(it.count), TONE_TEXT[it.tone] || "text-primary"]);
}
function mapMore(items) {
  if (!Array.isArray(items) || !items.length) return moreItems;
  return items.map((it) => [it.icon, TONE_TEXT[it.tone] || "text-primary", it.label, it.sub, it.key]);
}
function mapDeploy(items) {
  if (!Array.isArray(items) || !items.length) return deploy;
  const action = { call: ["call", "bg-primary text-on-primary"], radio: ["radio", "bg-secondary text-on-secondary"] };
  return items.map((it) => [it.icon, TONE_BG[it.tone] || TONE_BG.primary, it.title, it.sub, it.action ? action[it.action] : undefined]);
}
function mapVitals(items) {
  if (!Array.isArray(items) || !items.length) return vitals;
  return items.map((v) => [v.label, v.value, v.status, TONE_TEXT[v.tone] || "text-primary"]);
}
function mapStages(items) {
  if (!Array.isArray(items) || !items.length) return stages;
  return items.map((s) => [s.title, s.time, s.sub, s.subc]);
}

/* ------------------------------ chrome ------------------------------ */
const mobileNotifs = [
  ["emergency", "bg-error-container text-error", "Critical case #01482 escalated", "Triage Desk • 2 min ago"],
  ["local_shipping", "bg-secondary-container text-secondary", "AMB-03 en route to Shyambazar", "Dispatch • 6 min ago"],
  ["warning", "bg-tertiary-container text-tertiary", "Connectivity degraded in Rajarhat", "Network • 12 min ago"],
  ["medical_services", "bg-primary-container text-primary", "ICU bed confirmed at Belgachia", "Partner Hospital • 18 min ago"],
];

function Header({ onBack, onOpen = () => {}, onSync = () => {}, syncing = false, driveOnline = false, drive, screen = "home", go = () => {} }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [zoneOpen, setZoneOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [zone, setZone] = useState("Kolkata • North Sector");
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setMenuOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const signOut = () => {
    void endSession(window.location.origin + window.location.pathname);
  };
  const desktopView = () => {
    const refresh = () => setTimeout(() => window.dispatchEvent(new Event("resize")), 0);
    window.addEventListener("hashchange", refresh, { once: true });
    window.location.hash = "ngo?view=desktop";
    refresh();
  };
  const navTo = (s, panel) => { setMenuOpen(false); go(s, panel); };

  const searchCases = mapCases(drive?.cases?.cases);
  const results = q.trim()
    ? searchCases.filter((c) => `${c.id} ${c.animal} ${c.sub} ${c.geo?.[0]?.[2] || ""}`.toLowerCase().includes(q.toLowerCase())).slice(0, 8)
    : [];

  if (onBack)
    return (
      <header className={`${FIX} top-0 z-50 pt-safe bg-surface/90 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)]`}>
        <div className="h-16 px-margin flex items-center justify-between">
          <div className="flex items-center gap-space-sm"><button aria-label="Go Back" onClick={onBack} className="w-11 h-11 flex items-center justify-center text-on-surface hover:text-primary transition-colors"><Icon n="arrow_back" c="text-[24px]" /></button><h1 className="font-headline text-[18px] leading-6 text-on-surface font-semibold tracking-[-0.02em] truncate">Case Details</h1></div>
          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center ring-2 ring-outline/30"><Icon n="person" c="text-on-primary text-[18px]" /></div>
        </div>
      </header>
    );
  return (
    <header className={`${FIX} top-0 z-50 pt-safe bg-surface/90 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)]`}>
      <div className="h-28 flex flex-col justify-between">
        <div className="flex items-center justify-between px-margin h-16">
          <button aria-label="Open navigation menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} className="w-11 h-11 flex items-center justify-center text-on-surface hover:text-primary transition-colors shrink-0"><Icon n="menu" c="text-[24px]" /></button>
          <div className="flex flex-col items-center text-center min-w-0 flex-1 px-1">
            <div className="flex items-center gap-1 max-w-full"><span className="font-headline text-[16px] leading-5 text-primary tracking-[-0.02em] font-semibold truncate">PashuSahay</span><span className="font-label text-[9px] leading-none px-1.5 py-1 rounded bg-primary-container text-on-primary-container font-bold uppercase tracking-[0.1em] shrink-0">OPS</span></div>
            <span className="font-label text-[10px] leading-4 text-on-surface-variant font-medium tracking-[0.02em] w-full truncate">NGO Rescue Operations</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button aria-label="Language" title="22 official languages" onClick={() => go("more", "language")} className="h-11 px-1 flex items-center gap-0.5 text-stone-700 hover:text-on-surface transition-colors shrink-0">
              <span className="text-[13px] leading-none">🌐</span><span className="text-[11px] font-semibold">22</span><span className="text-[9px] opacity-70">▾</span>
            </button>
            <button aria-label="Search" onClick={() => { setSearchOpen(true); setNotifOpen(false); }} className="w-9 h-11 flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors shrink-0"><Icon n="search" c="text-[21px]" /></button>
            <button aria-label="Notifications" className="relative w-9 h-11 flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors shrink-0" onClick={() => setNotifOpen(true)}><Icon n="notifications" c="text-[21px]" /><span className="absolute top-2.5 right-1.5 w-2 h-2 rounded-full bg-error ring-2 ring-surface" /></button>
            <button aria-label="Open profile and settings" onClick={() => go("more")} className="w-8 h-8 rounded-full bg-primary flex items-center justify-center ring-2 ring-outline/30 shrink-0" title="NGO Control Room"><Icon n="person" c="text-on-primary text-[18px]" /></button>
          </div>
        </div>
        <div className="h-12 bg-surface-dim/70 px-margin flex items-center justify-between gap-space-xs">
          <button onClick={() => { setZoneOpen(true); setNotifOpen(false); setSearchOpen(false); }} className="flex items-center gap-1.5 min-w-0 hover:text-primary transition-colors" aria-label="Change operating zone"><span className="w-2 h-2 rounded-full bg-primary animate-pulse shrink-0" /><span className="font-label text-label-sm text-on-surface-variant truncate font-medium">Ops Active • {zone}</span><Icon n="expand_more" c="text-[16px] text-on-surface-variant shrink-0" /></button>
          <div className="flex items-center gap-1 shrink-0"><span className="font-label text-label-sm text-tertiary font-medium">Local • Offline</span><button type="button" disabled title="Cloud sync is disabled in this offline build" className="font-label text-label-sm text-secondary font-semibold uppercase ml-1 px-1 py-0.5 rounded opacity-60 cursor-not-allowed">Sync Off</button></div>
        </div>
      </div>

      {searchOpen && (
        <div className={`${FIX} top-0 bottom-0 z-[70] bg-surface flex flex-col`}>
          <div className="h-16 px-margin flex items-center gap-2 border-b border-outline shrink-0">
            <button aria-label="Close search" onClick={() => { setSearchOpen(false); setQ(""); }} className="w-10 h-10 flex items-center justify-center text-on-surface"><Icon n="arrow_back" c="text-[22px]" /></button>
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search cases, animals, locations…"
              className="flex-1 h-10 px-3 rounded-lg bg-surface-container-low border border-outline text-on-surface placeholder:text-on-surface-variant font-body text-body focus:outline-none focus:border-primary"
            />
            {q && <button aria-label="Clear" onClick={() => setQ("")} className="w-9 h-9 flex items-center justify-center text-on-surface-variant"><Icon n="close" c="text-[18px]" /></button>}
          </div>
          <div className="p-margin space-y-2 overflow-y-auto">
            {q.trim() && results.map((c) => (
              <button key={c.id} onClick={() => { setSearchOpen(false); setQ(""); onOpen(); }} className="w-full text-left p-3 rounded-lg bg-surface-bright shadow-sm flex items-center justify-between gap-2">
                <span className="min-w-0">
                  <span className="block font-body-medium text-body-medium text-on-surface">#{c.id} • {c.animal} {c.sub}</span>
                  <span className="block font-label-sm text-label-sm text-on-surface-variant truncate">{c.geo?.[0]?.[2] || "Kolkata"}</span>
                </span>
                <Icon n="chevron_right" c="text-[20px] text-on-surface-variant shrink-0" />
              </button>
            ))}
            {q.trim() && results.length === 0 && <p className="py-10 text-center font-body text-body text-on-surface-variant">No cases match “{q}”.</p>}
            {!q.trim() && (
              <div className="pt-2">
                <p className="font-label text-[10px] leading-none text-on-surface-variant uppercase tracking-[0.12em] font-bold mb-2">Quick searches</p>
                <div className="flex flex-wrap gap-2">
                  {["01482", "Canine", "Bovine", "Shyambazar", "Salt Lake"].map((t) => (
                    <button key={t} onClick={() => setQ(t)} className="px-3 py-1.5 rounded-full bg-surface-container-high text-on-surface font-label text-label">{t}</button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {notifOpen && (
        <div className={`${FIX} top-0 bottom-0 z-[70]`}>
          <button aria-label="Close notifications" onClick={() => setNotifOpen(false)} className="absolute inset-0 bg-black/40" />
          <div className="absolute left-0 right-0 bottom-0 bg-surface-bright rounded-t-2xl max-h-[75%] flex flex-col pb-safe">
            <div className="px-margin py-3 border-b border-outline flex items-center justify-between shrink-0">
              <span className="font-headline text-[17px] leading-6 text-on-surface font-semibold tracking-[-0.02em]">Notifications</span>
              <button aria-label="Close" onClick={() => setNotifOpen(false)} className="p-1 text-on-surface-variant"><Icon n="close" c="text-[20px]" /></button>
            </div>
            <div className="divide-y divide-surface-container-highest overflow-y-auto">
              {mobileNotifs.map(([icon, tone, title, meta]) => (
                <button key={title} onClick={() => { setNotifOpen(false); onOpen(); }} className="w-full text-left px-margin py-3 flex items-start gap-2.5 hover:bg-surface-container-low transition-colors">
                  <span className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${tone}`}><Icon n={icon} c="text-[16px]" /></span>
                  <span className="min-w-0"><span className="block font-body-medium text-body-medium text-on-surface">{title}</span><span className="block font-label-sm text-label-sm text-on-surface-variant">{meta}</span></span>
                </button>
              ))}
            </div>
            <button onClick={() => { setNotifOpen(false); onOpen(); }} className="px-margin py-3 border-t border-outline font-label text-label text-primary font-semibold shrink-0">View case queue</button>
          </div>
        </div>
      )}

      {zoneOpen && (
        <div className={`${FIX} top-0 bottom-0 z-[70]`}>
          <button aria-label="Close location selector" onClick={() => setZoneOpen(false)} className="absolute inset-0 bg-black/40" />
          <div className="absolute left-0 right-0 bottom-0 bg-surface-bright rounded-t-2xl flex flex-col pb-safe">
            <div className="px-margin py-3 border-b border-outline flex items-center justify-between shrink-0">
              <span className="font-headline text-[17px] leading-6 text-on-surface font-semibold tracking-[-0.02em]">Operating Zone</span>
              <button aria-label="Close" onClick={() => setZoneOpen(false)} className="p-1 text-on-surface-variant"><Icon n="close" c="text-[20px]" /></button>
            </div>
            <div className="divide-y divide-surface-container-highest">
              {["Kolkata • North Sector", "Kolkata • South Sector", "Howrah • Hooghly", "Rajarhat • New Town"].map((z) => (
                <button key={z} onClick={() => { setZone(z); setZoneOpen(false); notify(`Operating zone set to ${z}`); }} className={`w-full text-left px-margin py-3 flex items-center justify-between hover:bg-surface-container-low transition-colors ${z === zone ? "text-primary font-semibold" : "text-on-surface"}`}>
                  <span className="font-body-medium text-body-medium">{z}</span>
                  {z === zone && <Icon n="check" c="text-[18px]" />}
                </button>
              ))}
            </div>
            <button onClick={() => { setZoneOpen(false); notify("Location permission requested from device GPS"); }} className="px-margin py-3 border-t border-outline font-label text-label text-primary font-semibold flex items-center justify-center gap-1.5 shrink-0"><Icon n="my_location" c="text-[18px]" />Use current GPS location</button>
          </div>
        </div>
      )}

      {menuOpen && (
        <div className={`${FIX} top-0 bottom-0 z-[80]`} role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button aria-label="Close navigation menu" onClick={() => setMenuOpen(false)} className="absolute inset-0 bg-black/40" />
          <aside className="absolute left-0 top-0 bottom-0 w-[284px] max-w-[84%] bg-surface-bright shadow-2xl flex flex-col pt-safe pb-safe">
            <div className="h-16 px-margin flex items-center justify-between border-b border-outline-variant/60 shrink-0">
              <div className="flex items-center gap-2 min-w-0"><div className="w-8 h-8 rounded-lg bg-primary text-on-primary flex items-center justify-center shrink-0"><Icon n="pets" c="text-[18px]" /></div><div className="min-w-0"><p className="font-body-medium text-body-medium text-on-surface font-semibold truncate">PashuSahay</p><p className="font-label-sm text-label-sm text-on-surface-variant truncate">NGO Rescue Ops</p></div></div>
              <button aria-label="Close menu" onClick={() => setMenuOpen(false)} className="w-9 h-9 rounded-lg text-on-surface-variant hover:bg-surface-container-low flex items-center justify-center shrink-0"><Icon n="close" c="text-[20px]" /></button>
            </div>
            <div className="px-margin py-3 bg-surface-container-low flex items-center gap-2.5 shrink-0">
              <div className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center font-label text-label font-bold shrink-0">CR</div>
              <div className="min-w-0"><p className="font-body-medium text-body-medium text-on-surface font-semibold truncate">Control Room</p><p className="font-label-sm text-label-sm text-on-surface-variant truncate">{zone}</p></div>
            </div>
            <div className="flex-1 overflow-y-auto px-margin py-2">
              <p className="font-label text-[10px] text-on-surface-variant uppercase tracking-[0.12em] font-bold mb-1.5">Navigation</p>
              <div className="space-y-0.5">
                {tabs.map(([k, l, ic]) => (
                  <button key={k} onClick={() => navTo(k)} className={`w-full h-11 px-3 rounded-lg flex items-center gap-3 text-left transition-colors ${screen === k ? "bg-primary text-on-primary font-semibold" : "text-on-surface hover:bg-surface-container-low"}`}>
                    <Icon n={ic} c="text-[20px] shrink-0" /><span className="font-body-medium text-body-medium flex-1">{l}</span>{screen === k && <Icon n="chevron_right" c="text-[17px]" />}
                  </button>
                ))}
              </div>
              <p className="font-label text-[10px] text-on-surface-variant uppercase tracking-[0.12em] font-bold mt-4 mb-1.5">Quick links</p>
              <div className="space-y-0.5">
                {[["assessment", "Rescue Reports", "reports"], ["history", "Activity Log", "activity"], ["settings", "Settings", "settings"], ["help", "Help & Support", "help"], ["language", "Language", "language"]].map(([ic, l, panel]) => (
                  <button key={panel} onClick={() => navTo("more", panel)} className="w-full h-10 px-3 rounded-lg flex items-center gap-3 text-left text-on-surface-variant hover:bg-surface-container-low transition-colors"><Icon n={ic} c="text-[19px] shrink-0" /><span className="font-body-medium text-body-medium flex-1">{l}</span></button>
                ))}
              </div>
            </div>
            <div className="border-t border-outline-variant/60 px-margin py-2 shrink-0">
              <button onClick={() => { setMenuOpen(false); desktopView(); }} className="w-full h-10 px-3 rounded-lg flex items-center gap-3 text-on-surface-variant hover:bg-surface-container-low transition-colors"><Icon n="desktop_windows" c="text-[19px]" /><span className="font-body-medium text-body-medium">Desktop View</span></button>
              <button onClick={() => { setMenuOpen(false); signOut(); }} className="w-full h-10 px-3 rounded-lg flex items-center gap-3 text-error hover:bg-error-container transition-colors"><Icon n="logout" c="text-[19px]" /><span className="font-body-medium text-body-medium font-semibold">Sign Out</span></button>
            </div>
          </aside>
        </div>
      )}
    </header>
  );
}

function BottomNav({ screen, go }) {
  return (
    <nav className={`${FIX} bottom-0 z-50 pb-safe bg-surface/90 backdrop-blur-xl shadow-[0_-2px_12px_rgba(0,0,0,0.05)]`}>
      <div className="flex items-center justify-around h-16 px-space-xs">
        {tabs.map(([k, l, ic]) => (
          <a key={k} href="#" aria-current={screen === k ? "page" : undefined} onClick={(e) => { e.preventDefault(); go(k); }} className={`flex flex-col items-center justify-center min-w-[56px] h-12 transition-colors ${screen === k ? "text-primary font-bold" : "text-on-surface-variant hover:text-primary"}`}>
            <Icon n={ic} c="text-[22px]" /><span className="font-label text-label-sm mt-0.5">{l}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}

/* -------------------------------- HOME -------------------------------- */
function Home({ open, go, drive, driveStatus, onSync, syncing }) {
  const home = drive?.home || {};
  const censusRows = mapCensus(home.census);
  const infraRows = mapInfra(home.infrastructure);
  const rosterRows = mapRoster(home.roster);
  const priorityRows = Array.isArray(home.priority) ? home.priority : [];
  const radar = home.radar || {};
  const p0 = priorityRows[0] || {};
  const p1 = priorityRows[1] || {};
  const urgent = priorityRows.length || 2;
  const driveMode = "Local offline";
  const docCount = driveStatus?.counts?.content ?? 0;
  const queued = home.fieldMode?.queued ?? 3;
  const quickAction = (i) => {
    if (i === 0) return open();
    if (i === 1) return notify("SOS broadcast sent to all field units in North Sector");
    if (i === 2) return go("map");
    return notify("Tele-triage line connecting to duty veterinarian…");
  };
  return (
    <div className="flex flex-col w-full px-margin pb-space-xl space-y-space-md">
      <Card className="p-space-sm flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-full bg-primary-container flex items-center justify-center shrink-0"><Icon n="cloud_done" c="text-[16px] text-primary" /></div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1.5"><span className="font-label text-label text-on-surface font-semibold truncate">{driveMode}</span><span className="w-1.5 h-1.5 rounded-full shrink-0 bg-primary" /></div>
            <span className="font-label-sm text-label-sm text-on-surface-variant truncate">{docCount} content docs • {queued} reports queued</span>
          </div>
        </div>
        <button type="button" disabled title="Cloud sync is disabled in this offline build" className="shrink-0 px-2.5 py-1.5 rounded-lg bg-surface-dim text-primary font-label text-label-sm font-semibold flex items-center gap-1 opacity-60 cursor-not-allowed"><Icon n="sync" c="text-[14px]" /><span>Sync Off</span></button>
      </Card>

      <section className="grid grid-cols-4 gap-2">
        {quick.map(([l, ic, cls, circ, icc], i) => (
          <button key={l} onClick={() => quickAction(i)} className={`flex flex-col items-center justify-center p-2 rounded-lg shadow-sm transition-all active:scale-95 text-center group ${cls}`}>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center mb-0.5 ${circ}`}><Icon n={ic} c={`text-[18px] ${icc}`} /></div>
            <span className="font-label-sm text-[10px] font-semibold leading-tight">{l}</span>
          </button>
        ))}
      </section>

      <Card className="p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5"><Icon n="analytics" c="text-[18px] text-primary" /><span className="font-label text-[10px] leading-none font-bold text-on-surface uppercase tracking-[0.12em]">Operational Census</span></div>
          <span className="font-label-sm text-label-sm text-on-surface-variant font-medium">Zone: Kolkata North</span>
        </div>
        <div className="grid grid-cols-4 gap-2 pt-1">
          {censusRows.map(([l, v, x, bg, lc, vc, xc]) => (
            <div key={l} className={`flex flex-col p-2 rounded-lg ${bg}`}>
              <span className={`font-label text-[9px] leading-none uppercase tracking-[0.08em] font-bold ${lc}`}>{l}</span>
              <div className="flex items-baseline gap-1 mt-0.5"><span className={`font-display text-[18px] leading-none font-semibold tabular-nums tracking-[-0.02em] ${vc}`}>{v}</span>{x ? <span className={`font-label-sm text-label-sm ${xc}`}>{x}</span> : <Icon n="priority_high" c="text-[13px] text-error" />}</div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2 pt-0.5">
          {infraRows.map(([ic, c, a, b]) => (
            <div key={b} className="flex items-center gap-1.5 p-2 bg-surface-dim/70 rounded-lg"><Icon n={ic} c={`text-[16px] ${c}`} /><div className="flex flex-col min-w-0"><span className="font-label-sm text-label-sm text-on-surface font-bold leading-none">{a}</span><span className="font-label-sm text-label-sm text-on-surface-variant truncate mt-0.5">{b}</span></div></div>
          ))}
        </div>
      </Card>

      <section className="space-y-space-sm">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-1.5"><span className="relative flex h-2.5 w-2.5"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-error opacity-75" /><span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-error" /></span><h2 className="font-headline text-[15px] leading-5 font-semibold text-on-surface tracking-[-0.01em]">Priority Incident Queue</h2></div>
          <span className="font-label text-[9px] leading-none font-bold uppercase tracking-[0.08em] px-2 py-1 rounded bg-error-container text-on-error-container">{urgent} Urgent</span>
        </div>

        <article className="bg-surface-bright rounded-lg shadow-sm p-4 space-y-3 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-error" />
          <div className="flex items-start justify-between gap-2 pt-0.5">
            <div><div className="flex items-center gap-1.5"><span className="font-label text-label font-bold text-on-surface">#CASE-2026-{p0.id || "01482"}</span><span className="font-label-sm text-label-sm px-1.5 py-0.5 rounded bg-error text-on-error font-bold uppercase">{p0.priority || "CRITICAL"}</span></div><p className="font-body-medium text-body-medium font-semibold text-on-surface mt-1">{p0.animal || "Canine"} ({p0.sub || "Adult Street Dog, Male"})</p></div>
            <span className="font-label-sm text-label-sm px-2 py-1 rounded bg-error-container text-on-error-container font-bold flex items-center gap-1 shrink-0"><Icon n="progress_activity" c="text-[13px] animate-spin" />ETA {p0.eta || "4m"}</span>
          </div>
          <div className="relative w-full h-36 rounded-lg overflow-hidden bg-surface-dim">
            <img className="w-full h-full object-cover" alt="Rescue worker bandaging an injured community dog" src={IMG.hero} />
            <div className="absolute bottom-2 left-2 bg-on-surface/85 backdrop-blur-sm text-white px-2 py-0.5 rounded font-label-sm text-label-sm font-medium flex items-center gap-1"><Icon n="warning" c="text-[14px] text-tertiary-fixed" />Compound Tibia Fracture • Arterial Laceration</div>
          </div>
          <div className="space-y-1.5 bg-surface p-2.5 rounded-lg">
            <div className="flex items-center justify-between text-on-surface text-label"><div className="flex items-center gap-1.5 min-w-0"><Icon n="near_me" c="text-[16px] text-primary shrink-0" /><span className="font-medium truncate">{p0.location || "Shyambazar 5-Point, Ward 12"}</span></div><span className="font-label-sm text-label-sm font-bold text-primary shrink-0">{p0.distance || "0.8 km"}</span></div>
            <div className="flex items-center justify-between text-on-surface-variant font-label-sm text-label-sm"><div className="flex items-center gap-1 truncate"><Icon n="medical_services" c="text-[15px] text-secondary shrink-0" /><span className="truncate">{p0.unit || "Unit 04 (Para-Vet Arjun M.)"}</span></div><span className="font-semibold text-on-surface shrink-0">{p0.vehicle || "AMB-02 (Rapid)"}</span></div>
          </div>
          <div className="flex items-center gap-2 pt-0.5">
            <button onClick={open} className="flex-1 py-2 px-3 bg-primary text-on-primary rounded-lg font-label text-label font-semibold flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all"><span>Open Case File</span><Icon n="arrow_forward" c="text-[16px]" /></button>
            <button aria-label="Call Field Lead" onClick={() => notify("Calling Field Lead Arjun M. on Unit 04…")} className="w-10 h-10 rounded-lg bg-surface-dim hover:bg-outline text-on-surface flex items-center justify-center shrink-0"><Icon n="call" c="text-[18px]" /></button>
            <button aria-label="Radio Frequency Dispatch" onClick={() => notify("Radio channel 4 open with Unit 04")} className="w-10 h-10 rounded-lg bg-surface-dim hover:bg-outline text-secondary flex items-center justify-center shrink-0"><Icon n="radio" c="text-[18px]" /></button>
          </div>
        </article>

        <article className="bg-surface-bright rounded-lg shadow-sm p-4 space-y-3 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-tertiary" />
          <div className="flex items-start justify-between gap-2 pt-0.5">
            <div><div className="flex items-center gap-1.5"><span className="font-label text-label font-bold text-on-surface">#CASE-2026-{p1.id || "01479"}</span><span className="font-label-sm text-label-sm px-1.5 py-0.5 rounded bg-tertiary-fixed text-on-tertiary-fixed font-bold uppercase">{p1.priority || "EMERGENCY"}</span></div><p className="font-body-medium text-body-medium font-semibold text-on-surface mt-1">{p1.animal || "Bovine"} ({p1.sub || "Indigenous Gir Cow"})</p></div>
            <span className="font-label-sm text-label-sm px-2 py-1 rounded bg-surface-container text-on-surface font-semibold flex items-center gap-1 shrink-0"><span className="w-2 h-2 rounded-full bg-tertiary animate-pulse" />{p1.status || "On Site"}</span>
          </div>
          <div className="bg-surface p-2.5 rounded-lg space-y-1.5 font-label text-label">
            <div className="flex items-start gap-1.5 text-on-surface"><Icon n="emergency_heat" c="text-[16px] text-tertiary shrink-0 mt-0.5" /><span className="text-body-medium font-body-medium">Downer cow syndrome, vehicular collision, recumbent stabilization ongoing.</span></div>
            <div className="flex items-center justify-between text-on-surface-variant font-label-sm text-label-sm pt-1"><div className="flex items-center gap-1 truncate"><Icon n="location_on" c="text-[15px] text-primary shrink-0" /><span className="truncate">{p1.location || "Kestopur Bridge Incline"} ({p1.distance || "2.4 km away"})</span></div><span className="font-semibold text-primary shrink-0">{p1.unit || "Heavy Van 01"} ({p1.vehicle || "Hydraulic"})</span></div>
          </div>
          <div className="flex items-center gap-2 pt-0.5">
            <button onClick={() => notify("Heavy Van 01 hydraulic lift coordination requested")} className="flex-1 py-2 px-3 bg-surface-dim hover:bg-outline text-primary rounded-lg font-label text-label font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-all"><span>Coordinate Van Lift</span><Icon n="engineering" c="text-[16px]" /></button>
            <button onClick={open} className="px-3 py-2 bg-surface-container hover:bg-surface-dim text-on-surface rounded-lg font-label text-label font-semibold flex items-center gap-1 shrink-0"><span>Details</span><Icon n="chevron_right" c="text-[16px]" /></button>
          </div>
        </article>
      </section>

      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between"><div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-full bg-secondary animate-ping" /><h3 className="font-title text-[14px] leading-5 font-semibold text-on-surface tracking-[-0.01em]">Live Sector Dispatch Radar</h3></div><span className="font-label-sm text-label-sm text-on-surface-variant font-medium">{radar.activeMissions || 7} Active Missions</span></div>
        <div className="w-full h-44 rounded-lg bg-gradient-to-br from-[#e4e7e2] to-[#bfdbfe] relative overflow-hidden flex flex-col justify-between p-3">
          <div className="flex items-center justify-between">
            <span className="bg-surface/90 backdrop-blur-md px-2 py-1 rounded font-label-sm text-label-sm font-bold text-primary flex items-center gap-1 shadow-sm"><Icon n="my_location" c="text-[14px]" />{radar.zone || "Kolkata Metro Grid"}</span>
            <span className="bg-error/90 backdrop-blur-md text-white px-2 py-1 rounded font-label-sm text-label-sm font-bold flex items-center gap-1 shadow-sm"><Icon n="warning" c="text-[14px]" />{radar.highPriority || 2} High Priority</span>
          </div>
          <div className="bg-on-surface/85 backdrop-blur-md text-white p-2 rounded-lg flex items-center justify-between shadow-md">
            <div className="flex items-center gap-2 min-w-0"><div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center text-[12px] font-bold">4</div><div className="flex flex-col min-w-0"><span className="font-label-sm text-label-sm font-semibold truncate leading-none">Nearest: {radar.nearest || "Field Unit 04"}</span><span className="font-label-sm text-label-sm text-primary-fixed truncate mt-0.5">{radar.distance || "0.8 km"} • {radar.area || "Shyambazar"}</span></div></div>
            <span className="font-label-sm text-label-sm font-bold bg-primary text-on-primary px-2 py-0.5 rounded">Active</span>
          </div>
        </div>
        <button onClick={() => go("map")} className="w-full py-2 px-3 bg-secondary-container text-on-secondary-container hover:bg-secondary-fixed rounded-lg font-label text-label font-bold flex items-center justify-center gap-1.5 transition-colors"><Icon n="map" c="text-[18px]" /><span>Open Full GIS Ops Tactical Map</span><Icon n="open_in_new" c="text-[16px]" /></button>
      </Card>

      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between"><div className="flex items-center gap-1.5"><Icon n="badge" c="text-[18px] text-primary" /><h3 className="font-title text-[14px] leading-5 font-semibold text-on-surface tracking-[-0.01em]">Daily Field & Duty Roster</h3></div><span className="font-label-sm text-label-sm text-secondary font-semibold">Shift B (08:00 - 18:00)</span></div>
        <div className="space-y-2">
          {rosterRows.map(([ini, ic, name, tag, tc, role, act, actc]) => (
            <div key={name} className="flex items-center justify-between p-2.5 rounded-lg bg-surface">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold font-title-sm text-title-sm shrink-0 ${ic}`}>{ini}</div>
                <div className="flex flex-col min-w-0"><div className="flex items-center gap-1.5"><span className="font-body-medium text-body-medium font-bold text-on-surface truncate">{name}</span><span className={`font-label-sm text-label-sm px-1.5 rounded font-semibold uppercase ${tc}`}>{tag}</span></div><span className="font-label-sm text-label-sm text-on-surface-variant truncate">{role}</span></div>
              </div>
              <button aria-label={`Contact ${name}`} onClick={() => notify(`Contacting ${name}…`)} className={`w-8 h-8 rounded-full bg-surface-dim hover:bg-outline flex items-center justify-center shrink-0 ${actc}`}><Icon n={act} c="text-[16px]" /></button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* -------------------------------- CASES -------------------------------- */
function Cases({ open, drive }) {
  const caseDoc = drive?.cases || {};
  const caseList = mapCases(caseDoc.cases);
  const lead = caseDoc.lead || {};
  const shift = caseDoc.shift || "Shift Alpha";
  const critical = caseDoc.critical ?? 4;
  const [q, setQ] = useState("");
  const [chip, setChip] = useState("all");
  const [sheet, setSheet] = useState(false);
  const [tx, setTx] = useState("idle");
  const [adv, setAdv] = useState(false);
  const [species, setSpecies] = useState("all");
  const [ward, setWard] = useState("all");
  const rows = caseList.filter((c) =>
    (chip === "all" || c.tags.includes(chip)) &&
    (species === "all" || c.animal === species) &&
    (ward === "all" || JSON.stringify(c).includes(ward)) &&
    JSON.stringify(c).toLowerCase().includes(q.toLowerCase().trim())
  );
  const chipCounts = {
    all: caseList.length,
    critical: caseList.filter((c) => c.tags.includes("critical")).length,
    high: caseList.filter((c) => c.tags.includes("high")).length,
    medium: caseList.filter((c) => c.tags.includes("medium")).length,
    unassigned: caseList.filter((c) => c.tags.includes("unassigned")).length,
    assigned: caseList.filter((c) => c.tags.includes("assigned")).length,
    vet: caseList.filter((c) => c.tags.includes("vet")).length,
  };
  const send = () => { setTx("sending"); setTimeout(() => { setTx("done"); setTimeout(() => { setSheet(false); setTx("idle"); }, 600); }, 700); };
  return (
    <div className="flex flex-col w-full pb-16">
      <div className="px-margin pt-space-sm pb-space-xs flex flex-col gap-space-xs">
        <div className="flex items-center justify-between">
          <div><h2 className="font-headline text-[20px] leading-[1.2] text-on-surface font-semibold tracking-[-0.02em]">Incoming Cases & Triage</h2><p className="font-label text-[10px] leading-4 text-on-surface-variant uppercase tracking-[0.1em] font-semibold mt-0.5">Live Incident Ledger • {shift}</p></div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-error-container text-on-error-container"><span className="w-1.5 h-1.5 rounded-full bg-error animate-ping" /><span className="font-label text-[9px] leading-none font-bold uppercase tracking-[0.08em]">{critical} Critical</span></div>
        </div>
        <div className="flex items-center gap-space-sm p-space-sm rounded-xl bg-surface-bright shadow-sm mt-1">
          <div className="relative w-12 h-12 rounded-lg bg-primary-container text-primary grid place-items-center shrink-0"><Icon n="person" c="text-[24px]" /><span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-primary ring-1 ring-surface-bright" /></div>
          <div className="flex flex-col min-w-0 flex-1"><div className="flex items-center justify-between"><span className="font-body-medium text-body-medium text-on-surface font-semibold truncate">{lead.name || "Lead Rescuer Arjun M."}</span><span className="font-label text-label-sm text-secondary font-medium">{lead.vehicle || "AMB-02 Active"}</span></div><span className="font-label text-label-sm text-on-surface-variant truncate">{lead.status || "En route to Shyambazar 5-Point • ETA 4m"}</span></div>
          <button aria-label="Direct Radio Call" onClick={() => notify("Direct radio link opened with Lead Rescuer Arjun M.")} className="w-8 h-8 rounded-full bg-secondary-container text-secondary flex items-center justify-center shrink-0 hover:bg-secondary hover:text-on-secondary transition-colors"><Icon n="phone_in_talk" c="text-[18px]" /></button>
        </div>
        <div className="relative w-full mt-1 flex items-center">
          <Icon n="search" c="absolute left-3 text-[20px] text-on-surface-variant" />
          <input value={q} onChange={(e) => setQ(e.target.value)} className="w-full bg-surface-bright text-on-surface font-body pl-9 pr-20 py-2.5 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-primary placeholder:text-on-surface-variant/70 text-xs" placeholder="Search Case ID, Ward, Species (e.g. #01482)..." type="text" />
          <div className="absolute right-2 flex items-center gap-1">
            {q && <button aria-label="Clear Search" onClick={() => setQ("")} className="text-on-surface-variant hover:text-on-surface p-1"><Icon n="close" c="text-[18px]" /></button>}
            <button aria-label="Filter Options" onClick={() => setAdv(!adv)} aria-expanded={adv} className={`flex items-center justify-center w-7 h-7 rounded transition-colors ${adv ? "bg-primary text-on-primary" : "bg-surface-dim text-on-surface hover:bg-primary-container hover:text-primary"}`}><Icon n="tune" c="text-[16px]" /></button>
          </div>
        </div>
        {adv && (
          <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-surface-bright shadow-sm">
            <label className="flex flex-col gap-1">
              <span className="font-label-sm text-label-sm text-on-surface-variant font-semibold">Species</span>
              <select value={species} onChange={(e) => setSpecies(e.target.value)} className="w-full bg-surface text-on-surface p-2 rounded-lg text-xs focus:ring-2 focus:ring-primary focus:outline-none">
                {["all", "Canine", "Bovine", "Caprine", "Avian"].map((s) => <option key={s} value={s}>{s === "all" ? "All species" : s}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label-sm text-label-sm text-on-surface-variant font-semibold">Ward / zone</span>
              <select value={ward} onChange={(e) => setWard(e.target.value)} className="w-full bg-surface text-on-surface p-2 rounded-lg text-xs focus:ring-2 focus:ring-primary focus:outline-none">
                {[["all", "All zones"], ["Ward 12", "Ward 12"], ["Baghbazar", "Baghbazar"], ["Rajarhat", "Rajarhat"], ["Salt Lake", "Salt Lake"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <button onClick={() => { setSpecies("all"); setWard("all"); }} className="col-span-2 py-1.5 rounded-lg bg-surface-dim text-primary font-label text-label-sm font-semibold">Reset filters</button>
          </div>
        )}
        <div className="flex items-center gap-1.5 overflow-x-auto py-1.5 no-scrollbar -mx-margin px-margin">
          {chips.map(([k, l, n, nc, dot, ic]) => (
            <button key={k} onClick={() => setChip(k)} className={`flex items-center gap-1 px-3 py-1.5 rounded-full font-label text-label-sm shrink-0 transition-transform active:scale-95 ${chip === k ? "bg-primary text-on-primary font-semibold" : `${k === "unassigned" ? "bg-error-container/60 text-on-error-container font-semibold" : "bg-surface-bright text-on-surface font-medium"} shadow-sm`}`}>
              {dot && <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />}{ic && <Icon n={ic} c="text-[14px]" />}<span>{l}</span>
              <span className={`px-1.5 rounded-full text-[10px] ${chip === k ? "bg-surface-bright/20 text-on-primary" : nc}`}>{chipCounts[k] ?? n}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-space-sm px-margin mt-1">
        {rows.map((c) => (
          <div key={c.id} className={`flex flex-col rounded-xl shadow-sm overflow-hidden transition-all hover:shadow-md ${c.routine ? "bg-surface-bright/70 opacity-90 hover:opacity-100" : "bg-surface-bright"} ${c.ring ? "ring-2 ring-tertiary/20" : ""}`}>
            <div className={`h-1 w-full ${c.bar}`} />
            <div className="p-space-md flex flex-col gap-2.5">
              <div className="flex items-center justify-between text-on-surface-variant font-label text-label-sm">
                <div className="flex items-center gap-1.5 truncate"><span className="font-bold text-on-surface font-headline">#{c.id}</span><span>•</span><span className={`font-semibold flex items-center gap-0.5 ${c.src[2]}`}>{c.src[0] && <Icon n={c.src[0]} c="text-[13px]" />} {c.src[1]}</span></div>
                <span className="shrink-0 text-on-surface-variant/80">{c.time}</span>
              </div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-col">
                  <div className="flex items-center gap-1.5 mb-1">{c.badges.map(([t, cl]) => <Badge key={t} c={cl}>{t}</Badge>)}</div>
                  <h3 className="font-title text-[15px] leading-5 text-on-surface font-semibold tracking-[-0.01em] flex items-center gap-1.5"><Icon n={c.icon[0]} c={`${c.icon[1]} text-[20px]`} />{c.animal} <span className="font-body text-[12px] text-on-surface-variant font-normal">{c.sub}</span></h3>
                </div>
                {c.routine ? <span className="w-7 h-7 rounded-full bg-primary-container text-primary flex items-center justify-center shrink-0"><Icon n="check_circle" c="text-[16px]" /></span>
                  : <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 bg-surface-dim"><img className="w-full h-full object-cover" alt={`${c.animal} case`} src={c.img} /></div>}
              </div>
              {c.box && <div className={`p-2.5 rounded-lg flex items-start gap-2 ${c.box[2]}`}><Icon n={c.box[0]} c={`text-[18px] ${c.box[1]} shrink-0 mt-0.5`} /><p className={`font-body text-xs leading-relaxed ${c.box[5]}`}><strong className={`font-semibold ${c.box[5] ? "text-on-surface" : ""}`}>{c.box[3]}</strong> {c.box[4]}</p></div>}
              {c.plain && <p className="font-body-medium text-xs text-on-surface-variant">{c.plain[0] && <strong className="font-semibold text-on-surface">{c.plain[0]} </strong>}{c.plain[1]}</p>}
              {c.geo ? (
                <div className="flex flex-col gap-1.5 py-1 text-xs font-label">
                  {c.geo.map(([ic, icc, t, tc, r, rc, row], i) => (
                    <div key={i} className={`flex items-center justify-between ${row || (i === 1 && c.id === "01495" ? "text-error font-semibold" : "text-on-surface-variant")}`}>
                      <div className="flex items-center gap-1.5 min-w-0"><Icon n={ic} c={`text-[16px] ${icc} shrink-0`} /><span className={`truncate ${tc}`}>{t}</span></div>
                      <span className={`shrink-0 ${rc}`}>{r}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center justify-between pt-1 text-xs font-label text-on-surface-variant"><span className="flex items-center gap-1"><Icon n="pin_drop" c="text-[14px] text-primary" /> Salt Lake Sector 1</span><button onClick={open} className="text-secondary font-semibold hover:underline">Audit Dossier</button></div>
              )}
              {c.acts && (
                <div className="flex items-center gap-2 pt-2">
                  {c.acts.map(([l, ic, cl, dos]) => (
                    <button key={l + ic} onClick={() => {
                      if (dos || /dossier/i.test(l || "")) return open();
                      notify(l ? `${l} requested for case #${c.id}` : `GPS route opened for case #${c.id}`);
                    }} aria-label={l || "Quick GPS Dispatch"} className={`rounded-lg font-label text-label-sm flex items-center justify-center gap-1 transition-colors ${cl}`}>{ic && <Icon n={ic} c={l ? "text-[16px]" : "text-[18px]"} />}{l}</button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {!rows.length && <p className="text-center font-body text-on-surface-variant py-10">No cases match. Clear the search or pick All.</p>}
      </div>

      <div className="sticky bottom-20 z-40 w-full px-margin pointer-events-none mt-4"><div className="flex justify-center pointer-events-auto">
        <button onClick={() => setSheet(true)} className="flex items-center gap-2 px-5 py-3 rounded-full bg-primary text-on-primary font-label text-label font-bold shadow-lg hover:bg-on-primary-container active:scale-95 transition-all tracking-wide"><Icon n="add_circle" c="text-[20px]" /><span>Log Incident from Field</span></button>
      </div></div>

      {sheet && (
        <div className="fixed inset-0 z-[60] bg-black/40 flex items-end justify-center" onClick={() => setSheet(false)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-surface-bright w-full max-w-md rounded-t-2xl p-space-lg flex flex-col gap-space-md shadow-2xl">
            <div className="flex items-center justify-between"><div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-error animate-pulse" /><h4 className="font-title text-[15px] leading-5 text-on-surface font-semibold tracking-[-0.01em]">Quick Field Dispatch</h4></div><button aria-label="Close" onClick={() => setSheet(false)} className="w-8 h-8 rounded-full bg-surface-dim text-on-surface flex items-center justify-center"><Icon n="close" c="text-[18px]" /></button></div>
            <div className="flex flex-col gap-2"><label className="font-label text-label-sm text-on-surface-variant font-semibold">Species & Condition Summary</label><input className="w-full bg-surface text-on-surface p-2.5 rounded-lg text-xs focus:ring-2 focus:ring-primary focus:outline-none" placeholder="e.g. Injured Street Dog, Hit & Run..." type="text" /></div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1"><label className="font-label text-label-sm text-on-surface-variant font-semibold">Priority Triage</label><select className="w-full bg-surface text-on-surface p-2.5 rounded-lg text-xs focus:ring-2 focus:ring-primary focus:outline-none">{["Critical (Life Threatening)", "Emergency (Severe)", "High Urgency", "Routine Care"].map((o) => <option key={o}>{o}</option>)}</select></div>
              <div className="flex flex-col gap-1"><label className="font-label text-label-sm text-on-surface-variant font-semibold">Current Ward</label><input className="w-full bg-surface text-on-surface p-2.5 rounded-lg text-xs focus:ring-2 focus:ring-primary focus:outline-none font-medium" type="text" defaultValue="Ward 12 (Auto-GPS)" /></div>
            </div>
            <button onClick={send} disabled={tx !== "idle"} className="w-full py-3 rounded-xl bg-primary text-on-primary font-label text-label font-bold flex items-center justify-center gap-1.5 shadow-md hover:bg-on-primary-container transition-colors">
              {tx === "idle" && <><Icon n="send" c="text-[18px]" /> Transmit SOS & Notify Dispatch</>}
              {tx === "sending" && <><Icon n="refresh" c="text-[18px] animate-spin" /> Transmitting...</>}
              {tx === "done" && <><Icon n="check_circle" c="text-[18px]" /> Dispatched!</>}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* --------------------------------- MAP --------------------------------- */
function MapView({ open, drive }) {
  const [chip, setChip] = useState(0);
  const [big, setBig] = useState(false);
  const [cam, setCam] = useState(true);
  const [nav, setNav] = useState("idle");
  const [pulse, setPulse] = useState(false);
  const [layers, setLayers] = useState(true);
  const bump = () => { setPulse(true); setTimeout(() => setPulse(false), 450); };
  const startNav = () => { setNav("routing"); setTimeout(() => setNav("on"), 800); };
  const share = () => { const d = { title: "Rescue Dispatch #01482", text: "Critical Canine Rescue at Shyambazar 5-Point Tram Depot.", url: window.location.href }; if (navigator.share) { navigator.share(d).catch(() => {}); } else if (navigator.clipboard) { navigator.clipboard.writeText(window.location.href).catch(() => {}); } };
  const radar = drive?.home?.radar || {};
  const p0 = (drive?.home?.priority || [])[0] || {};
  const detail = drive?.details || {};
  const activeRescues = radar.activeMissions || 7;
  const urgentCases = (drive?.home?.priority || []).length || drive?.cases?.critical || 4;
  const mchips = [[null, `Active Rescues (${activeRescues})`], ["ambulance", "Ambulances (5)", "text-secondary"], ["pets", `Urgent Cases (${urgentCases})`, "text-error"], ["local_hospital", "Vets (6)", "text-primary"], ["home", "Shelters (3)", "text-tertiary"]];
  const pin = (top, left, cls, ic, size, title) => (
    <div className="absolute z-10 cursor-pointer -translate-x-1/2 -translate-y-1/2" style={{ top, left }} title={title}><div className={`${size} rounded-full flex items-center justify-center shadow-md ring-2 ring-surface-bright ${cls}`}><Icon n={ic} c="text-[14px]" /></div></div>
  );
  return (
    <div className="flex flex-col w-full relative select-none">
      <div className="relative z-20 px-margin pt-space-xs space-y-space-xs pointer-events-none">
        <div className="flex items-center justify-between pointer-events-auto">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-bright/95 shadow-sm backdrop-blur-md"><span className="w-2 h-2 rounded-full bg-error animate-ping" /><span className="font-label text-label-sm text-on-surface font-semibold tracking-wide">GPS LIVE • 5s SYNC</span><span className="font-label text-label-sm text-on-surface-variant font-medium">| Sector 1-28 Kolkata</span></div>
          <span className="font-label text-label-sm px-2 py-0.5 rounded bg-primary-container text-on-primary-container font-semibold">WB-MUNI-GIS</span>
        </div>
        <div className="flex items-center gap-space-xs pointer-events-auto">
          <div className="flex-1 flex items-center bg-surface-bright/95 backdrop-blur-md rounded-lg shadow-sm px-3 h-11"><Icon n="search" c="text-[20px] text-on-surface-variant mr-2" /><input className="w-full bg-transparent font-body text-body text-on-surface placeholder:text-on-surface-variant focus:outline-none" placeholder="Search sector, street, or active unit..." type="text" /><button aria-label="Voice Search" onClick={() => notify("Voice search is listening… say a case ID, species or locality")} className="text-on-surface-variant hover:text-primary flex items-center"><Icon n="mic" c="text-[18px]" /></button></div>
          <button onClick={bump} title="Re-center GPS" className="w-11 h-11 rounded-lg bg-surface-bright/95 backdrop-blur-md shadow-sm text-primary flex items-center justify-center hover:bg-primary hover:text-on-primary transition-colors active:scale-95"><Icon n="my_location" c="text-[22px]" /></button>
          <button title="Map Layers" onClick={() => { setLayers(!layers); notify(layers ? "Unit and facility layers hidden" : "Unit and facility layers shown"); }} aria-pressed={layers} className={`w-11 h-11 rounded-lg backdrop-blur-md shadow-sm flex items-center justify-center transition-colors active:scale-95 ${layers ? "bg-primary text-on-primary" : "bg-surface-bright/95 text-on-surface hover:bg-surface-dim"}`}><Icon n="layers" c="text-[22px]" /></button>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar pointer-events-auto">
          {mchips.map(([ic, l, c], i) => (
            <button key={l} onClick={() => setChip(i)} className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full shadow-sm font-label text-label transition-transform active:scale-95 ${chip === i ? "bg-primary text-on-primary" : "bg-surface-bright/95 text-on-surface-variant hover:text-on-surface"}`}>
              {ic ? <Icon n={ic} c={`text-[14px] ${chip === i ? "" : c}`} /> : <span className="w-1.5 h-1.5 rounded-full bg-primary-fixed-dim" />}<span>{l}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="relative w-full h-[470px] -mt-16 bg-[#e4e7e2] overflow-hidden">
        <svg className="absolute inset-0 w-full h-full" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <linearGradient id="riverGrad" x1="0" x2="1" y1="0" y2="1"><stop offset="0%" stopColor="#bfdbfe" stopOpacity="0.75" /><stop offset="100%" stopColor="#93c5fd" stopOpacity="0.85" /></linearGradient>
            <linearGradient id="routeGrad" x1="0%" x2="100%" y1="0%" y2="100%"><stop offset="0%" stopColor="#2B6CB0" /><stop offset="100%" stopColor="#C53030" /></linearGradient>
          </defs>
          <path d="M-10,35 C 70,120 40,290 80,470 L -10,470 Z" fill="url(#riverGrad)" />
          <g fill="none" stroke="#d5dad3" strokeWidth="2">{[[50, 380, 80, 95], [90, 390, 160, 175], [70, 390, 240, 230], [90, 390, 310, 330], [160, 170, 20, 440], [300, 315, 20, 440]].map(([a, b, c, d], i) => <line key={i} x1={a} x2={b} y1={c} y2={d} />)}</g>
          <g fill="none">
            <path d="M 120,440 L 195,280 L 220,160 L 210,50" stroke="#FFFFFF" strokeLinecap="round" strokeWidth="8" /><path d="M 120,440 L 195,280 L 220,160 L 210,50" stroke="#f1a340" strokeLinecap="round" strokeOpacity="0.75" strokeWidth="4" />
            <path d="M 60,110 L 218,162 L 350,140 L 400,200" stroke="#FFFFFF" strokeLinecap="round" strokeWidth="7" /><path d="M 60,110 L 218,162 L 350,140 L 400,200" stroke="#cbd5e1" strokeLinecap="round" strokeWidth="3" />
            <path d="M 218,162 L 310,240 L 380,330" stroke="#FFFFFF" strokeWidth="6" /><path d="M 218,162 L 310,240 L 380,330" stroke="#fbd38d" strokeWidth="3" />
          </g>
          <path className="animate-pulse" d="M 195,280 Q 205,215 218,165" fill="none" stroke="url(#routeGrad)" strokeDasharray="6,4" strokeLinecap="round" strokeWidth="4" />
        </svg>
        {[["top-16 left-6", "Hooghly River", "text-slate-400 font-semibold"], ["top-28 left-48", "Shyambazar 5-Point", "text-slate-500 font-bold"], ["top-20 right-4", "Belgachia North", "text-slate-400 font-semibold"], ["bottom-40 right-6", "Salt Lake Sector 1", "text-slate-400 font-semibold"], ["bottom-28 left-20", "Central Ave South", "text-slate-400 font-semibold"]].map(([p, t, c]) => <div key={t} className={`absolute ${p} font-label text-label-sm uppercase tracking-wider pointer-events-none ${c}`}>{t}</div>)}

        <div onClick={() => { bump(); document.getElementById("bottomSheet")?.scrollIntoView({ behavior: "smooth" }); }} className={`absolute z-10 cursor-pointer -translate-x-1/2 -translate-y-1/2 transition-transform ${pulse ? "scale-125" : ""}`} style={{ top: 165, left: 218 }}>
          <div className="relative flex items-center justify-center">
            <span className="absolute w-10 h-10 rounded-full bg-error/30 animate-ping" /><span className="absolute w-8 h-8 rounded-full bg-error/20" />
            <div className="w-8 h-8 rounded-full bg-error text-on-error flex items-center justify-center shadow-lg"><Icon n="emergency" c="text-[18px]" /></div>
            <div className="absolute -top-7 left-1/2 -translate-x-1/2 bg-surface-bright text-on-error-container px-2 py-0.5 rounded shadow-md whitespace-nowrap flex items-center gap-1 font-label text-label-sm font-bold"><span className="w-1.5 h-1.5 rounded-full bg-error" />#{p0.id || "01482"}</div>
          </div>
        </div>
        <div className="absolute z-10 -translate-x-1/2 -translate-y-1/2" style={{ top: 280, left: 195 }} title="Ambulance Unit 04">
          <div className="relative flex items-center justify-center"><div className="w-7 h-7 rounded-full bg-secondary text-on-secondary flex items-center justify-center shadow-md ring-2 ring-surface-bright"><Icon n="ambulance" c="text-[16px]" /></div><div className="absolute -bottom-6 left-1/2 -translate-x-1/2 bg-secondary-container text-on-secondary-container px-1.5 py-0.5 rounded shadow font-label text-label-sm font-semibold whitespace-nowrap">Unit 04 (38 km/h)</div></div>
        </div>
        {pin(245, 315, "bg-tertiary text-on-tertiary", "warning", "w-6 h-6", "Bovine Distress #01479")}
        {pin(115, 345, "bg-primary text-on-primary", "local_hospital", "w-6 h-6", "Belgachia Apex Veterinary Hospital")}
        {pin(335, 375, "bg-surface-dim text-primary", "night_shelter", "w-6 h-6", "Salt Lake Central Shelter")}

        <div className="absolute right-3 top-28 flex flex-col gap-1.5 z-10">
          {[["explore", "Compass north", "text-error"], ["add", "Zoom in", "text-on-surface"], ["remove", "Zoom out", "text-on-surface"]].map(([ic, a, c]) => <button key={ic} aria-label={a} onClick={() => { bump(); notify(a === "Compass north" ? "Map re-centred to compass north" : a); }} className="w-8 h-8 rounded-lg bg-surface-bright/95 shadow flex items-center justify-center hover:bg-surface-dim transition-colors active:scale-95"><Icon n={ic} c={`text-[18px] ${c}`} /></button>)}
        </div>
        <div className="absolute left-3 bottom-12 z-10"><button onClick={() => setCam(!cam)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-bright/95 shadow text-on-surface hover:text-primary transition-colors backdrop-blur-md active:scale-95"><Icon n="photo_camera" c="text-[18px] text-tertiary" /><span className="font-label text-label-sm font-semibold">Triage Cam</span><span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" /></button></div>
      </div>

      <div id="bottomSheet" className={`relative z-30 bg-surface-bright rounded-t-2xl shadow-xl transition-all duration-300 ease-out flex flex-col ${big ? "-mt-44" : "-mt-10"}`}>
        <div className="w-full flex items-center justify-center pt-3 pb-2 cursor-grab" onClick={() => setBig(!big)}><div className="w-12 h-1.5 bg-outline-variant/60 rounded-full" /></div>
        <div className="px-margin pb-6 space-y-space-md">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between"><span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-error-container text-on-error-container font-label text-label-sm font-bold uppercase tracking-wider"><Icon n="timer" c="text-[14px]" />CRITICAL RESCUE MISSION • ETA {p0.eta || "4 MINS"}</span><span className="font-label text-label-sm font-medium text-on-surface-variant">Priority 1 (Red)</span></div>
            <div className="flex items-start justify-between gap-2 pt-0.5">
              <div><h1 className="font-headline text-[20px] leading-[1.2] text-on-surface font-semibold tracking-[-0.02em]">{detail.title || "Canine Fracture & Trauma"}</h1><p className="font-label text-[11px] leading-4 text-on-surface-variant flex items-center gap-1 mt-1"><span className="font-semibold text-primary">#{detail.id || "CASE-2026-01482"}</span><span>•</span><Icon n="pin_drop" c="text-[14px]" /><span>{detail.location || "Shyambazar 5-Point Tram Depot"} ({p0.distance || "0.8 km away"})</span></p></div>
              <button aria-label="Share case" onClick={share} className="w-9 h-9 rounded-full bg-surface-dim flex items-center justify-center text-on-surface-variant hover:text-primary transition-colors shrink-0"><Icon n="share" c="text-[18px]" /></button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-space-xs pt-1">
            {[["phone_in_talk", "text-primary", "Call Unit 04", "Calling Unit 04 (Arjun M.)…"], ["radio", "text-secondary", "Radio Comm", "Radio channel open with Unit 04"], ["notification_important", "text-error", "Pre-Alert Vet", "Pre-alert sent to Belgachia Apex veterinary OT"]].map(([ic, c, l, msg]) => <button key={l} onClick={() => notify(msg)} className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-surface-dim hover:bg-surface-container-high text-on-surface font-label text-label-sm font-semibold transition-colors"><Icon n={ic} c={`text-[18px] ${c}`} /><span>{l}</span></button>)}
          </div>
          {cam && (
            <div className="relative rounded-xl overflow-hidden bg-surface-dim shadow-sm"><div className="relative w-full h-36">
              <img className="w-full h-full object-cover" alt="Citizen offering water to a wounded stray dog" src={IMG.cam} />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
              <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between text-on-primary">
                <div><div className="font-label text-label-sm font-bold text-primary-fixed uppercase tracking-wider flex items-center gap-1"><Icon n="verified" c="text-[14px]" />Verified Citizen Triage Photo</div><p className="font-body text-label text-slate-100 line-clamp-1">Reported by local shopkeeper • Animal stabilized with clean water</p></div>
                <span className="font-label text-label-sm px-2 py-0.5 rounded bg-surface/30 backdrop-blur-sm text-surface font-mono">11:42 AM</span>
              </div>
            </div></div>
          )}
          <div className="bg-surface rounded-xl p-3.5 space-y-3">
            <div className="grid grid-cols-2 gap-3 pb-3">
              <div className="space-y-0.5"><span className="font-label text-[9px] leading-none text-on-surface-variant font-bold uppercase tracking-[0.12em]">Assigned Team</span><div className="flex items-center gap-1.5"><div className="w-6 h-6 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-bold text-[11px]">AM</div><span className="font-body-medium text-body-medium text-on-surface font-semibold truncate">Dr. Arjun M. (Para-Vet)</span></div></div>
              <div className="space-y-0.5"><span className="font-label text-[9px] leading-none text-on-surface-variant font-bold uppercase tracking-[0.12em]">Rescue Unit</span><div className="flex items-center gap-1.5"><Icon n="airport_shuttle" c="text-[18px] text-secondary" /><span className="font-body-medium text-body-medium text-on-surface font-semibold truncate">Ambulance 02 (Alpha)</span></div></div>
            </div>
            <div className="space-y-1"><span className="font-label text-[9px] leading-none text-on-surface-variant font-bold uppercase tracking-[0.12em]">First Responder Observation</span><div className="p-2.5 rounded-lg bg-surface-bright text-on-surface text-body font-body leading-relaxed flex items-start gap-2 shadow-sm"><Icon n="clinical_notes" c="text-[18px] text-tertiary shrink-0 mt-0.5" /><p>"Arterial bleeding temporarily compressed with sterile bandage by local feeder. Canine is recumbent under tram depot shed. Left hind tibia open fracture."</p></div></div>
            <div className="flex items-center justify-between text-on-surface-variant font-label text-label-sm pt-1">
              <span className="flex items-center gap-1"><Icon n="speed" c="text-[16px] text-primary" />Unit Speed: <strong className="text-on-surface">38 km/h</strong></span>
              <span className="flex items-center gap-1"><Icon n="navigation" c="text-[16px] text-secondary" />Heading: <strong className="text-on-surface">South onto APC Road</strong></span>
              <span className="flex items-center gap-1"><Icon n="inventory_2" c="text-[16px] text-tertiary" />Kit: <strong className="text-primary font-bold">READY</strong></span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-space-sm pt-1">
            <button onClick={startNav} className={`flex items-center justify-center gap-2 py-3 px-3 rounded-lg font-label text-title-sm font-semibold transition-colors shadow-sm active:scale-95 ${nav === "on" ? "bg-primary-container text-on-primary-container" : "bg-secondary-container hover:bg-secondary hover:text-on-secondary text-on-secondary-container"}`}>
              {nav === "idle" && <><Icon n="directions" c="text-[20px]" /><span>Turn-by-Turn</span></>}
              {nav === "routing" && <><Icon n="sync" c="text-[20px] animate-spin" /><span>Routing...</span></>}
              {nav === "on" && <><Icon n="near_me" c="text-[20px] text-primary" /><span>Navigating (4m)</span></>}
            </button>
            <button onClick={open} className="flex items-center justify-center gap-2 py-3 px-3 rounded-lg bg-primary hover:bg-on-primary-container text-on-primary font-label text-title-sm font-semibold transition-colors shadow-sm active:scale-95"><span>Open Full Dossier</span><Icon n="arrow_forward" c="text-[20px]" /></button>
          </div>
          <div className="text-center pt-1"><span className="font-label text-label-sm text-on-surface-variant">Incident escalated via PashuSahay Citizen Dispatch Kolkata • Log ID #OPS-26-993</span></div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------- DETAILS ------------------------------- */
function Details({ drive }) {
  const detail = drive?.details || {};
  const caseId = detail.id || "CASE-2026-01482";
  const deployRows = mapDeploy(detail.deployment);
  const vitalRows = mapVitals(detail.vitals);
  const stageRows = mapStages(detail.stages);
  const [done, setDone] = useState(false);
  const photoRef = useRef(null);
  const advance = () => {
    if (done) return;
    setDone(true);
    notify("Stage 06 complete — animal secured in Ambulance 02, moving to Stage 07");
  };
  const shareDossier = () => {
    const data = { title: `Case #${caseId}`, text: "Critical canine rescue dossier — Shyambazar 5-Point", url: window.location.href };
    if (navigator.share) { navigator.share(data).catch(() => {}); return; }
    if (navigator.clipboard) { navigator.clipboard.writeText(data.url).then(() => notify("Dossier link copied to clipboard")).catch(() => notify("Dossier link ready to share")); return; }
    notify("Dossier link ready to share");
  };
  const cur = done ? 6 : 5;
  return (
    <div className="flex flex-col w-full pb-safe">
      <div className="bg-error text-on-error px-margin py-space-sm shadow-md flex items-center justify-between">
        <div className="flex items-center gap-space-xs"><span className="inline-block w-2.5 h-2.5 rounded-full bg-white animate-ping" /><span className="font-label-sm text-label-sm uppercase tracking-wider font-semibold">Critical Triage • Level 1 • Active Field Rescue</span></div>
        <span className="font-label-sm text-label-sm px-2 py-0.5 rounded-full bg-white/20 backdrop-blur-sm">LIVE</span>
      </div>
      <div className="p-margin flex flex-col gap-space-md">
        <Card className="!rounded-xl p-space-md flex flex-col gap-space-sm">
          <div className="flex items-start justify-between gap-space-sm">
            <div className="flex flex-col"><span className="font-label text-[9px] leading-none text-on-surface-variant uppercase tracking-[0.12em] font-bold">Case Reference</span><span className="font-title text-[15px] leading-5 text-primary tracking-[-0.01em] font-semibold">#{caseId}</span></div>
            <div className="flex items-center gap-space-xs">
              <button title="Share Dossier" onClick={shareDossier} className="w-9 h-9 rounded-lg bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-primary"><Icon n="share" c="text-[18px]" /></button>
              <button title="Alert SPCA" onClick={() => notify(`SPCA escalation raised for case #${caseId}`)} className="h-9 rounded-lg bg-error-container text-on-error-container flex items-center justify-center px-2 gap-1 hover:opacity-90"><Icon n="emergency_home" c="text-[16px]" /><span className="font-label-sm text-label-sm">SPCA</span></button>
            </div>
          </div>
          <h2 className="font-headline text-[19px] leading-[1.25] text-on-surface font-semibold tracking-[-0.02em]">{detail.condition || "Bilateral Tibial Fracture & Hemorrhagic Shock"}</h2>
          <div className="flex flex-wrap items-center gap-space-xs">
            <span className="inline-flex items-center gap-1 font-label-sm text-label-sm bg-primary-container text-on-primary-container px-2 py-1 rounded-lg"><Icon n="pets" c="text-[14px]" />{detail.animal || "Canine (Community Indie Stray)"}</span>
            {(detail.attributes || ["Male", "Adult", "~18 kg"]).map((t) => <span key={t} className="font-label-sm text-label-sm bg-surface-container text-on-surface-variant px-2 py-1 rounded-lg">{t}</span>)}
          </div>
          <div className="bg-surface-dim/50 rounded-lg p-space-sm flex items-center justify-between mt-1">
            <div className="flex items-start gap-space-xs"><Icon n="location_on" c="text-secondary text-[20px] mt-0.5" /><div className="flex flex-col"><span className="font-body-medium text-body-medium text-on-surface font-semibold">{detail.location || "Shyambazar 5-Point Metro Gate 3"}</span><span className="font-label-sm text-label-sm text-on-surface-variant">{detail.coordinates || "22.6028° N, 88.3719° E"}</span></div></div>
            <a href="#map-view" onClick={(e) => e.preventDefault()} className="font-label text-label text-secondary bg-secondary-container px-2.5 py-1.5 rounded-lg flex items-center gap-1 hover:bg-secondary hover:text-on-secondary transition-colors"><span>Map</span><Icon n="open_in_new" c="text-[14px]" /></a>
          </div>
        </Card>

        <Card className="!rounded-xl p-space-md flex flex-col gap-space-sm">
          <div className="flex items-center justify-between pb-1"><div className="flex items-center gap-space-xs"><Icon n="badge" c="text-primary text-[20px]" /><h3 className="font-title text-[14px] leading-5 text-on-surface font-semibold tracking-[-0.01em]">Operational Deployment</h3></div><span className="font-label-sm text-label-sm bg-primary-container text-on-primary-container px-2 py-0.5 rounded-full font-semibold">Unit 04 Deployed</span></div>
          <div className="grid grid-cols-1 gap-2.5">
            {deployRows.map(([ic, icc, t, s, act]) => (
              <div key={t} className="bg-surface-container rounded-lg p-space-sm flex items-center justify-between gap-space-sm">
                <div className="flex items-center gap-space-sm"><div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${icc}`}><Icon n={ic} c="text-[20px]" /></div><div className="flex flex-col"><span className="font-body-medium text-body-medium text-on-surface font-semibold">{t}</span><span className="font-label-sm text-label-sm text-on-surface-variant">{s}</span></div></div>
                {act && <button onClick={() => notify(act[0] === "call" ? `Calling ${t}…` : `Radio channel open with ${t}`)} className={`w-9 h-9 rounded-full flex items-center justify-center shadow-sm hover:opacity-90 shrink-0 ${act[1]}`}><Icon n={act[0]} c="text-[18px]" /></button>}
              </div>
            ))}
          </div>
        </Card>

        <Card className="!rounded-xl p-space-md flex flex-col gap-space-sm">
          <div className="flex items-center justify-between"><div className="flex items-center gap-space-xs"><Icon n="photo_camera" c="text-primary text-[20px]" /><h3 className="font-title text-[14px] leading-5 text-on-surface font-semibold tracking-[-0.01em]">Field Verification & Stabilization</h3></div><span className="font-label-sm text-label-sm text-on-surface-variant">EXIF Locked</span></div>
          <div className="relative w-full rounded-xl overflow-hidden shadow-sm">
            <img className="w-full h-56 object-cover" alt="Rescue workers bandaging a wounded stray dog" src={IMG.det} />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
            <div className="absolute bottom-3 left-3 right-3 text-white flex items-end justify-between"><div className="flex flex-col"><span className="font-label-sm text-label-sm font-semibold tracking-wide">Field Resuscitation & Splinting</span><span className="font-label-sm text-label-sm opacity-80">11:58 AM • Shyambazar 5-Point Crossing</span></div><span className="font-label-sm text-label-sm bg-white/20 backdrop-blur-md px-2 py-0.5 rounded font-mono">22.6028N, 88.3719E</span></div>
          </div>
          <div className="bg-surface-container rounded-lg p-space-sm flex flex-col gap-1"><span className="font-label text-[9px] leading-none text-on-surface-variant uppercase tracking-[0.12em] font-bold">Attending Vet Field Log</span><p className="font-body text-body text-on-surface">Pressure bandage applied to proximal tibial wound. Fluid resuscitation (500ml Ringer's Lactate) initiated. Patient responsive but in severe shock. Sedative withheld until hospital vitals confirmed.</p></div>
          <div className="grid grid-cols-3 gap-space-xs pt-1">
            {vitalRows.map(([l, v, s, c]) => <div key={l} className="bg-surface-container rounded-lg p-space-xs flex flex-col items-center text-center"><span className="font-label-sm text-label-sm text-on-surface-variant">{l}</span><span className={`font-display text-[15px] leading-none font-semibold tabular-nums ${c}`}>{v}</span><span className={`font-label-sm text-label-sm ${c}`}>{s}</span></div>)}
          </div>
        </Card>

        <Card className="!rounded-xl p-space-md flex flex-col gap-space-md">
          <div className="flex items-center justify-between"><div className="flex items-center gap-space-xs"><Icon n="timeline" c="text-primary text-[20px]" /><h3 className="font-title text-[14px] leading-5 text-on-surface font-semibold tracking-[-0.01em]">Rescue Lifecycle Protocol</h3></div><span className="font-label-sm text-label-sm bg-primary-container text-on-primary-container px-2 py-0.5 rounded-full font-semibold">Stage 0{cur + 1 > 9 ? 9 : cur + 1} of 10</span></div>
          <div className="relative flex flex-col gap-4 pl-6">
            <div className="absolute left-2.5 top-2 bottom-4 w-0.5 bg-outline" />
            <div className="absolute left-2.5 top-2 w-0.5 bg-primary transition-all" style={{ height: `${cur * 10 + 5}%` }} />
            {stageRows.map(([t, time, sub, subc], i) => {
              const state = i < cur ? "done" : i === cur ? "active" : "todo";
              return (
                <div key={t} className={`relative flex flex-col ${state === "active" ? "bg-primary-container/40 p-2.5 rounded-lg -ml-2" : ""} ${state === "todo" ? "opacity-60" : ""}`}>
                  <div className={`absolute w-5 h-5 rounded-full flex items-center justify-center ring-4 ring-surface-bright ${state === "active" ? "-left-4 top-3 bg-primary text-on-primary shadow-sm animate-pulse" : `-left-6 ${state === "done" ? "top-0 bg-primary text-on-primary" : "top-1 bg-surface-container-highest text-on-surface-variant"}`}`}>
                    <Icon n={state === "done" ? "check" : state === "active" ? "progress_activity" : "schedule"} c="text-[13px]" />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={`font-body-medium text-body-medium ${state === "active" ? "text-primary font-bold" : state === "done" ? "text-on-surface font-semibold" : "text-on-surface"}`}>{i === 5 && done ? "06. On-Site Stabilization" : t}</span>
                    <span className={`font-label-sm text-label-sm ${state === "active" ? "bg-primary text-on-primary px-2 py-0.5 rounded font-mono" : "text-on-surface-variant"} ${i < 6 && state !== "active" ? "font-mono" : ""}`}>{state === "active" ? "ACTIVE NOW" : i === 5 && done ? "Done" : time}</span>
                  </div>
                  <span className={`${state === "active" ? "font-body text-body text-on-surface font-medium mt-0.5" : `font-label-sm text-label-sm ${subc || "text-on-surface-variant"}`}`}>{sub}</span>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="!rounded-xl p-space-md flex flex-col gap-space-sm" >
          <div id="map-view" className="flex items-center justify-between"><div className="flex items-center gap-space-xs"><Icon n="map" c="text-primary text-[20px]" /><h3 className="font-title text-[14px] leading-5 text-on-surface font-semibold tracking-[-0.01em]">Live Transit Corridor</h3></div><span className="font-label-sm text-label-sm text-secondary font-semibold">2.4 km to Belgachia Apex OT</span></div>
          <div className="w-full h-44 rounded-lg shadow-inner relative flex items-end p-space-sm bg-gradient-to-br from-[#e4e7e2] to-[#bfdbfe]">
            <div className="bg-surface-bright/95 backdrop-blur-md rounded-lg p-2 text-on-surface shadow-sm w-full flex items-center justify-between"><div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-secondary animate-ping" /><span className="font-body-medium text-body-medium font-semibold">Unit 04 at Site</span></div><span className="font-label-sm text-label-sm text-on-surface-variant font-mono">ETA Belgachia: 8m</span></div>
          </div>
        </Card>
      </div>

      <div className="sticky bottom-0 z-40 bg-surface-bright/95 backdrop-blur-lg shadow-[0_-4px_16px_rgba(0,0,0,0.06)] px-margin py-3 flex flex-col gap-2">
        <button onClick={advance} disabled={done} className={`w-full text-on-primary py-3 px-4 rounded-lg font-body-medium text-body-medium flex items-center justify-center gap-2 shadow-sm transition-colors ${done ? "bg-secondary" : "bg-primary hover:bg-on-primary-container"}`}>
          <Icon n={done ? "done_all" : "check_circle"} c="text-[20px]" /><span>{done ? "Stage 07 Activated • Moving to Transit" : "Complete Stage 06 & Secure in Ambulance →"}</span>
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => photoRef.current?.click()} className="bg-surface-container hover:bg-surface-dim text-on-surface py-2.5 px-3 rounded-lg font-label text-label flex items-center justify-center gap-1.5"><Icon n="add_a_photo" c="text-[18px]" /><span>Upload Photo</span></button>
          <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) notify(`Field photo "${f.name}" attached to dossier`); e.target.value = ""; }} />
          <button onClick={() => notify("Belgachia OT pre-alert sent — OT 1 on standby")} className="bg-secondary-container hover:bg-secondary hover:text-on-secondary text-on-secondary-container py-2.5 px-3 rounded-lg font-label text-label flex items-center justify-center gap-1.5"><Icon n="notification_important" c="text-[18px]" /><span>Alert Belgachia OT</span></button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ teams ------------------------------ */
function Teams({ open, drive }) {
  const teamDoc = drive?.teams || {};
  const teamRows = mapTeams(teamDoc.teams);
  const coverageRows = mapCoverage(teamDoc.coverage);
  const openCaseRows = mapCases(drive?.cases?.cases).slice(0, 3);
  return (
    <div className="flex flex-col w-full px-margin pb-space-xl space-y-space-md">
      <Card className="p-space-md">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5"><Icon n="groups" c="text-primary text-[20px]" /><span className="font-title text-[15px] leading-5 font-semibold text-on-surface tracking-[-0.01em]">Field Teams</span></div>
          <span className="font-label-sm text-label-sm text-primary font-bold">{teamDoc.onDuty || "5 / 8 on duty"}</span>
        </div>
        <div className="space-y-2">
          {teamRows.map(([init, av, name, status, chip, sub, action, ac]) => (
            <div key={name} className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-surface-container-low">
              <div className="flex items-center gap-2 min-w-0">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center font-label text-label font-bold shrink-0 ${av}`}>{init}</div>
                <div className="min-w-0"><p className="font-body-medium text-body-medium text-on-surface truncate">{name}</p><p className="font-label-sm text-label-sm text-on-surface-variant truncate">{sub}</p></div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className={`px-1.5 py-0.5 rounded font-label-sm text-[10px] font-bold ${chip}`}>{status}</span>
                <a aria-label={`Contact ${name}`} href="tel:+913323456789" className={`w-8 h-8 rounded-full flex items-center justify-center bg-surface-bright shadow-sm ${ac}`}><Icon n={action} c="text-[16px]" /></a>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-space-md">
        <div className="flex items-center gap-1.5 mb-2"><Icon n="insights" c="text-secondary text-[20px]" /><span className="font-title text-[14px] leading-5 font-semibold text-on-surface tracking-[-0.01em]">Zone Coverage</span></div>
        <div className="grid grid-cols-3 gap-2 text-center">
          {coverageRows.map(([z, n, c]) => (
            <div key={z} className="p-2 rounded-lg bg-surface-container-low"><p className={`font-display text-[18px] leading-none font-semibold tabular-nums ${c}`}>{n}</p><p className="font-label-sm text-label-sm text-on-surface-variant">{z}</p></div>
          ))}
        </div>
      </Card>

      <Card className="p-space-md">
        <div className="flex items-center gap-1.5 mb-2"><Icon n="emergency" c="text-error text-[20px]" /><span className="font-title text-[14px] leading-5 font-semibold text-on-surface tracking-[-0.01em]">Open Rescue Calls</span></div>
        {openCaseRows.map((c) => (
          <button key={c.id} onClick={open} className="w-full text-left py-2 flex items-center justify-between border-b border-surface-container-highest last:border-0">
            <span className="min-w-0"><span className="block font-body-medium text-body-medium text-on-surface truncate">#{c.id} • {c.animal}</span><span className="block font-label-sm text-label-sm text-on-surface-variant truncate">{c.geo?.[0]?.[2] || "Kolkata"}</span></span>
            <Icon n="chevron_right" c="text-[18px] text-on-surface-variant shrink-0" />
          </button>
        ))}
      </Card>
    </div>
  );
}

/* ------------------------------- more ------------------------------- */
const moreItems = [
  ["assessment", "text-primary", "Rescue Reports", "18 filed today", "reports"],
  ["receipt_long", "text-secondary", "Activity Log", "146 events today", "activity"],
  ["home_work", "text-tertiary", "Shelters", "70 slots free", "shelters"],
  ["medical_services", "text-primary", "Veterinary Support", "4 partner hospitals", "vet"],
  ["settings", "text-on-surface-variant", "Settings", "Alerts, sync & data", "settings"],
  ["language", "text-primary", "Language", "22 official languages", "language"],
  ["help", "text-primary", "Help & Support", "24×7 control room", "help"],
  ["desktop_windows", "text-secondary", "Desktop View", "Full command console", "desktop"],
];

function More({ open, drive, focus }) {
  const moreDoc = drive?.more || {};
  const driveRows = Array.isArray(moreDoc.items) ? mapMore(moreDoc.items) : [];
  const rowByKey = new Map(driveRows.map((r) => [r[4], r]));
  const moreRows = moreItems.map((item) => rowByKey.get(item[4]) || item);
  const reportRows = mapCases(drive?.cases?.cases);
  const activityRows = (drive?.activity?.events || []).length
    ? drive.activity.events.map((e) => [e.icon, TONE_TEXT[e.tone] || TONE_TEXT.primary, e.title, e.time])
    : [["emergency", "text-error", "Critical case escalated", "2 min ago"], ["local_shipping", "text-secondary", "AMB-03 departed base", "6 min ago"], ["medical_services", "text-primary", "ICU bed confirmed", "18 min ago"], ["sync", "text-tertiary", "Offline queue synced", "31 min ago"]];
  const shelterRows = (drive?.shelters?.shelters || []).length
    ? drive.shelters.shelters.map((s) => [s.name, s.pct, s.sub])
    : [["Central Shelter", 78, "26 slots free"], ["North Gaushala", 86, "8 slots free"], ["Avian Aviary", 51, "17 slots free"]];
  const vetRows = (drive?.vet?.hospitals || []).length
    ? drive.vet.hospitals.map((h) => [h.name, h.sub, h.phone || "+913323456789"])
    : [["Belgachia State Vet Hospital", "1.8 km • Surgery ready", "+913323456789"], ["Salt Lake State Polyclinic", "3.2 km • 24×7 ICU", "+913323457890"], ["Beleghata Municipal Ward", "2.5 km • Wound care", "+913323451234"]];
  const helpRows = (drive?.help?.faqs || []).length
    ? drive.help.faqs.map((f) => [f.q, f.a])
    : [["How do I assign a rescue team?", "Open Cases, pick a case and press Assign. Choose an available unit from the dispatch list."], ["What if connectivity drops?", "Reports queue on-device and sync automatically when the network returns."], ["How do I export records?", "Open Rescue Reports and use Export or Download on any report."]];
  const [panel, setPanel] = useState(focus?.panel || null);
  const [toggles, setToggles] = useState(() => {
    const defaults = { telemetry: true, sms: true, autosync: true };
    try { return { ...defaults, ...JSON.parse(localStorage.getItem("engions.mobilePrefs") || "{}") }; } catch (e) { return defaults; }
  });
  const [faq, setFaq] = useState(0);

  useEffect(() => setPanel(focus?.panel || null), [focus]);
  useEffect(() => { try { localStorage.setItem("engions.mobilePrefs", JSON.stringify(toggles)); } catch (e) {} }, [toggles]);

  const signOut = () => {
    void endSession(window.location.origin + window.location.pathname);
  };
  const desktopView = () => {
    const refresh = () => setTimeout(() => window.dispatchEvent(new Event("resize")), 0);
    window.addEventListener("hashchange", refresh, { once: true });
    window.location.hash = "ngo?view=desktop";
    refresh();
  };
  const openRow = (key) => {
    if (key === "signout") return signOut();
    if (key === "desktop") return desktopView();
    setPanel(key);
  };

  if (panel) {
    const title = moreRows.find((i) => i[4] === panel)?.[2] || "Details";
    return (
      <div className="flex flex-col w-full px-margin pb-space-xl space-y-space-md">
        <button onClick={() => setPanel(null)} className="flex items-center gap-1.5 text-primary font-label text-label font-semibold self-start"><Icon n="arrow_back" c="text-[18px]" /><span>Back to More</span></button>
        <h2 className="font-headline text-[20px] leading-[1.2] text-on-surface font-semibold tracking-[-0.02em]">{title}</h2>

        {panel === "reports" && (
          <>
            <Card className="p-space-md divide-y divide-surface-container-highest">
              {reportRows.slice(0, 4).map((c) => (
                <button key={c.id} onClick={open} className="w-full text-left py-2.5 flex items-center justify-between">
                  <span><span className="block font-body-medium text-body-medium text-on-surface">REP-{c.id}</span><span className="block font-label-sm text-label-sm text-on-surface-variant">{c.animal} • {c.sub}</span></span>
                  <span className="px-2 py-0.5 rounded bg-primary-container text-primary font-label-sm text-[10px] font-bold">Filed</span>
                </button>
              ))}
            </Card>
            <button onClick={() => { downloadCsvMobile("ngo-rescue-reports.csv", [["Report ID", "Species", "Details", "Location"], ...reportRows.slice(0, 4).map((c) => [`REP-${c.id}`, c.animal, c.sub, c.geo?.[0]?.[2] || "Kolkata"])]); notify("Rescue reports exported as CSV"); }} className="w-full py-2.5 rounded-lg bg-primary text-on-primary font-label text-label font-semibold flex items-center justify-center gap-1.5"><Icon n="download" c="text-[17px]" /><span>Export reports</span></button>
          </>
        )}

        {panel === "activity" && (
          <Card className="p-space-md space-y-3">
            {activityRows.map(([ic, c, t, time]) => (
              <div key={t} className="flex items-start gap-2">
                <Icon n={ic} c={`text-[18px] ${c}`} />
                <div><p className="font-body-medium text-body-medium text-on-surface">{t}</p><p className="font-label-sm text-label-sm text-on-surface-variant">{time}</p></div>
              </div>
            ))}
          </Card>
        )}

        {panel === "shelters" && (
          <Card className="p-space-md space-y-3">
            {shelterRows.map(([n, pct, sub]) => (
              <div key={n} className="space-y-1">
                <div className="flex items-center justify-between font-label text-label"><span className="font-medium text-on-surface">{n}</span><span className="text-on-surface-variant">{pct}%</span></div>
                <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden"><div className={`h-full rounded-full ${pct >= 85 ? "bg-tertiary" : "bg-primary"}`} style={{ width: `${pct}%` }} /></div>
                <p className="font-label-sm text-label-sm text-on-surface-variant">{sub}</p>
              </div>
            ))}
          </Card>
        )}

        {panel === "vet" && (
          <Card className="p-space-md divide-y divide-surface-container-highest">
            {vetRows.map(([n, sub, phone]) => (
              <div key={n} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0"><p className="font-body-medium text-body-medium text-on-surface truncate">{n}</p><p className="font-label-sm text-label-sm text-on-surface-variant">{sub}</p></div>
                <a aria-label={`Call ${n}`} href={`tel:${phone || "+913323456789"}`} className="w-8 h-8 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0"><Icon n="call" c="text-[15px]" /></a>
              </div>
            ))}
          </Card>
        )}

        {panel === "settings" && (
          <Card className="p-space-md space-y-2">
            {[["telemetry", "Live telemetry alerts"], ["sms", "SMS escalation"], ["autosync", "Auto-save locally every 15 min"]].map(([key, label]) => (
              <div key={key} className="flex items-center justify-between p-2.5 rounded-lg bg-surface-container-low">
                <span className="font-body-medium text-body-medium text-on-surface">{label}</span>
                <button role="switch" aria-checked={toggles[key]} aria-label={label} onClick={() => setToggles((t) => ({ ...t, [key]: !t[key] }))} className={`w-10 h-5 rounded-full relative transition-colors ${toggles[key] ? "bg-primary" : "bg-surface-dim"}`}>
                  <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-all ${toggles[key] ? "right-0.5" : "left-0.5"}`} />
                </button>
              </div>
            ))}
          </Card>
        )}

        {panel === "help" && (
          <Card className="p-space-md divide-y divide-surface-container-highest">
            {helpRows.map(([q, a], i) => (
              <div key={q}>
                <button onClick={() => setFaq(faq === i ? -1 : i)} className="w-full text-left py-2.5 flex items-center justify-between gap-2">
                  <span className="font-body-medium text-body-medium text-on-surface">{q}</span>
                  <Icon n={faq === i ? "expand_less" : "expand_more"} c="text-[18px] text-on-surface-variant" />
                </button>
                {faq === i && <p className="pb-2.5 font-body text-body text-on-surface-variant">{a}</p>}
              </div>
            ))}
          </Card>
        )}

        {panel === "language" && (
          <Card className="p-space-md"><LanguageSelector variant="full-grid" /></Card>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full px-margin pb-space-xl space-y-space-md">
      <Card className="p-space-md">
        <h2 className="font-headline text-[20px] leading-[1.2] text-on-surface font-semibold tracking-[-0.02em] mb-1">More</h2>
        <p className="font-label text-label text-on-surface-variant">{moreDoc.subtitle || "Reports, activity, services and settings"}</p>
        <div className="mt-3 divide-y divide-surface-container-highest">
          {moreRows.map(([ic, c, label, sub, key]) => (
            <button key={key} onClick={() => openRow(key)} className="w-full py-2.5 flex items-center gap-2.5 text-left">
              <span className={`w-9 h-9 rounded-lg bg-surface-container-low flex items-center justify-center shrink-0 ${c}`}><Icon n={ic} c="text-[18px]" /></span>
              <span className="min-w-0 flex-1"><span className="block font-body-medium text-body-medium text-on-surface">{label}</span><span className="block font-label-sm text-label-sm text-on-surface-variant">{sub}</span></span>
              <Icon n="chevron_right" c="text-[18px] text-on-surface-variant shrink-0" />
            </button>
          ))}
        </div>
      </Card>
      <Card className="p-space-md flex items-center justify-between">
        <div><p className="font-body-medium text-body-medium text-on-surface">{moreDoc.controlRoom?.title || "NGO Control Room"}</p><p className="font-label-sm text-label-sm text-on-surface-variant">{moreDoc.controlRoom?.sub || "24×7 coordinator line"}</p></div>
        <a href={`tel:${moreDoc.controlRoom?.phone || "+913323456789"}`} className="px-3 py-2 rounded-lg bg-primary text-on-primary font-label text-label font-semibold flex items-center gap-1.5"><Icon n="call" c="text-[16px]" /><span>Call</span></a>
      </Card>
    </div>
  );
}

/* --------------------------------- app --------------------------------- */
function RescueMobileApp() {
  const [screen, setScreen] = useState("home");
  const [from, setFrom] = useState("home");
  const [moreFocus, setMoreFocus] = useState({ panel: null });
  const [toast, setToast] = useState(null);
  const [drive, setDrive] = useState({});
  const [driveStatus, setDriveStatus] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const toastTimer = useRef(null);

  // Pulls every ngo/mobile content document from the local content API.
  const loadDrive = async () => {
    try {
      const listRes = await fetch("/api/content/ngo/mobile");
      if (listRes.ok) {
        const list = await listRes.json();
        const pairs = await Promise.all(
          (list.sections || []).map(async (s) => {
            const r = await fetch(`/api/content/ngo/mobile/${s.section}`);
            if (!r.ok) return [s.section, null];
            const j = await r.json();
            return [s.section, j?.item?.body || null];
          })
        );
        setDrive(Object.fromEntries(pairs));
      }
    } catch {
      /* keep the local fallback content */
    }
    try {
      const st = await fetch("/api/storage/status");
      if (st.ok) setDriveStatus(await st.json());
    } catch {
      /* local mode */
    }
  };

  const syncDrive = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const token = getToken();
      const r = await fetch("/api/storage/sync", {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const j = await r.json().catch(() => ({}));
      await loadDrive();
      notify(r.ok ? `Local index refreshed • ${j.syncedFiles ?? 0} files indexed` : "Local index update failed — cached files in use");
    } catch {
      notify("Local index unavailable — cached files in use");
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    loadDrive();
  }, []);

  useEffect(() => {
    const onToast = (e) => {
      setToast(e.detail);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(null), 2800);
    };
    window.addEventListener("pashu-mobile-toast", onToast);
    return () => {
      window.removeEventListener("pashu-mobile-toast", onToast);
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  // Loads the fonts and Material Symbols used by this view.
  useEffect(() => {
    const add = (href) => { if (!document.querySelector(`link[href="${href}"]`)) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; document.head.appendChild(l); } };
    add("https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Inter:wght@400;500;600;700&display=swap");
    add("https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200");
  }, []);

  const go = (s, panel = null) => {
    setScreen(s);
    setMoreFocus({ panel: s === "more" ? panel : null, seq: Date.now() });
    window.scrollTo(0, 0);
  };
  const open = () => { setFrom(screen); go("details"); };
  const stack = screen === "details";

  return (
    <div className="engions-mobile min-h-screen bg-stone-300">
      <style>{CSS}</style>
      <div className="relative w-full max-w-[430px] mx-auto min-h-screen bg-surface font-body text-on-surface antialiased">
        <Header onBack={stack ? () => go(from) : null} onOpen={open} onSync={syncDrive} syncing={syncing} driveOnline={Boolean(driveStatus?.reachable)} drive={drive} screen={screen} go={go} />
        <main className={`flex flex-col relative w-full bg-surface min-h-screen ${stack ? "pt-16" : "pt-28 pb-20"}`}>
          {screen === "home" && <Home open={open} go={go} drive={drive} driveStatus={driveStatus} onSync={syncDrive} syncing={syncing} />}
          {screen === "cases" && <Cases open={open} drive={drive} />}
          {screen === "map" && <MapView open={open} drive={drive} />}
          {screen === "details" && <Details drive={drive} />}
          {screen === "teams" && <Teams open={open} drive={drive} />}
          {screen === "more" && <More open={open} drive={drive} focus={moreFocus} />}
        </main>
        {!stack && <BottomNav screen={screen} go={go} />}
        {toast && (
          <div role="status" className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[80] w-[calc(100%-2rem)] max-w-[390px] bg-on-surface text-surface px-4 py-2.5 rounded-xl shadow-xl font-body text-body flex items-center gap-2">
            <Icon n="check_circle" c="text-[18px] text-primary-fixed shrink-0" />
            <span className="flex-1">{toast}</span>
          </div>
        )}
      </div>
    </div>
  );
}

return RescueMobileApp;
})();

/* =============================== ENTRY ================================ */
export default function Engions() {
  const isMobile = useIsMobile();
  return isMobile ? <MobileEngions /> : <DesktopEngions />;
}
