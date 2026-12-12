import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import "./veterinary.css";
import "./government.css";
import LanguageSelector from "../../components/LanguageSelector";
import GisTacticalRadar from "../../components/GisTacticalRadar";
import RealDashboardMap from "../../components/RealDashboardMap";
import { endSession } from "../../utils/endSession.js";

/* =========================================================================
 * Government Operations — ONE file containing both views
 * -------------------------------------------------------------------------
 * Desktop -> full government operations portal (sidebar, map, ledgers)
 * Mobile  -> phone UI (top chrome, bottom tab nav, home/cases/map/dossier)
 *
 * The viewport is detected at runtime and switches live on resize.
 * The two original exports used slightly different palettes under the same
 * Tailwind token names (primary, surface, ...). Both palettes are kept by
 * scoping them as CSS variables on .gov-desktop / .gov-mobile.
 * ======================================================================= */

function downloadGovFile(filename, content, type = "text/plain;charset=utf-8;") {
  try {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e) { /* download unavailable */ }
}

function downloadGovPdf(filename, title, lines) {
  const clean = (s) => String(s ?? "").replace(/[^\x20-\x7E]/g, "?");
  const esc = (s) => clean(s).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const all = [title, "", ...lines];
  const content = all.map((line, i) => `BT /F1 11 Tf 50 ${800 - i * 22} Td (${esc(line)}) Tj ET`).join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objs.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((o) => { pdf += `${String(o).padStart(10, "0")} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  downloadGovFile(filename, pdf, "application/pdf");
}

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
  if (width <= 1024) return true;

  const ua = (typeof navigator !== "undefined" && navigator.userAgent) || "";
  const uaMobile =
    /Android|iPhone|iPad|iPod|Mobile|Tablet|Silk|Kindle|Opera Mini|IEMobile|Windows Phone|webOS|BlackBerry/i.test(ua);
  const touchPoints = (typeof navigator !== "undefined" && navigator.maxTouchPoints) || 0;
  const iPadOnMac = /Macintosh/i.test(ua) && touchPoints > 1;

  let coarse = false;
  try { coarse = window.matchMedia("(pointer: coarse)").matches; } catch (e) { /* ignore */ }

  if ((uaMobile || iPadOnMac || coarse) && width <= 1280) return true;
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
const DesktopGovernment = (() => {
/* ------------------------------ helpers ------------------------------ */
const Icon = ({ n, c = "" }) => <span className={`material-symbols-outlined select-none ${c}`}>{n}</span>;
const Panel = ({ className = "", children }) => (
  <section className={`bg-white rounded-xl border border-stone-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all ${className}`}>
    {children}
  </section>
);
const Pill = ({ c = "bg-stone-100 text-stone-700", children }) => (
  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold tracking-wide ${c}`}>
    {children}
  </span>
);
const Bar = ({ pct, c = "bg-emerald-600" }) => (
  <div className="w-full bg-stone-100 h-2 rounded-full overflow-hidden border border-stone-200/50">
    <div className={`${c} h-full rounded-full transition-all duration-500`} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
  </div>
);

const PRI = {
  Critical: "bg-red-50 text-red-700 border border-red-200",
  High: "bg-amber-50 text-amber-700 border border-amber-200",
  Medium: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  Low: "bg-stone-50 text-stone-600 border border-stone-200",
};

const MAP_BG = "https://lh3.googleusercontent.com/aida-public/AB6AXuCYosQeFiKUmvQba-7923056Tk3lStngEZp5UL8m3aMmPOXGYJo5CzcInnu8_0E5zuYINpBfKxgQAbNsus9oOllzMmFenuISxZNCvQFqWRHZLaVh1C2A5dZXq6g9QdLkOAPnUtNDruK17LJkGScaQsRJrjOPpTF4-55VC_2DYOasnmOCdiNIQDW6CPgH-Y35asyZfjdBwjV3OPyiaqN1XZcg35N2wnN2phKVmoVF_zvFaWPDD_D6xZE";

const PAGE_TITLES = {
  dashboard: "Operations Console",
  cases: "Active Cases",
  rescues: "Rescue Grid",
  map: "GIS Tactical Radar",
  veterinary: "Poly-Clinic Network",
  surveillance: "Bio-Surveillance",
  shelters: "Shelters Logistics",
  transport: "Ambulance Fleet",
  cadre: "Cadre Authority",
  escalations: "PCA Escalations",
  audit: "Statutory Ledger",
  advisories: "Public Advisories",
  gazette: "Gazette Directives",
  settings: "GovOps Settings",
};

/* -------------------------------- data -------------------------------- */
const navGroups = [
  {
    group: "Command & Operations",
    items: [
      { id: "dashboard", icon: "dashboard", label: "Operations Console", badge: "Live" },
      { id: "cases", icon: "assignment", label: "Incident Registry", badge: "142" },
      { id: "rescues", icon: "emergency", label: "Rescue & Triage", badge: "24" },
      { id: "map", icon: "map", label: "GIS Tactical Radar", badge: null },
    ],
  },
  {
    group: "Health & Logistics",
    items: [
      { id: "veterinary", icon: "local_hospital", label: "Poly-Clinic Network", badge: "38" },
      { id: "surveillance", icon: "health_and_safety", label: "Bio-Surveillance", badge: "3 Alerts" },
      { id: "shelters", icon: "roofing", label: "Shelters & Holding", badge: "78%" },
      { id: "transport", icon: "ambulance", label: "Ambulance Fleet", badge: "7 Units" },
    ],
  },
  {
    group: "Statutory Cadre",
    items: [
      { id: "cadre", icon: "shield_person", label: "Cadre Authority", badge: "Active" },
      { id: "escalations", icon: "priority_high", label: "PCA Escalations", badge: "3 Matters" },
      { id: "audit", icon: "history_edu", label: "Audit Ledger", badge: "SHA-256" },
      { id: "advisories", icon: "campaign", label: "Health Advisories", badge: null },
    ],
  },
  {
    group: "System & Legal",
    items: [
      { id: "gazette", icon: "gavel", label: "Gazette Directives", badge: null },
      { id: "settings", icon: "settings", label: "Terminal Settings", badge: null },
      { id: "signout", icon: "logout", label: "Sign Out", badge: null },
    ],
  },
];

const tiers = [
  {
    lvl: "Level 1 Authority",
    tag: "Apex Oversight",
    title: "State / Central Directorate",
    juris: "Jurisdiction: All 23 West Bengal Districts (Apex Cadre)",
    officer: "Principal Secretary & Directorate Cadre",
    rows: [
      ["Commissioned Officers", "48 Active Statewide"],
      ["Statewide Active Cases", "1,428 Monitored"],
      ["Statutory Powers", "Gazette Directives, Sec 38 Policy, Apex Audit"],
    ],
    btn: "Request State Cadre View",
    badgeCls: "bg-stone-100 text-stone-700",
  },
  {
    active: true,
    lvl: "Level 2 Authority",
    tag: "Active Working Session",
    title: "District Veterinary Directorate",
    juris: "Jurisdiction: Kolkata Municipal Area & Suburban Outer Belt",
    officer: "Dr. K. S. Mukherjee, IAS (Joint Secretary)",
    rows: [
      ["District Task Force", "18 Veterinary Officers Logged"],
      ["Jurisdictional Load", "142 Active Cases (9 Critical Triage)"],
      ["Executive Powers", "NGO Dispatch, Sec 11 PCA Warrants, Quarantine Buffer"],
    ],
    btn: "Governing Terminal #WB-ARD-KOL-04",
    badgeCls: "bg-emerald-600 text-white",
  },
  {
    lvl: "Level 3 Authority",
    tag: "On-Ground Grid",
    title: "Field Responders & Paravets",
    juris: "Jurisdiction: Boroughs I–XVI & Wards 1–144 Sub-Nodes",
    officer: "Field Paravet Officers & NGO Mobile Units",
    rows: [
      ["Active Field Responders", "34 Mobile Rescue Units"],
      ["Immediate Tactical Tasks", "18 Rescues In-Progress"],
      ["Direct Capabilities", "On-Spot Telemetry, Paravet First-Aid, Intake"],
    ],
    btn: "Audit Field Units Grid",
    badgeCls: "bg-stone-100 text-stone-700",
  },
];

const metrics = [
  { label: "Active Cases", val: "142", sub: "+12 in past 24h", subCls: "text-emerald-700", icon: "trending_up", borderCls: "border-emerald-300", bgCls: "bg-emerald-50/40", valCls: "text-emerald-950" },
  { label: "Critical Triage", val: "09", sub: "Immediate Response", subCls: "text-red-700 font-semibold", icon: "warning", borderCls: "border-red-300", bgCls: "bg-red-50/50", valCls: "text-red-700", pulse: true },
  { label: "Active Rescues", val: "24", sub: "16 Transit • 8 On-site", subCls: "text-blue-700", icon: "emergency", borderCls: "border-blue-300", bgCls: "bg-blue-50/40", valCls: "text-blue-950" },
  { label: "Poly-Clinics Linked", val: "38", sub: "Apex referral hospitals", subCls: "text-indigo-700", icon: "local_hospital", borderCls: "border-indigo-300", bgCls: "bg-indigo-50/40", valCls: "text-indigo-950" },
  { label: "Squad Availability", val: "18/22", sub: "82% Deployment Rate", subCls: "text-stone-600", icon: "badge", borderCls: "border-stone-300", bgCls: "bg-stone-50/60", valCls: "text-stone-900" },
  { label: "Ambulance Vans", val: "07", sub: "Rapid Transit Ready", subCls: "text-cyan-700", icon: "ambulance", borderCls: "border-cyan-300", bgCls: "bg-cyan-50/40", valCls: "text-cyan-950" },
  { label: "Shelter Capacity", val: "78%", sub: "312 / 400 stalls used", subCls: "text-amber-700", icon: "roofing", borderCls: "border-amber-300", bgCls: "bg-amber-50/40", valCls: "text-amber-950" },
  { label: "Gazette Approvals", val: "05", sub: "Sec 11 PCA Pending", subCls: "text-rose-700 font-semibold", icon: "gavel", borderCls: "border-rose-300", bgCls: "bg-rose-50/50", valCls: "text-rose-900" },
];

const layers = [
  { id: "all", label: "Critical Incidents (9)", icon: "emergency" },
  { id: "vans", label: "Mobile Ambulances (7)", icon: "ambulance" },
  { id: "polyclinics", label: "Vet Poly-Clinics (14)", icon: "local_hospital" },
  { id: "shelters", label: "Shelter Infirmaries (6)", icon: "roofing" },
  { id: "buffer", label: "LSD Bio-Buffer Zone", icon: "shield" },
];

const incidents = [
  {
    id: "#WB-KMC-2026-0891",
    priority: "Critical",
    priCls: "bg-red-600 text-white",
    species: "Bovine (Adult Indigenous Cow)",
    speciesType: "Bovine",
    location: "VIP Road Flyover, Ward 29",
    geo: "22.5851° N, 88.4052° E",
    desc: "Multiple limb trauma & arterial bleed following vehicle impact. Traffic stalled; police cordon established.",
    assigned: "KMC Mobile Squad Alpha • Van 02",
    eta: "ETA 4 mins (Speed: 42 km/h)",
    status: "Van En Route",
    statusCls: "text-red-700 font-bold",
    hospital: "Belgachia Apex Veterinary Poly-Clinic",
    shelterStall: "KMC Cattle Infirmary #Stall-14",
    reporter: "Citizen: Subir Ghosh (Mob: 98301XXXXX)",
    stage: 4,
    coords: { x: "52%", y: "34%" },
  },
  {
    id: "#WB-KMC-2026-0887",
    priority: "Critical",
    priCls: "bg-red-600 text-white",
    species: "Canine (Community Stray Pack)",
    speciesType: "Canine",
    location: "Behala Chowrasta, Ward 122",
    geo: "22.4988° N, 88.3184° E",
    desc: "Suspected acute Canine Parvovirus cluster. 4 pups prostrated, dehydration critical; quarantine staging needed.",
    assigned: "Field Paravet Team 06 & Compassion NGO",
    eta: "On-site Triage Active",
    status: "Quarantine Staging",
    statusCls: "text-amber-700 font-bold",
    hospital: "South Suburban Veterinary Poly-clinic",
    shelterStall: "Borough XIV Isolation Stall #03",
    reporter: "Citizen: M. Mondal (Mob: 98312XXXXX)",
    stage: 3,
    coords: { x: "28%", y: "68%" },
  },
  {
    id: "#WB-KMC-2026-0882",
    priority: "High",
    priCls: "bg-amber-600 text-white",
    species: "Equine (Mounted Working Horse)",
    speciesType: "Equine",
    location: "Maidan Police Track, Ward 63",
    geo: "22.5532° N, 88.3488° E",
    desc: "Deep puncture wound from exposed metal rail during patrol. Stabilized on field, heavy lifting van assigned.",
    assigned: "Mounted Police Veterinary Cell + Van 01",
    eta: "Transit Ready",
    status: "Stabilized On-Site",
    statusCls: "text-blue-700 font-bold",
    hospital: "Hastings Equine Infirmary",
    shelterStall: "Police Paddock Stables",
    reporter: "Sgt. R. K. Singh (Police Patrol)",
    stage: 5,
    coords: { x: "46%", y: "54%" },
  },
  {
    id: "#WB-KMC-2026-0879",
    priority: "Medium",
    priCls: "bg-emerald-600 text-white",
    species: "Caprine (Goat Livestock)",
    speciesType: "Caprine",
    location: "Tangra Meat Market, Ward 58",
    geo: "22.5450° N, 88.3840° E",
    desc: "Statutory ante-mortem livestock disease screening and fitness certification under PCA Act 1960.",
    assigned: "KMC Food & Public Health Veterinary Squad",
    eta: "Inspection Completed",
    status: "Certified & Cleared",
    statusCls: "text-emerald-700 font-bold",
    hospital: "Tangra Municipal Vet Dispensary",
    shelterStall: "N/A (Livestock Transit Approved)",
    reporter: "Food Inspector A. Roy",
    stage: 7,
    coords: { x: "64%", y: "48%" },
  },
  {
    id: "#WB-KMC-2026-0865",
    priority: "Low",
    priCls: "bg-stone-600 text-white",
    species: "Avian (Black Kite / Raptor)",
    speciesType: "Avian",
    location: "Rabindra Sarobar Lake, Ward 90",
    geo: "22.5120° N, 88.3610° E",
    desc: "Manja thread entanglement wing fracture. Rescued by Forest Dept volunteer; under aviary convalescence.",
    assigned: "West Bengal Forest Wildlife Responders",
    eta: "In Aviary Care",
    status: "Rehab Stage 2",
    statusCls: "text-stone-700 font-bold",
    hospital: "Alipore Zoological Hospital & Aviary",
    shelterStall: "Lake Aviary Enclosure 4",
    reporter: "Lake Security Staff",
    stage: 6,
    coords: { x: "44%", y: "78%" },
  },
];

const stepsTemplate = [
  { n: 1, title: "1. Citizen Distress Call Logged", sub: "Dial-1962 Control Room • Operator #44 • Geo-timestamp captured", authority: "Dial-1962 Desk" },
  { n: 2, title: "2. Geo-Verified by Traffic Police Booth", sub: "Photographic Proof Verified via PashuSahay Citizen App (Accuracy ±8m)", authority: "Kolkata Traffic Desk" },
  { n: 3, title: "3. District Officer Authority Assigned", sub: "Executive sign-off by Officer In-Charge: Dr. K. S. Mukherjee, IAS", authority: "District Directorate" },
  { n: 4, title: "4. Rapid Hydraulic Unit Dispatched", sub: "Hydraulic Lifting Van #02 Dispatched with Paravet Officer Alpha", authority: "Fleet Dispatch HQ" },
  { n: 5, title: "5. Veterinary Trauma Assessment", sub: "Apex Belgachia Poly-clinic pre-alerted • Trauma OT #02 Prepped", authority: "Belgachia Poly-clinic" },
  { n: 6, title: "6. Post-Operative Shelter Handover", sub: "Kolkata Municipal Cattle Infirmary (Stall #14 reserved and sanitized)", authority: "KMC Infirmary" },
  { n: 7, title: "7. Formal Statutory Sign-Off & Audit Seal", sub: "Requires digital certificate & national INAPH RFID ear-tag record", authority: "Gazetted Director" },
];

const registryData = [
  { id: "WB-KMC-2026-0891", time: "03 Oct, 11:42 AM", icon: "cruelty_free", sp: "Bovine (Cow)", cat: "Bovine", loc: "VIP Road Flyover, Ward 29", pri: "Critical", lvl: "Level 2 (District)", squad: "KMC Squad 02 (Govt Mobile)", status: "Ambulance Transit", statusBadge: "bg-red-50 text-red-700 border border-red-200" },
  { id: "WB-KMC-2026-0887", time: "03 Oct, 10:18 AM", icon: "pets", sp: "Canine (Community Stray)", cat: "Canine", loc: "Behala Chowrasta, Ward 122", pri: "Critical", lvl: "Level 2 (District)", squad: "Compassion NGO Unit 4", status: "Quarantine Enforced", statusBadge: "bg-amber-50 text-amber-700 border border-amber-200" },
  { id: "WB-KMC-2026-0882", time: "03 Oct, 09:05 AM", icon: "pest_control_rodent", sp: "Equine (Working Horse)", cat: "Equine", loc: "Maidan Police Track, Ward 63", pri: "High", lvl: "Level 3 (Field)", squad: "Mounted Police Veterinary Cell", status: "Stabilized On-Site", statusBadge: "bg-blue-50 text-blue-700 border border-blue-200" },
  { id: "WB-KMC-2026-0879", time: "03 Oct, 08:30 AM", icon: "cruelty_free", sp: "Caprine (Goat Livestock)", cat: "Caprine", loc: "Tangra Meat Market, Ward 58", pri: "Medium", lvl: "Level 2 (District)", squad: "KMC Public Health Food Squad", status: "Health Insp. Cleared", statusBadge: "bg-emerald-50 text-emerald-700 border border-emerald-200" },
  { id: "WB-KMC-2026-0865", time: "02 Oct, 21:10 PM", icon: "flight", sp: "Avian (Migratory Kite)", cat: "Avian", loc: "Rabindra Sarobar Lake, Ward 90", pri: "Low", lvl: "Level 3 (Field)", squad: "West Bengal Forest Responders", status: "Under Aviary Care", statusBadge: "bg-stone-100 text-stone-700 border border-stone-200" },
  { id: "WB-KMC-2026-0854", time: "02 Oct, 18:40 PM", icon: "pets", sp: "Canine (Lacerated Stretcher)", cat: "Canine", loc: "Howrah Station Approach, Ward 11", pri: "High", lvl: "Level 3 (Field)", squad: "Howrah Railway Vet Unit", status: "In Treatment", statusBadge: "bg-blue-50 text-blue-700 border border-blue-200" },
  { id: "WB-KMC-2026-0849", time: "02 Oct, 16:15 PM", icon: "cruelty_free", sp: "Bovine (Calf Dehydration)", cat: "Bovine", loc: "Gariahat Crossing, Ward 68", pri: "Medium", lvl: "Level 2 (District)", squad: "KMC Squad 03", status: "Shelter Convalescence", statusBadge: "bg-emerald-50 text-emerald-700 border border-emerald-200" },
  { id: "WB-KMC-2026-0842", time: "02 Oct, 14:00 PM", icon: "pets", sp: "Canine (Rabies Suspect)", cat: "Canine", loc: "Ultadanga HUDCO, Ward 32", pri: "Critical", lvl: "Level 2 (District)", squad: "Field Unit 14", status: "Sec 11 Warrant Pending", statusBadge: "bg-red-50 text-red-700 border border-red-200" },
];

const escalationsData = [
  {
    id: "ESC-2026-041",
    ref: "#WB-KMC-2026-0842",
    path: ["Field Unit 14", "District Vet Directorate"],
    reason: "Suspected Canine Rabies Quarantine & Section 11 PCA Warrant Execution against unauthorized commercial breeder",
    pri: "Critical",
    stage: "Awaiting Warrant Seal",
    action: "Approve Warrant",
  },
  {
    id: "ESC-2026-039",
    ref: "#WB-KMC-2026-0810",
    path: ["District Vet Directorate", "State Animal Welfare Board"],
    reason: "Illegal Commercial Dairy Impoundment & Inter-District Cattle Transit Seizure on NH-19 corridor",
    pri: "High",
    stage: "State Legal Cell Pending",
    action: "Review Interlock",
  },
  {
    id: "ESC-2026-035",
    ref: "#WB-KMC-2026-0792",
    path: ["KMC Food Safety Cell", "Kolkata Police Enforcement"],
    reason: "Seizure of unfit live poultry consignments without ante-mortem veterinary health certificate",
    pri: "High",
    stage: "Magistrate Hearing Cleared",
    action: "Issue Disposal Order",
  },
];

const diseasesData = [
  {
    name: "Lumpy Skin Disease (LSD) — Bovine",
    cluster: "Focal Cluster: Eastern Kolkata Suburban Gaushalas",
    tag: "High Alert (Sec 14)",
    tagCls: "bg-red-600 text-white",
    metric: "Ring Vaccination Campaign Progress",
    stat: "3,420 / 4,000 Doses (85.5%)",
    pct: 85.5,
    barCls: "bg-emerald-600",
    detail1: ["Bio-Security Perimeter: ", "3 km Strict Quarantined Buffer"],
    detail2: ["Serum Samples Tested: ", "148 Tested (141 Confirmed Negative)"],
  },
  {
    name: "Canine Leptospirosis & Rabies Vector Watch",
    cluster: "Monitored Zones: Boroughs VII, VIII & X",
    tag: "Surveillance Active",
    tagCls: "bg-amber-600 text-white",
    metric: "ABC & Anti-Rabies Vaccination (ARV) Drive",
    stat: "1,120 / 1,500 Doses (74.6%)",
    pct: 74.6,
    barCls: "bg-blue-600",
    detail1: ["Surveillance Vector: ", "Stray Dog Inoculation Mobile Squads"],
    detail2: ["Fatalities Reported (30d): ", "0 Confirmed In Ward Nodes"],
  },
  {
    name: "Avian Influenza / Botulism Screening",
    cluster: "Santragachi & East Kolkata Wetland Reserves",
    tag: "Clear / Bio-Safe",
    tagCls: "bg-emerald-700 text-white",
    metric: "Wetland Avian Census Sampling",
    stat: "540 / 540 (100% Cleared)",
    pct: 100,
    barCls: "bg-emerald-600",
    detail1: ["Migratory Waterfowl Census: ", "No Unusual Morbidity Detected"],
    detail2: ["National Virology Lab Sync: ", "Kalyani Centre Confirmed Safe"],
  },
  {
    name: "Anthrax & Foot-and-Mouth Disease (FMD) Transit Vigilance",
    cluster: "NH-19 Toll Corridor & Dankuni Entry Point",
    tag: "Routine Check Active",
    tagCls: "bg-stone-700 text-white",
    metric: "Inter-District Transport Vehicle Inspections",
    stat: "218 / 250 Trucks Inspected (87.2%)",
    pct: 87.2,
    barCls: "bg-indigo-600",
    detail1: ["Checkpost Telemetry: ", "Dankuni Checkpost #02 Active"],
    detail2: ["Infractions Logged: ", "3 Trucks Impounded for Overcrowding"],
  },
];

const sheltersData = [
  { name: "PashuSahay Central Shelter (Bidhannagar)", cap: "92% Full (184/200)", pct: 92, barCls: "bg-red-600", textCls: "text-red-700 font-bold", alert: "High Occupancy", stalls: "Bovine: 80 | Canine: 70 | Equine: 34" },
  { name: "North Suburban Gaushala (Sodepur)", cap: "71% Full (85/120)", pct: 71, barCls: "bg-amber-600", textCls: "text-amber-700 font-bold", alert: "Normal", stalls: "Bovine: 100 | Caprine: 20" },
  { name: "South City Animal Post-Op Infirmary", cap: "54% Full (43/80)", pct: 54, barCls: "bg-emerald-600", textCls: "text-emerald-700 font-bold", alert: "Stalls Available", stalls: "Canine: 50 | Feline: 20 | Avian: 10" },
  { name: "Lake Aviary Rehabilitation Centre", cap: "38% Full (19/50)", pct: 38, barCls: "bg-emerald-600", textCls: "text-emerald-700 font-bold", alert: "Stalls Available", stalls: "Raptors: 25 | Wetland Birds: 25" },
];

const vansData = [
  { id: "V-01", name: "Van 01 (Central HQ)", callsign: "ALPHA-01", reg: "WB-02-AK-1962", status: "Stationed / Ready", statusCls: "bg-emerald-100 text-emerald-800 border border-emerald-200", driver: "P. Mondal (Paravet A. Roy)", speed: "0 km/h", loc: "Central HQ Depo, Ward 45", o2: "98%", hoist: "Hydraulic 1.5T Ready" },
  { id: "V-02", name: "Van 02 (VIP Rd Rapid)", callsign: "BRAVO-02", reg: "WB-02-BK-2044", status: "Dispatched (ETA 4m)", statusCls: "bg-red-100 text-red-800 border border-red-200 animate-pulse", driver: "S. Das (Dr. K. Banerjee)", speed: "42 km/h", loc: "VIP Rd Flyover Approach", o2: "92%", hoist: "Hydraulic 2.0T Active" },
  { id: "V-03", name: "Van 03 (South Kolkata)", callsign: "CHARLIE-03", reg: "WB-02-CK-3180", status: "Stationed / Ready", statusCls: "bg-emerald-100 text-emerald-800 border border-emerald-200", driver: "K. Sen (Paravet M. Das)", speed: "0 km/h", loc: "Jadavpur Sub-Node", o2: "100%", hoist: "Stretcher & Sling Ready" },
  { id: "V-04", name: "Van 04 (Behala Unit)", callsign: "DELTA-04", reg: "WB-02-DK-4091", status: "In-Transit (Ward 122)", statusCls: "bg-blue-100 text-blue-800 border border-blue-200", driver: "M. Ali (Paravet T. Roy)", speed: "31 km/h", loc: "Diamond Harbour Rd Corridor", o2: "85%", hoist: "Isolation Carrier Locked" },
  { id: "V-05", name: "Van 05 (Howrah Patrol)", callsign: "ECHO-05", reg: "WB-02-EK-5120", status: "Stationed / Standby", statusCls: "bg-emerald-100 text-emerald-800 border border-emerald-200", driver: "R. Ghosh (Paravet N. Roy)", speed: "0 km/h", loc: "Howrah Foreshore Depot", o2: "90%", hoist: "Hydraulic 1.5T Ready" },
  { id: "V-06", name: "Van 06 (East Wetlands)", callsign: "FOXTROT-06", reg: "WB-02-FK-6188", status: "Wildlife Transit", statusCls: "bg-amber-100 text-amber-800 border border-amber-200", driver: "B. Pal (Forest Squad S. Roy)", speed: "24 km/h", loc: "EM Bypass Node 8", o2: "94%", hoist: "Avian & Net Carrier Ready" },
  { id: "V-07", name: "Van 07 (Salt Lake ICU)", callsign: "GOLF-07", reg: "WB-02-GK-7201", status: "Stationed / ICU Ready", statusCls: "bg-emerald-100 text-emerald-800 border border-emerald-200", driver: "D. Mukherjee (Dr. P. Sen)", speed: "0 km/h", loc: "Bidhannagar Central Base", o2: "100%", hoist: "Mobile Incubator Ready" },
];

const polyclinicsData = [
  {
    name: "WBUAFS Belgachia Apex Veterinary Teaching Hospital",
    type: "Apex Teaching Hospital & State Referral Trauma Hub",
    address: "68, Kshudiram Bose Sarani, Belgachia, Kolkata 700037",
    superintendent: "Prof. Dr. A. K. Sen, BVSc & AH, MVSc (Surgery)",
    beds: "12 Small Animal ICU • 8 Large Animal Paddock Kennels",
    hoist: "3.0-Ton Hydraulic Gantry Hoist (Bovine & Equine Trauma)",
    radiology: "Digital High-Frequency X-Ray • Color Doppler Ultrasound",
    surgeonsOnFloor: 6,
    activeOTs: 3,
    status: "Trauma Code Red Ready",
    statusBadge: "bg-emerald-100 text-emerald-900 border border-emerald-300",
  },
  {
    name: "South Suburban Animal Poly-Clinic (Behala)",
    type: "Municipal Zonal Animal Trauma & Inoculation Center",
    address: "Diamond Harbour Road, Behala Chowrasta, Kolkata 700034",
    superintendent: "Dr. S. Mukherjee, BVSc (District Senior Vet Officer)",
    beds: "6 Small Animal Kennels • 2 Bovine Holding Stalls",
    hoist: "1.5-Ton Mobile Hoist",
    radiology: "Standard Digital Radiography",
    surgeonsOnFloor: 3,
    activeOTs: 2,
    status: "Surveillance Active",
    statusBadge: "bg-emerald-100 text-emerald-900 border border-emerald-300",
  },
  {
    name: "Hastings Mounted Police Equine Veterinary Infirmary",
    type: "Equine Specialist Surgical & Orthopedic Center",
    address: "St. George's Gate Road, Hastings, Kolkata 700022",
    superintendent: "Col. Dr. R. K. Varma, BVSc (Mounted Police Vet Cell)",
    beds: "14 Equine Padded Paddock Stables",
    hoist: "Heavy Equine Sling & Hydraulic Recovery Table",
    radiology: "Equine Limb Digital Portable Ultrasound",
    surgeonsOnFloor: 2,
    activeOTs: 1,
    status: "Stationed / Ready",
    statusBadge: "bg-emerald-100 text-emerald-900 border border-emerald-300",
  },
  {
    name: "Alipore Wildlife Veterinary Hospital & Aviary Hub",
    type: "State Forest Wildlife & Avian Specialist Facility",
    address: "Belvedere Road, Alipore, Kolkata 700027",
    superintendent: "Dr. D. Bose, BVSc (Wildlife Pathology Specialist)",
    beds: "8 Wildlife Quarantine Dens • 12 Raptor Recovery Pens",
    hoist: "Net Enclosure Transfer Units",
    radiology: "Micro-Radiology for Avian & Exotic Species",
    surgeonsOnFloor: 3,
    activeOTs: 1,
    status: "Active Convalescence",
    statusBadge: "bg-emerald-100 text-emerald-900 border border-emerald-300",
  },
];

const otScheduleData = [
  { time: "12:30 PM", caseId: "#WB-KMC-2026-0891", sp: "Bovine (Cow)", proc: "Emergency Compound Metatarsal Pinning & Hemostasis", ot: "Apex Belgachia OT-01", surgeon: "Prof. Dr. A. K. Sen", pri: "Critical" },
  { time: "01:15 PM", caseId: "#WB-KMC-2026-0882", sp: "Equine (Horse)", proc: "Deep Puncture Exploration & Tetanus Antitoxin Lavage", ot: "Hastings Equine OT", surgeon: "Col. Dr. R. K. Varma", pri: "High" },
  { time: "02:00 PM", caseId: "#WB-KMC-2026-0865", sp: "Avian (Kite)", proc: "Micro-surgical Wing Tendon Repair & Splinting", ot: "Alipore Aviary OT", surgeon: "Dr. D. Bose", pri: "Medium" },
  { time: "03:30 PM", caseId: "#WB-KMC-2026-0854", sp: "Canine (Stray)", proc: "Extensive Abdominal Wound Debridement & Suturing", ot: "Behala Poly OT-02", surgeon: "Dr. S. Mukherjee", pri: "High" },
];

const inventoryData = [
  { item: "Cattle Green Fodder & Feed", current: "840 kg", target: "1,000 kg", pct: 84, alert: "Normal Stock", bar: "bg-emerald-600" },
  { item: "Dry Wheat Hay & Bales", current: "1,200 kg", target: "1,500 kg", pct: 80, alert: "Adequate", bar: "bg-emerald-600" },
  { item: "Anti-Rabies Vaccines (ARV Vials)", current: "680 Vials", target: "800 Vials", pct: 85, alert: "Cold Chain Active", bar: "bg-blue-600" },
  { item: "Lumpy Skin Disease (LSD) Vaccines", current: "580 Vials", target: "1,000 Vials", pct: 58, alert: "Re-order Submitted", bar: "bg-amber-600" },
  { item: "Emergency IV Saline & Dextrose (500ml)", current: "410 Bottles", target: "500 Bottles", pct: 82, alert: "Emergency Ready", bar: "bg-emerald-600" },
  { item: "Surgical Sutures & Bandage Rolls", current: "180 Sets", target: "200 Sets", pct: 90, alert: "Sterilized Stock", bar: "bg-emerald-600" },
];

const advisoriesHistoryData = [
  {
    id: "ADV-2026-11",
    date: "31 Oct 2026",
    title: "Mandatory Bovine LSD Vaccination Alert - Eastern Kolkata Gaushalas",
    target: "Boroughs VII, VIII & Rajarhat Perimeter",
    reach: "48,200 Citizens • 124 Dairy Owners",
    status: "Active Broadcast",
    statusBadge: "bg-emerald-100 text-emerald-800 border border-emerald-200",
  },
  {
    id: "ADV-2026-09",
    date: "24 Oct 2026",
    title: "Post-Monsoon Canine Leptospirosis Precautionary Advisory",
    target: "Waterlogged Lowland Boroughs XIV & XV",
    reach: "92,000 Citizens",
    status: "Broadcast Concluded",
    statusBadge: "bg-stone-100 text-stone-700 border border-stone-200",
  },
  {
    id: "ADV-2026-07",
    date: "12 Oct 2026",
    title: "Durga Puja Festive Sound Decibel Advisory for Domestic Pets",
    target: "Citywide 144 Wards",
    reach: "3,40,000 Citizens Via SMS & Radio",
    status: "Archived Notice",
    statusBadge: "bg-stone-100 text-stone-700 border border-stone-200",
  },
];

const gazetteDocsData = [
  {
    id: "WB-GO-2026-ARD-1092",
    title: "West Bengal Animal Resources Development (Emergency Response) Directives 2026",
    gazetteNo: "Kolkata Gazette Extraordinary Part-I #449",
    date: "15 August 2026",
    sec: "Section 38, PCA Act 1960",
    summary: "Statutory establishment of centralized 24x7 Dial-1962 Animal Emergency Response Grid with dedicated hydraulic transit fleet.",
  },
  {
    id: "WB-ACT-1960-PCA-59",
    title: "Prevention of Cruelty to Animals (PCA) Act, 1960 — Cadre Powers Summary",
    gazetteNo: "Central Act No. 59 of 1960",
    date: "Amended 2024",
    sec: "Sections 11, 14, 38 & 39",
    summary: "Authorizes gazetted veterinary inspectors to execute warrantless entry, seizure of distressed animals, and quarantine buffer enforcement.",
  },
  {
    id: "WB-DIR-2026-LSD-04",
    title: "Statutory Declaration of Lumpy Skin Disease Controlled Zone — Eastern Suburbs",
    gazetteNo: "Gazette Notification #ARD-VET-LSD-99",
    date: "10 October 2026",
    sec: "Sec 14, Contagious Diseases in Animals Act",
    summary: "Enforces strict 3-km biological containment ring and restriction of cattle movement without veterinary certificate.",
  },
  {
    id: "WB-SOP-2026-FLEET-01",
    title: "Standard Operating Procedure: Hydraulic Lifting Van & Paravet First Response",
    gazetteNo: "Directorate Circular #WB-ARD-OPS-12",
    date: "01 September 2026",
    sec: "Departmental Regulatory Protocol",
    summary: "Sets maximum response time benchmark of 15 minutes for Code-Red bovine trauma and mandatory photographic EXIF intake.",
  },
];

const auditLogs = [
  { time: "12:12:04 IST", lvl: "Level 2", lvlCls: "bg-emerald-800 text-white", who: "Dr. K. S. Mukherjee, IAS (Joint Secy, ARD)", what: "approved rapid dispatch of Hydraulic Van 02 to VIP Road incident #WB-KMC-2026-0891", sig: "SIG: #8a3f91", ip: "IP: 10.204.31.88" },
  { time: "11:58:33 IST", lvl: "Level 3", lvlCls: "bg-stone-200 text-stone-800", who: "Paravet Officer T. Roy (Ward 122 Grid)", what: "logged emergency quarantine enforcement notice for canine parvovirus cluster #WB-KMC-2026-0887", sig: "SIG: #1b87d2", ip: "IP: 10.204.45.12" },
  { time: "11:35:10 IST", lvl: "Level 1", lvlCls: "bg-blue-800 text-white", who: "Directorate Secretariat (Govt of West Bengal)", what: "synced statewide INAPH national livestock census batch #WB-LST-4491 with Central Server", sig: "SIG: #fe40c9", ip: "IP: 10.200.01.05" },
  { time: "10:45:22 IST", lvl: "Level 2", lvlCls: "bg-emerald-800 text-white", who: "Dr. K. S. Mukherjee, IAS (Joint Secy, ARD)", what: "countersigned Section 11 PCA search & seizure warrant for commercial breeding establishment", sig: "SIG: #4f9a12", ip: "IP: 10.204.31.88" },
  { time: "09:30:15 IST", lvl: "Level 2", lvlCls: "bg-emerald-800 text-white", who: "Dr. K. S. Mukherjee, IAS (Joint Secy, ARD)", what: "authorized LSD Ring Vaccination deployment batch for Eastern Suburban Gaushalas", sig: "SIG: #3c7e19", ip: "IP: 10.204.31.88" },
];

/* -------------------------------- page -------------------------------- */
function navFromHash() {
  const hash = typeof window !== "undefined" ? (window.location.hash || "") : "";
  if (hash.includes("tab=map") || hash.includes("nav=map") || hash.includes("/map") || hash.includes("gis")) return "map";
  const match = hash.match(/tab=([a-z]+)/i);
  if (match) return match[1].toLowerCase();
  return "dashboard";
}

function NewIncidentCaseModal({ open, onClose, onSubmit }) {
  const blank = { species: "Canine", location: "", priority: "Critical", description: "" };
  const [form, setForm] = useState(blank);
  const [error, setError] = useState("");
  useEffect(() => { if (open) { setForm(blank); setError(""); } }, [open]);
  if (!open) return null;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = (e) => {
    e.preventDefault();
    if (!form.location.trim()) { setError("Incident location is required."); return; }
    onSubmit(form);
  };
  const fld = "w-full px-3 py-2 bg-stone-50 border border-stone-300 rounded-lg text-stone-900 text-xs focus:outline-none focus:border-emerald-700";
  return (
    <div className="fixed inset-0 z-50 bg-stone-950/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label="Log new incident case"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        className="bg-white rounded-2xl max-w-lg w-full border border-stone-200 shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200"
      >
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <div className="flex items-center gap-2">
            <Icon n="add_circle" c="text-emerald-700 text-[22px]" />
            <h3 className="font-bold text-base text-stone-900">Log New Incident Case</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="p-1 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-stone-600">
            <Icon n="close" c="text-[20px]" />
          </button>
        </div>
        <div className="space-y-3 text-xs">
          <label className="block">
            <span className="block font-bold text-stone-700 mb-1">Species Classification</span>
            <select autoFocus value={form.species} onChange={set("species")} className={fld}>
              {["Canine", "Bovine", "Equine", "Caprine", "Avian", "Feline", "Other"].map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="block font-bold text-stone-700 mb-1">Incident Location *</span>
            <input value={form.location} onChange={set("location")} placeholder="Ward / landmark / address" className={fld} />
          </label>
          <label className="block">
            <span className="block font-bold text-stone-700 mb-1">Priority</span>
            <select value={form.priority} onChange={set("priority")} className={fld}>
              {["Critical", "High", "Medium", "Low"].map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="block font-bold text-stone-700 mb-1">Incident Description</span>
            <textarea rows={3} value={form.description} onChange={set("description")} placeholder="Observed condition and circumstances" className={`${fld} resize-none`} />
          </label>
          {error && <p className="text-red-700 font-semibold" role="alert">{error}</p>}
        </div>
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100">
          <button type="button" onClick={onClose} className="px-3.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold text-xs">Cancel</button>
          <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-xs shadow-xs">Create Case</button>
        </div>
      </form>
    </div>
  );
}

function GovernmentOperationsDashboard() {
  // Live Clock state
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // UI state
  const [activeNav, setActiveNav] = useState(navFromHash);

  useEffect(() => {
    const handleHash = () => setActiveNav(navFromHash());
    // Apply any deep-link that was present before this component mounted.
    handleHash();
    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, []);
  const [district, setDistrict] = useState("Hooghly District Animal Health Node");
  const [showDistMenu, setShowDistMenu] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [selectedIncidentIdx, setSelectedIncidentIdx] = useState(0);
  const [activeLayer, setActiveLayer] = useState("all");
  const [workflowStage, setWorkflowStage] = useState(4);
  const [registryFilter, setRegistryFilter] = useState("All");
  const [registrySearch, setRegistrySearch] = useState("");
  const [selectedCaseModal, setSelectedCaseModal] = useState(null);
  const [showAdvisoryModal, setShowAdvisoryModal] = useState(false);
  const [showDispatchModal, setShowDispatchModal] = useState(false);
  const [showNewCaseModal, setShowNewCaseModal] = useState(false);
  const [extraRegistry, setExtraRegistry] = useState([]);
  const [notifAcked, setNotifAcked] = useState(false);
  const [advisory, setAdvisory] = useState({
    subject: "Bovine Lumpy Skin Disease (LSD) Ring Vaccination Alert - Sector 4",
    target: "Kolkata Municipal Boroughs VII, VIII, X & Rajarhat Outer Corridor",
    text: "Under Section 38 PCA Act & Directorate orders, mandatory anti-viral ring vaccination for all dairy cattle within 3km of Eastern Bypass. Paravet squads deployed. Citizens report symptoms to Dial-1962.",
  });
  const [dispatch, setDispatch] = useState({ unit: "Van 01 (Central HQ - Available)", location: "", priority: "Critical (Code Red)" });
  const [settings, setSettings] = useState(() => {
    try { return { syncCycle: "30 Seconds (Local Refresh)", ...JSON.parse(localStorage.getItem("gov_terminal_settings") || "{}") }; }
    catch { return { syncCycle: "30 Seconds (Local Refresh)" }; }
  });
  const [toasts, setToasts] = useState([]);

  // Command Palette & Pro Menus State
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [paletteCategory, setPaletteCategory] = useState("all");
  const [showHotlineModal, setShowHotlineModal] = useState(false);
  const [showNotifMenu, setShowNotifMenu] = useState(false);

  // Global Keyboard Shortcuts (Ctrl+K, Cmd+K, Escape)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setShowCommandPalette((prev) => !prev);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setSidebarCollapsed((v) => !v);
      }
      if (e.key === "Escape") {
        setShowCommandPalette(false);
        setShowDistMenu(false);
        setShowHotlineModal(false);
        setShowNotifMenu(false);
        setSelectedCaseModal(null);
        setShowAdvisoryModal(false);
        setShowDispatchModal(false);
        setShowNewCaseModal(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Toast trigger
  const addToast = useCallback((title, message, type = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, title, message, type }]);
    setTimeout(() => {
      setToasts((t) => t.filter((item) => item.id !== id));
    }, 3800);
  }, []);

  const handleSignOut = useCallback(() => {
    void endSession(window.location.origin + window.location.pathname);
  }, []);

  const switchPage = useCallback((pageId) => {
    setActiveNav(pageId);
    let query = "";
    try {
      const current = new URLSearchParams((window.location.hash || "").split("?")[1] || "");
      const view = current.get("view");
      const next = new URLSearchParams();
      if (pageId !== "dashboard") next.set("tab", pageId);
      if (view) next.set("view", view);
      query = next.toString();
    } catch (e) { /* hash routing unavailable */ }
    window.location.hash = `#government${query ? `?${query}` : ""}`;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const currentInc = incidents[selectedIncidentIdx] || incidents[0];

  // Filtered registry
  const filteredRegistry = useMemo(() => {
    return [...extraRegistry, ...registryData].filter((r) => {
      const matchCat = registryFilter === "All" || (registryFilter === "Critical" ? r.pri === "Critical" : r.cat === registryFilter);
      const matchSearch =
        !registrySearch.trim() ||
        JSON.stringify(r).toLowerCase().includes(registrySearch.toLowerCase().trim());
      return matchCat && matchSearch;
    });
  }, [registryFilter, registrySearch, extraRegistry]);

  // Master Search Catalog for Command Palette
  const searchCatalog = useMemo(() => {
    const items = [];

    // 1. Pages & Modules (14 items)
    Object.entries(PAGE_TITLES).forEach(([id, title]) => {
      const g = navGroups.find((grp) => grp.items.some((it) => it.id === id));
      const itm = g ? g.items.find((it) => it.id === id) : null;
      items.push({
        id: `page-${id}`,
        type: "pages",
        pageId: id,
        title,
        subtitle: g ? `${g.group} Module` : "System Module",
        icon: itm ? itm.icon : "dashboard",
        badge: itm && itm.badge ? itm.badge : "Module",
        badgeCls: "bg-emerald-100 text-emerald-800 border border-emerald-300",
      });
    });

    // 2. Live Incidents
    incidents.forEach((inc) => {
      items.push({
        id: `case-${inc.id}`,
        type: "cases",
        pageId: "cases",
        title: `${inc.id} — ${inc.species}`,
        subtitle: `${inc.location} • Squad: ${inc.assigned} • ${inc.status}`,
        icon: "emergency",
        badge: inc.priority,
        badgeCls:
          String(inc.priority).toLowerCase() === "critical"
            ? "bg-red-100 text-red-800 border border-red-300"
            : "bg-amber-100 text-amber-800 border border-amber-300",
        rawIncident: inc,
      });
    });

    // 3. Poly-Clinics & Hospitals
    polyclinicsData.forEach((h, idx) => {
      items.push({
        id: `hospital-${idx}`,
        type: "hospitals",
        pageId: "veterinary",
        title: h.name,
        subtitle: `${h.type} • ${h.address} • ${h.beds}`,
        icon: "local_hospital",
        badge: h.status || "Facility",
        badgeCls: "bg-blue-100 text-blue-800 border border-blue-300",
      });
    });

    // 4. Transport Fleet
    vansData.forEach((v) => {
      items.push({
        id: `van-${v.id}`,
        type: "fleet",
        pageId: "transport",
        title: `${v.name} (${v.callsign})`,
        subtitle: `Driver: ${v.driver} • ${v.loc} • O2/Hoist: ${v.o2}/${v.hoist}`,
        icon: "ambulance",
        badge: v.status,
        badgeCls:
          /dispatch|transit|en.?route/i.test(v.status)
            ? "bg-amber-100 text-amber-800 border border-amber-300"
            : "bg-emerald-100 text-emerald-800 border border-emerald-300",
      });
    });

    // 5. Statutory Directives & Legal Repository
    gazetteDocsData.forEach((doc) => {
      items.push({
        id: `gazette-${doc.id}`,
        type: "legal",
        pageId: "gazette",
        title: doc.title,
        subtitle: `${doc.gazetteNo} • ${doc.sec} (${doc.date})`,
        icon: "gavel",
        badge: doc.id,
        badgeCls: "bg-purple-100 text-purple-800 border border-purple-300",
      });
    });

    return items;
  }, []);

  // Filtered search results for Command Palette
  const filteredPaletteResults = useMemo(() => {
    const q = paletteQuery.toLowerCase().trim();
    return searchCatalog.filter((item) => {
      const matchCat = paletteCategory === "all" || item.type === paletteCategory;
      if (!matchCat) return false;
      if (!q) return true;
      const haystack = `${item.title} ${item.subtitle} ${item.badge} ${item.pageId}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [searchCatalog, paletteQuery, paletteCategory]);

  const handleSelectPaletteItem = (item) => {
    setShowCommandPalette(false);
    setPaletteQuery("");
    if (item.type === "cases" && item.rawIncident) {
      setSelectedCaseModal(item.rawIncident);
      addToast("Case Dossier Loaded", `Loaded statutory file ${item.rawIncident.id}`, "success");
      return;
    }
    if (item.pageId) {
      switchPage(item.pageId);
      addToast("Module Switched", `Loaded ${item.title}`, "info");
    }
  };

  const handleAdvanceStage = () => {
    if (workflowStage < 7) {
      setWorkflowStage((s) => s + 1);
      addToast(
        "Workflow Protocol Advanced",
        `Stage ${workflowStage + 1} of 7 signed off by Dr. K. S. Mukherjee, IAS. DSC timestamp recorded.`,
        "success"
      );
    } else {
      addToast("Case Protocol Sealed", "All 7 statutory stages completed. Case filed to Directorate Archives.", "info");
    }
  };

  const handleNewCase = (form) => {
    const num = 1000 + extraRegistry.length + 1;
    const record = {
      id: `WB-KMC-2026-${num}`,
      time: now.toLocaleString(),
      icon: form.species === "Canine" ? "pets" : "cruelty_free",
      sp: form.species,
      cat: form.species,
      loc: form.location.trim(),
      pri: form.priority,
      lvl: "Level 2 (District)",
      squad: "Awaiting Assignment",
      status: "New / Unverified",
      statusBadge: "bg-amber-50 text-amber-700 border border-amber-200",
      desc: form.description,
    };
    setExtraRegistry((list) => [record, ...list]);
    setShowNewCaseModal(false);
    addToast("Incident Case Logged", `${record.id} • ${record.sp} at ${record.loc}`, "success");
  };

  const handleExportDossier = () => {
    downloadGovPdf("pashusahay-gazette-dossier.pdf", "PashuSahay - State Animal Welfare Gazette Dossier", [
      "Official consolidated gazette dossier - Government of West Bengal",
      `Generated: ${now.toLocaleString()}`,
      `Jurisdiction: ${district}`,
      `Statutory cases in current registry: ${registryData.length + extraRegistry.length}`,
      "Digitally signed: Dr. K. S. Mukherjee, IAS (Joint Secy, ARD Dept)",
      "DSC Reference: #8a3f91 (Verified)",
      "",
      "This document is an export of the on-screen statutory register.",
    ]);
    addToast("Gazette Dossier Downloaded", "Official PDF report saved with the current registry snapshot.", "success");
  };

  return (
    <div className="gov-desktop bg-[#f7faf8] text-stone-900 font-sans antialiased min-h-screen selection:bg-emerald-900 selection:text-white">
      {/* Top 3px National / State Ribbon */}
      <div className="h-1 w-full bg-gradient-to-r from-[#FF9933] via-white to-[#138808] fixed top-0 left-0 right-0 z-50 shadow-sm" />

      {/* ======================= SIDEBAR ======================= */}
      <aside className={`fixed left-0 top-1 bottom-0 w-[260px] bg-[#0c3327] text-stone-100 z-40 flex flex-col border-r border-[#154635] shadow-xl transition-transform duration-300 ${sidebarCollapsed ? "-translate-x-full" : "translate-x-0"}`}>
        {/* Government Crest & Brand */}
        <div className="p-4 border-b border-[#154635] bg-[#08261d]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-emerald-600 to-[#0e4837] border border-amber-400/40 flex items-center justify-center text-amber-300 shadow-md flex-shrink-0">
              <Icon n="pets" c="text-[24px]" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-bold text-sm tracking-wide text-white leading-tight truncate">
                পশু সহায় • PashuSahay
              </span>
              <span className="text-[11px] font-semibold text-amber-300/90 tracking-wider uppercase truncate">
                Govt of West Bengal
              </span>
              <span className="text-[10px] text-emerald-300/70 font-mono tracking-tight truncate">
                Sec. 38 PCA Act Statutory HQ
              </span>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-[11px] bg-[#0c3327] px-2.5 py-1 rounded border border-[#1b5340] text-emerald-200">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Local Control Terminal
            </span>
            <span className="font-mono text-[10px] text-amber-300">#WB-04</span>
          </div>

          {/* Quick Command Palette Button in Sidebar */}
          <button
            type="button"
            onClick={() => setShowCommandPalette(true)}
            className="w-full mt-2.5 flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#0e3b2e] hover:bg-[#134939] border border-[#1b5340] text-xs text-emerald-200 transition-colors shadow-inner group"
          >
            <div className="flex items-center gap-2">
              <Icon n="search" c="text-emerald-400 text-[16px] group-hover:text-amber-300 transition-colors" />
              <span className="text-[11px] font-medium text-emerald-200/90">Quick Search...</span>
            </div>
            <kbd className="px-1.5 py-0.5 rounded bg-[#08261d] text-[10px] font-mono text-amber-300 font-bold border border-[#1b5340]">
              Ctrl+K
            </kbd>
          </button>
        </div>

        {/* Navigation Categories - SWITCHES ACTIVE PAGE VIEW */}
        <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4 gov-scrollbar">
          {navGroups.map((g) => (
            <div key={g.group} className="space-y-1">
              <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-400/60">
                {g.group}
              </div>
              {g.items.map((it) => {
                const isActive = activeNav === it.id;
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => (it.id === "signout" ? handleSignOut() : switchPage(it.id))}
                    className={`relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                      isActive
                        ? "bg-gradient-to-r from-emerald-800 to-[#124b37] text-white font-bold shadow-sm border border-emerald-500/40 before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-1.5 before:bg-amber-400 before:rounded-r"
                        : it.id === "signout"
                        ? "text-red-200/90 hover:bg-red-900/40 hover:text-white"
                        : "text-emerald-100/75 hover:bg-[#124232] hover:text-white"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <Icon
                        n={it.icon}
                        c={`text-[18px] ${isActive ? "text-amber-300" : "text-emerald-300/80"}`}
                      />
                      <span className="truncate">{it.label}</span>
                    </div>
                    {it.badge && (
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                          it.badge === "Live" || it.badge === "3 Alerts"
                            ? "bg-red-500 text-white animate-pulse"
                            : isActive
                            ? "bg-amber-400 text-emerald-950 font-bold"
                            : "bg-[#164b39] text-emerald-200"
                        }`}
                      >
                        {it.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Session Officer Card Footer */}
        <div className="p-3 border-t border-[#154635] bg-[#08261d]">
          <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[#0c3327] border border-[#1b5340]">
            <div className="w-8 h-8 rounded-full bg-emerald-700 border border-emerald-400/40 flex items-center justify-center text-white font-bold text-xs flex-shrink-0">
              KM
            </div>
            <div className="flex flex-col min-w-0 flex-1">
              <span className="text-xs font-semibold text-white truncate leading-tight">
                Dr. K. S. Mukherjee, IAS
              </span>
              <span className="text-[10px] text-emerald-300 truncate">
                Joint Secy & Vet Director
              </span>
              <span className="text-[9px] font-mono text-amber-300/90 truncate">
                DSC: #8a3f91 (Verified)
              </span>
            </div>
            <button
              title="Sign Out Session"
              onClick={handleSignOut}
              className="p-1 hover:bg-[#154635] rounded text-emerald-300 hover:text-white"
              type="button"
            >
              <Icon n="lock" c="text-[16px]" />
            </button>
          </div>
        </div>
      </aside>

      {/* ======================= MAIN CONTENT ======================= */}
      <div className={`transition-all duration-300 ease-in-out ${sidebarCollapsed ? "pl-0" : "pl-[260px]"}`}>
        {/* Top Navbar */}
        <header className={`fixed top-0 right-0 h-16 bg-white/95 backdrop-blur-md border-b border-stone-200/90 z-30 flex items-center justify-between px-3 lg:px-5 shadow-[0_1px_4px_rgba(0,0,0,0.03)] select-none transition-all duration-300 ease-in-out ${sidebarCollapsed ? "left-0" : "left-[260px]"}`}>
          {/* Breadcrumb & Clock */}
          <div className="flex items-center gap-2.5 min-w-0 mr-2">
            <button
              type="button"
              aria-label={sidebarCollapsed ? "Expand navigation" : "Collapse navigation"}
              title="Toggle navigation (Ctrl+B)"
              onClick={() => setSidebarCollapsed((v) => !v)}
              className="p-1.5 rounded-lg text-stone-600 hover:text-stone-900 hover:bg-stone-100 flex-shrink-0"
            >
              <Icon n="menu" c="text-[20px]" />
            </button>
            {/* Breadcrumb */}
            <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-600 whitespace-nowrap flex-shrink-0">
              <button
                type="button"
                onClick={() => switchPage("dashboard")}
                className="text-emerald-800 hover:text-emerald-950 font-bold hover:underline"
              >
                Govt of West Bengal
              </button>
              <Icon n="chevron_right" c="text-[14px] text-stone-400" />
              <span className="text-stone-900 font-bold">
                {PAGE_TITLES[activeNav] || "Command Console"}
              </span>
            </div>

            <div className="h-4 w-px bg-stone-300 hidden xl:block" />

            {/* Live Clock Pill (hidden on narrow screens to prevent overlapping language dropdown) */}
            <div className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-stone-100 text-stone-700 text-xs font-mono font-medium border border-stone-200 whitespace-nowrap flex-shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse flex-shrink-0" />
              <span>{now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }).toUpperCase()} IST</span>
              <span className="text-stone-300">•</span>
              <span>{now.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</span>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-2 shrink-0 ml-auto">
            <LanguageSelector variant="desktop" theme="light" showQuickPills={false} />

            {/* Emergency Hotline 1962 Status Button & Popover */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setShowHotlineModal(!showHotlineModal)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-xs font-bold text-emerald-900 transition-all shadow-xs"
              >
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600"></span>
                </span>
                <span>Dial-1962</span>
                <Icon n="expand_more" c={`text-[13px] text-emerald-700 transition-transform ${showHotlineModal ? "rotate-180" : ""}`} />
              </button>

              {showHotlineModal && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowHotlineModal(false)} />
                  <div className="absolute right-0 mt-2 w-96 bg-white border border-stone-200 rounded-2xl shadow-2xl py-3 px-4 z-50 text-xs animate-in fade-in zoom-in-95 duration-150">
                    <div className="flex items-center justify-between border-b border-stone-100 pb-2.5">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-red-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                          1962
                        </div>
                        <div>
                          <div className="font-bold text-stone-900 text-xs">National Animal Emergency Grid</div>
                          <div className="text-[10px] text-stone-500">WB Central Dispatch Exchange</div>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                        100% ONLINE
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 my-3">
                      <div className="p-2 rounded-xl bg-stone-50 border border-stone-200">
                        <div className="text-[10px] text-stone-500 uppercase font-bold">Trunk Capacity</div>
                        <div className="text-sm font-bold text-stone-900 mt-0.5">14 / 16 Active</div>
                        <div className="text-[10px] text-emerald-700 font-medium">Operators Logged</div>
                      </div>
                      <div className="p-2 rounded-xl bg-stone-50 border border-stone-200">
                        <div className="text-[10px] text-stone-500 uppercase font-bold">Avg Pickup Time</div>
                        <div className="text-sm font-bold text-stone-900 mt-0.5">3.8 Seconds</div>
                        <div className="text-[10px] text-emerald-700 font-medium">Zero Call Queue</div>
                      </div>
                      <div className="p-2 rounded-xl bg-stone-50 border border-stone-200">
                        <div className="text-[10px] text-stone-500 uppercase font-bold">Today's Inbound</div>
                        <div className="text-sm font-bold text-stone-900 mt-0.5">1,420 Calls</div>
                        <div className="text-[10px] text-blue-700 font-medium">Verified Distress</div>
                      </div>
                      <div className="p-2 rounded-xl bg-stone-50 border border-stone-200">
                        <div className="text-[10px] text-stone-500 uppercase font-bold">Auto-Dispatched</div>
                        <div className="text-sm font-bold text-stone-900 mt-0.5">89 Units</div>
                        <div className="text-[10px] text-purple-700 font-medium">Hydraulic / Paravet</div>
                      </div>
                    </div>

                    <div className="space-y-1.5 bg-stone-50 p-2.5 rounded-xl border border-stone-200 text-[11px]">
                      <div className="flex justify-between items-center text-stone-700">
                        <span className="font-medium">Toll-Free Helpline:</span>
                        <span className="font-mono font-bold text-red-700">1962 (24x7 Active)</span>
                      </div>
                      <div className="flex justify-between items-center text-stone-700">
                        <span className="font-medium">State Secretariat Trunk:</span>
                        <span className="font-mono font-bold text-stone-900">033-2556-5611</span>
                      </div>
                      <div className="flex justify-between items-center text-stone-700">
                        <span className="font-medium">Belgachia Apex Trauma:</span>
                        <span className="font-mono font-bold text-stone-900">Ext #104</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 mt-3 pt-2 border-t border-stone-100">
                      <button
                        type="button"
                        onClick={() => {
                          switchPage("rescues");
                          setShowHotlineModal(false);
                          addToast("Emergency Dispatch Loaded", "Viewing live 1962 mission dispatch grid.", "info");
                        }}
                        className="flex-1 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-xs text-center transition-colors shadow-xs"
                      >
                        Open Rescue Grid
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          addToast("Dial-1962 Exchange Ping Passed", "Latency: 18ms. 16/16 Central PRI trunk lines operational.", "success");
                        }}
                        className="px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs transition-colors"
                      >
                        Ping Exchange
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Notification Bell & Alert Queue Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifMenu(!showNotifMenu)}
                className={`relative p-2 rounded-lg transition-colors ${
                  showNotifMenu ? "bg-stone-200 text-stone-900" : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                <Icon n="notifications" c="text-[20px]" />
                {!notifAcked && <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-red-600 ring-2 ring-white animate-pulse" />}
              </button>

              {showNotifMenu && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowNotifMenu(false)} />
                  <div className="absolute right-0 mt-2 w-96 bg-white border border-stone-200 rounded-2xl shadow-2xl py-3 px-4 z-50 text-xs animate-in fade-in zoom-in-95 duration-150">
                    <div className="flex items-center justify-between border-b border-stone-100 pb-2.5">
                      <div className="flex items-center gap-2">
                        <Icon n="campaign" c="text-red-600 text-[20px]" />
                        <span className="font-bold text-stone-900 text-xs">Statutory Alert Queue</span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${notifAcked ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
                        {notifAcked ? "0 Urgent" : "3 Urgent"}
                      </span>
                    </div>

                    <div className="divide-y divide-stone-100 my-2 max-h-[300px] overflow-y-auto gov-scrollbar">
                      {/* Alert 1 */}
                      <div className="py-2.5 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-800">
                            SECTION 11 PCA WARRANT
                          </span>
                          <span className="text-[10px] text-stone-400">4m ago</span>
                        </div>
                        <div className="font-bold text-stone-900 text-xs">
                          Commercial Breeding Cruelty Warrant Pending
                        </div>
                        <div className="text-[11px] text-stone-600">
                          Ward 88 commercial kennel cruelty report submitted. Joint Secy warrant countersignature required.
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            switchPage("escalations");
                            setShowNotifMenu(false);
                          }}
                          className="text-[11px] font-bold text-emerald-800 hover:underline flex items-center gap-1 pt-0.5"
                        >
                          Review Section 11 Warrant <Icon n="arrow_forward" c="text-[12px]" />
                        </button>
                      </div>

                      {/* Alert 2 */}
                      <div className="py-2.5 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                            LSD BIOLOGICAL RING
                          </span>
                          <span className="text-[10px] text-stone-400">18m ago</span>
                        </div>
                        <div className="font-bold text-stone-900 text-xs">
                          3-km Ring Vaccination Perimeter Active
                        </div>
                        <div className="text-[11px] text-stone-600">
                          4 suspect bovine cases flagged in Ward 108. Paravet team deploying vaccine batch #LSD-WB-99.
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            switchPage("surveillance");
                            setShowNotifMenu(false);
                          }}
                          className="text-[11px] font-bold text-emerald-800 hover:underline flex items-center gap-1 pt-0.5"
                        >
                          View Epidemiological Surveillance <Icon n="arrow_forward" c="text-[12px]" />
                        </button>
                      </div>

                      {/* Alert 3 */}
                      <div className="py-2.5 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800">
                            AMBULANCE ON-SCENE
                          </span>
                          <span className="text-[10px] text-stone-400">32m ago</span>
                        </div>
                        <div className="font-bold text-stone-900 text-xs">
                          Hydraulic Van 02 Arrived at VIP Road
                        </div>
                        <div className="text-[11px] text-stone-600">
                          Case #WB-KMC-2026-0891 (Bovine Compound Fracture). First-stage sedation administered.
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            switchPage("transport");
                            setShowNotifMenu(false);
                          }}
                          className="text-[11px] font-bold text-emerald-800 hover:underline flex items-center gap-1 pt-0.5"
                        >
                          Track Ambulance Telemetry <Icon n="arrow_forward" c="text-[12px]" />
                        </button>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-stone-100 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          setNotifAcked(true);
                          setShowNotifMenu(false);
                          addToast("Notifications Cleared", "All pending alerts marked as acknowledged.", "info");
                        }}
                        disabled={notifAcked}
                        className="text-[11px] text-stone-500 hover:text-stone-800 font-medium disabled:opacity-50"
                      >
                        {notifAcked ? "All acknowledged" : "Mark all acknowledged"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          switchPage("escalations");
                          setShowNotifMenu(false);
                        }}
                        className="text-[11px] font-bold text-emerald-800 hover:underline"
                      >
                        View All Escalations
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

          </div>
        </header>

        {/* Dashboard Body - DYNAMIC MULTI-PAGE VIEW ROUTER */}
        <main className="pt-20 px-6 pb-16 max-w-[1440px] mx-auto space-y-6">
{/* ======================= VIEW 1: DASHBOARD ======================= */}
          {activeNav === "dashboard" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* Mission Header */}
              <section className="bg-white rounded-2xl border border-stone-200 p-6 shadow-sm relative overflow-hidden">
                <div className="absolute right-0 top-0 bottom-0 w-96 bg-gradient-to-l from-emerald-50/70 to-transparent pointer-events-none" />
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900 font-bold text-xs uppercase tracking-wider">
                        <span className="w-2 h-2 rounded-full bg-emerald-600" />
                        State Veterinary Command Console
                      </span>
                      <span className="text-xs font-medium text-stone-500">
                        Department of Animal Resources Development • Govt of West Bengal
                      </span>
                    </div>
                    <h1 className="text-2xl font-black tracking-tight text-stone-900">
                      Government Operations & Emergency Veterinary Directorate
                    </h1>
                    <p className="text-xs text-stone-600 max-w-3xl leading-relaxed">
                      Real-time statutory mission control under the Prevention of Cruelty to Animals (PCA) Act, 1960. 
                      Supervising Dial-1962 distress intake, field triage dispatches, poly-clinic emergency trauma, shelter stall quarantine, and gazette warrants across Kolkata and West Bengal district nodes.
                    </p>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowDispatchModal(true)}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-sm transition-all"
                    >
                      <Icon n="e911_emergency" c="text-[18px]" />
                      <span>Rapid SOS Dispatch</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAdvisoryModal(true)}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-stone-300 hover:bg-stone-50 text-stone-800 text-xs font-semibold shadow-xs transition-all"
                    >
                      <Icon n="campaign" c="text-[18px] text-amber-600" />
                      <span>Issue Public Advisory</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportDossier}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold shadow-sm transition-all"
                    >
                      <Icon n="picture_as_pdf" c="text-[18px]" />
                      <span>Export Gazette Dossier</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => addToast("Telemetry Refreshed", "Statewide GPS feeds & database nodes synced (30s cycle).", "info")}
                      title="Force Live Refresh"
                      className="p-2 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 transition-colors border border-stone-200"
                    >
                      <Icon n="refresh" c="text-[18px]" />
                    </button>
                  </div>
                </div>

                {/* Real-time Status Micro-Bar */}
                <div className="mt-5 pt-4 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-600">
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <Icon n="satellite_alt" c="text-[16px] text-emerald-700" />
                      <span>GPS Telemetry: <strong className="text-stone-900">24 Satellites Active (PDOP 0.8)</strong></span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Icon n="headset_mic" c="text-[16px] text-blue-700" />
                      <span>Dial-1962 Desk: <strong className="text-stone-900">14 Operators Logged</strong></span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Icon n="database" c="text-[16px] text-indigo-700" />
                      <span>INAPH Central Sync: <strong className="text-stone-900">Batch #WB-4491 Confirmed</strong></span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Icon n="shield" c="text-[16px] text-amber-700" />
                      <span>LSD Bio-Buffer Ring: <strong className="text-amber-800">3km Sector 4 Active</strong></span>
                    </span>
                  </div>
                  <span className="text-[11px] font-mono bg-stone-100 px-2 py-0.5 rounded text-stone-600 border border-stone-200">
                    Audit Sequence: WB-ARD-2026-Q4-0091
                  </span>
                </div>
              </section>

              {/* Mission Metrics KPI Grid */}
              <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
                {metrics.map((m, idx) => (
                  <div
                    key={m.label}
                    onClick={() => {
                      if (m.label === "Active Cases") switchPage("cases");
                      else if (m.label === "Active Rescues") switchPage("rescues");
                      else if (m.label === "Poly-Clinics Linked") switchPage("veterinary");
                      else if (m.label === "Ambulance Vans") switchPage("transport");
                      else if (m.label === "Shelter Capacity") switchPage("shelters");
                      else if (m.label === "Gazette Approvals") switchPage("escalations");
                    }}
                    className={`p-3 rounded-xl border ${m.borderCls} ${m.bgCls} flex flex-col justify-between shadow-xs hover:shadow-sm hover:scale-[1.02] transition-all cursor-pointer group`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className={`w-7 h-7 rounded-lg ${m.bgCls} border ${m.borderCls} flex items-center justify-center flex-shrink-0`}>
                        <Icon n={m.icon} c={`text-[16px] ${m.valCls}`} />
                      </div>
                      {m.pulse ? (
                        <span className="px-1.5 py-0.5 rounded-full bg-red-100 border border-red-300 text-red-700 text-[9px] font-bold uppercase animate-pulse">
                          Urgent
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono text-stone-400 group-hover:text-stone-700">
                          #{idx + 1}
                        </span>
                      )}
                    </div>
                    <div>
                      <div className={`text-xl font-black tracking-tight ${m.valCls} leading-none`}>
                        {m.val}
                      </div>
                      <div className="text-[11px] font-bold text-stone-900 mt-1.5 leading-snug group-hover:text-emerald-950">
                        {m.label}
                      </div>
                      <div className={`text-[10px] mt-0.5 truncate font-medium ${m.subCls}`}>
                        {m.sub}
                      </div>
                    </div>
                  </div>
                ))}
              </section>

              {/* Tactical Radar Preview & Dossier Workflow */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* GIS Preview */}
                <Panel className="lg:col-span-7 flex flex-col p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-100">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center">
                        <Icon n="public" c="text-[20px]" />
                      </div>
                      <div>
                        <h2 className="text-base font-bold text-stone-900 leading-tight">
                          Live GIS Tactical Operations Grid
                        </h2>
                        <p className="text-xs text-stone-500">
                          Kolkata Metropolitan & Suburban Animal Quarantine Corridors
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => switchPage("map")}
                      className="px-3 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition-colors flex items-center gap-1"
                    >
                      <span>Full Screen Radar</span>
                      <Icon n="arrow_forward" c="text-[14px]" />
                    </button>
                  </div>

                  {/* Real Interactive Leaflet Dashboard Map (Satellite / Streets / Dark) */}
                  <RealDashboardMap
                    incidents={incidents}
                    selectedIncidentIdx={selectedIncidentIdx}
                    setSelectedIncidentIdx={setSelectedIncidentIdx}
                    onOpenFullscreen={() => switchPage("map")}
                    addToast={addToast}
                  />

                  {/* Telemetry HUD */}
                  <div className="mt-3.5 p-3 rounded-xl bg-stone-50 border border-stone-200 flex items-center justify-between gap-3 text-xs">
                    <div className="truncate">
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full mr-2 ${currentInc.priCls}`}>
                        {currentInc.priority}
                      </span>
                      <strong className="text-stone-900">{currentInc.id}:</strong>{" "}
                      <span className="text-stone-700">{currentInc.species} at {currentInc.location}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedCaseModal(currentInc)}
                      className="px-3 py-1 bg-emerald-800 hover:bg-emerald-900 text-white font-bold rounded-lg shrink-0 shadow-xs"
                    >
                      View Dossier
                    </button>
                  </div>
                </Panel>

                {/* Queue & Dossier Column */}
                <div className="lg:col-span-5 flex flex-col space-y-4">
                  <Panel className="p-4 space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-stone-100">
                      <div className="flex items-center gap-2">
                        <Icon n="assignment_late" c="text-red-600 text-[20px]" />
                        <h2 className="text-sm font-bold text-stone-900">Urgent Triage Queue</h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => switchPage("cases")}
                        className="text-xs text-emerald-800 font-bold hover:underline"
                      >
                        All 142 Cases →
                      </button>
                    </div>

                    <div className="space-y-2 max-h-[180px] overflow-y-auto gov-scrollbar pr-1">
                      {incidents.slice(0, 3).map((inc, i) => (
                        <div
                          key={inc.id}
                          onClick={() => setSelectedIncidentIdx(i)}
                          className={`p-2.5 rounded-xl border cursor-pointer transition-all ${
                            selectedIncidentIdx === i
                              ? "bg-emerald-50/90 border-emerald-500 shadow-sm"
                              : "bg-white hover:bg-stone-50 border-stone-200"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-xs font-bold text-stone-900">{inc.id}</span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${inc.priCls}`}>{inc.priority}</span>
                          </div>
                          <div className="text-xs font-semibold text-stone-800 mt-1 truncate">{inc.species} • {inc.location}</div>
                        </div>
                      ))}
                    </div>
                  </Panel>

                  {/* 7-Stage Workflow Stepper */}
                  <Panel className="p-4 space-y-3 flex-1">
                    <div className="flex items-center justify-between pb-2 border-b border-stone-100">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">Statutory Protocol</span>
                        <h3 className="text-xs font-bold text-stone-900">{currentInc.id} Dossier</h3>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold text-xs border border-emerald-200">
                        Stage {workflowStage} of 7
                      </span>
                    </div>

                    <div className="space-y-2 py-1 max-h-[240px] overflow-y-auto gov-scrollbar">
                      {stepsTemplate.map((step) => {
                        const isDone = step.n < workflowStage;
                        const isCurrent = step.n === workflowStage;
                        return (
                          <div key={step.n} className={`flex items-start gap-2.5 text-xs ${step.n > workflowStage ? "opacity-45" : "opacity-100"}`}>
                            <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold mt-0.5 ${isDone ? "bg-emerald-700 text-white" : isCurrent ? "bg-amber-500 text-white animate-pulse" : "bg-stone-200 text-stone-600"}`}>
                              {isDone ? "✓" : isCurrent ? "●" : step.n}
                            </span>
                            <div className="min-w-0">
                              <span className={`font-semibold leading-tight ${isCurrent ? "text-amber-800 font-bold" : "text-stone-800"}`}>{step.title}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="pt-2 border-t border-stone-100 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAdvanceStage}
                        disabled={workflowStage >= 7}
                        className="flex-1 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-all flex items-center justify-center gap-1.5"
                      >
                        <Icon n="check_circle" c="text-[15px]" />
                        <span>{workflowStage >= 7 ? "Sealed" : "Approve Stage"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedCaseModal(currentInc)}
                        className="px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold border border-stone-300"
                      >
                        Full Dossier
                      </button>
                    </div>
                  </Panel>
                </div>
              </section>

              {/* Direct Page Jump Hub */}
              <section className="p-4 bg-white rounded-2xl border border-stone-200 shadow-sm space-y-3">
                <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-600">
                    Directorate Modules & Quick Navigation
                  </h3>
                  <span className="text-xs text-stone-400">14 Active Cadre Nodes</span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2.5">
                  {[
                    { id: "cases", label: "Incident Registry", icon: "assignment", color: "text-emerald-700 bg-emerald-50 border-emerald-200" },
                    { id: "rescues", label: "Rescue Grid", icon: "emergency", color: "text-red-700 bg-red-50 border-red-200" },
                    { id: "map", label: "Tactical Radar", icon: "map", color: "text-blue-700 bg-blue-50 border-blue-200" },
                    { id: "veterinary", label: "Poly-Clinics", icon: "local_hospital", color: "text-indigo-700 bg-indigo-50 border-indigo-200" },
                    { id: "surveillance", label: "Bio-Security", icon: "health_and_safety", color: "text-amber-700 bg-amber-50 border-amber-200" },
                    { id: "transport", label: "Ambulance Fleet", icon: "ambulance", color: "text-cyan-700 bg-cyan-50 border-cyan-200" },
                    { id: "audit", label: "Audit Ledger", icon: "history_edu", color: "text-stone-700 bg-stone-50 border-stone-200" },
                  ].map((btn) => (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => switchPage(btn.id)}
                      className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1.5 hover:shadow-sm transition-all font-semibold text-xs text-center ${btn.color}`}
                    >
                      <Icon n={btn.icon} c="text-[22px]" />
                      <span className="leading-tight">{btn.label}</span>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* ======================= VIEW 2: ACTIVE INCIDENT CASES ======================= */}
          {activeNav === "cases" && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-white rounded-2xl border border-stone-200 shadow-sm">
                <div>
                  <h1 className="text-xl font-black text-stone-900 leading-tight">
                    District Animal Case Registry & Investigation Records
                  </h1>
                  <p className="text-xs text-stone-500 mt-1">
                    Statutory case logs under Kolkata Metropolitan Jurisdiction (Filtered: Active Operational)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewCaseModal(true)}
                    className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5"
                  >
                    <Icon n="add_circle" c="text-[16px]" />
                    <span>Log New Incident Case</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const rows = [["Case ID", "Logged Time", "Species", "Locality", "Priority", "Authority Level", "Assigned Unit", "Status"]];
                      [...extraRegistry, ...registryData].forEach((r) => rows.push([r.id, r.time, r.sp, r.loc, r.pri, r.lvl, r.squad, r.status]));
                      downloadGovFile("district-case-registry.csv", rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n"), "text/csv;charset=utf-8;");
                      addToast("CSV Exported", `${rows.length - 1} registry cases exported to spreadsheet format.`, "success");
                    }}
                    className="px-3 py-2 bg-white hover:bg-stone-50 text-stone-800 border border-stone-300 rounded-lg text-xs font-semibold shadow-xs flex items-center gap-1"
                  >
                    <Icon n="download" c="text-[16px]" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              {/* Advanced Filter Bar */}
              <div className="p-4 bg-white rounded-xl border border-stone-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-bold text-stone-500 mr-1">Filter Species:</span>
                  {["All", "Critical", "Bovine", "Canine", "Equine", "Caprine", "Avian"].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setRegistryFilter(cat)}
                      className={`px-3 py-1 text-xs rounded-lg font-semibold transition-colors ${
                        registryFilter === cat
                          ? "bg-emerald-800 text-white shadow-xs"
                          : "bg-stone-100 hover:bg-stone-200 text-stone-700"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <label className="relative flex items-center">
                    <Icon n="search" c="absolute left-2.5 text-[15px] text-stone-400" />
                    <input
                      type="search"
                      value={registrySearch}
                      onChange={(e) => setRegistrySearch(e.target.value)}
                      placeholder="Search case ID, species, locality..."
                      aria-label="Search case registry"
                      className="w-56 pl-8 pr-3 py-1.5 bg-stone-50 border border-stone-300 rounded-lg text-xs text-stone-800 focus:outline-none focus:border-emerald-700"
                    />
                  </label>
                  <div className="text-xs text-stone-500 font-medium whitespace-nowrap">
                    Showing <strong>{filteredRegistry.length}</strong> records
                  </div>
                </div>
              </div>

              {/* Main Registry Table */}
              <Panel className="overflow-hidden">
                <div className="w-full overflow-x-auto gov-scrollbar">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-stone-100/80 text-stone-600 uppercase text-[10px] font-bold tracking-wider border-b border-stone-200">
                        <th className="py-3 px-4">Case ID</th>
                        <th className="py-3 px-4">Logged Time</th>
                        <th className="py-3 px-4">Species & Category</th>
                        <th className="py-3 px-4">Locality / Borough</th>
                        <th className="py-3 px-4">Priority</th>
                        <th className="py-3 px-4">Authority Level</th>
                        <th className="py-3 px-4">Assigned Unit</th>
                        <th className="py-3 px-4">Live Status</th>
                        <th className="py-3 px-4 text-right">Statutory Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200 text-stone-800 font-medium">
                      {filteredRegistry.map((r, i) => (
                        <tr key={r.id} className={`hover:bg-emerald-50/40 transition-colors ${i % 2 === 1 ? "bg-stone-50/40" : "bg-white"}`}>
                          <td className="py-3 px-4 font-mono font-bold text-emerald-900">{r.id}</td>
                          <td className="py-3 px-4 text-stone-500 whitespace-nowrap">{r.time}</td>
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-stone-900">
                              <Icon n={r.icon} c="text-[16px] text-emerald-700" />
                              <span>{r.sp}</span>
                            </span>
                          </td>
                          <td className="py-3 px-4 text-stone-700">{r.loc}</td>
                          <td className="py-3 px-4">
                            <Pill c={PRI[r.pri] || PRI.Medium}>{r.pri}</Pill>
                          </td>
                          <td className="py-3 px-4 text-stone-600">{r.lvl}</td>
                          <td className="py-3 px-4 font-medium text-stone-800">{r.squad}</td>
                          <td className="py-3 px-4">
                            <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${r.statusBadge}`}>{r.status}</span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                const match = incidents.find((inc) => inc.id.replace(/^#/, "") === String(r.id).replace(/^#/, "")) || {
                                  id: r.id,
                                  priority: r.pri,
                                  priCls: PRI[r.pri] || "",
                                  species: r.sp,
                                  location: r.loc,
                                  geo: "22.5726° N, 88.3639° E",
                                  desc: `Statutory recorded case regarding ${r.sp} at ${r.loc}.`,
                                  assigned: r.squad,
                                  eta: "In-Progress",
                                  status: r.status,
                                  statusCls: "text-emerald-800 font-bold",
                                  hospital: "Belgachia Apex Veterinary Poly-clinic",
                                  shelterStall: "Infirmary Stall Allocated",
                                  reporter: "Verified Citizen Intake",
                                  stage: 5,
                                };
                                setSelectedCaseModal(match);
                              }}
                              className="px-2.5 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold mr-1.5 transition-colors border border-emerald-200"
                            >
                              Dossier
                            </button>
                            <button
                              type="button"
                              onClick={() => switchPage("map")}
                              className="px-2 py-1 rounded bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold transition-colors"
                            >
                              Radar
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>
            </div>
          )}

          {/* ======================= VIEW 3: RESCUE & EMERGENCY TRIAGE GRID ======================= */}
          {activeNav === "rescues" && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-black text-stone-900 leading-tight">
                    Emergency Rescue Operations & Tactical Dispatch Grid
                  </h1>
                  <p className="text-xs text-stone-500 mt-1">
                    Live coordination between Dial-1962, KMC Traffic Control, and Mobile Veterinary Response Squads
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDispatchModal(true)}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold shadow-sm flex items-center gap-1.5"
                >
                  <Icon n="e911_emergency" c="text-[18px]" />
                  <span>Immediate SOS Dispatch</span>
                </button>
              </div>

              {/* Active Missions Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {incidents.slice(0, 3).map((inc) => (
                  <div key={inc.id} className="p-4 bg-white rounded-xl border border-stone-200 shadow-xs space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-emerald-950">{inc.id}</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${inc.priCls}`}>
                        {inc.priority} Triage
                      </span>
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-stone-900">{inc.species}</h4>
                      <p className="text-xs text-stone-600 mt-0.5 flex items-center gap-1">
                        <Icon n="location_on" c="text-[14px] text-red-600" />
                        <span>{inc.location}</span>
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-stone-50 border border-stone-200 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="text-stone-500">Responding Squad:</span>
                        <span className="font-bold text-stone-900">{inc.assigned}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-stone-500">Status / ETA:</span>
                        <span className="font-bold text-red-700">{inc.eta}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setSelectedCaseModal(inc)}
                        className="flex-1 py-1.5 bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold rounded-lg shadow-xs"
                      >
                        Inspect Case
                      </button>
                      <button
                        type="button"
                        onClick={() => addToast("Ambulance Rerouted", `Van assigned to ${inc.id} refreshed.`, "info")}
                        className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold rounded-lg border border-stone-300"
                      >
                        Reroute
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Tactical Response Squads Roster */}
              <Panel className="p-5 space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-stone-100">
                  <div className="flex items-center gap-2">
                    <Icon n="badge" c="text-emerald-700 text-[20px]" />
                    <h3 className="text-base font-bold text-stone-900">Tactical Response Squads Roster</h3>
                  </div>
                  <span className="text-xs text-stone-500">5 Units on Active Duty</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {[
                    { name: "KMC Mobile Squad Alpha", reg: "Van 02", officer: "Dr. K. Banerjee (BVSc)", status: "On Active Mission", statusCls: "bg-red-100 text-red-800" },
                    { name: "KMC Mobile Squad Beta", reg: "Van 01", officer: "Paravet A. Roy", status: "Stationed / Ready", statusCls: "bg-emerald-100 text-emerald-800" },
                    { name: "Field Paravet Team 06", reg: "Van 04", officer: "Paravet T. Roy", status: "Quarantine Staging", statusCls: "bg-amber-100 text-amber-800" },
                    { name: "Mounted Police Vet Cell", reg: "Horse Transport 01", officer: "Col. Dr. R. K. Varma", status: "On-Site Triage", statusCls: "bg-blue-100 text-blue-800" },
                    { name: "Forest Wildlife Responders", reg: "Van 06", officer: "Squad Leader S. Roy", status: "Stationed / Aviary", statusCls: "bg-emerald-100 text-emerald-800" },
                  ].map((sq) => (
                    <div key={sq.name} className="p-3 rounded-lg bg-stone-50 border border-stone-200 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <strong className="text-stone-900 font-bold">{sq.name}</strong>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${sq.statusCls}`}>{sq.status}</span>
                      </div>
                      <div className="text-stone-600">Officer In-Charge: <strong>{sq.officer}</strong></div>
                      <div className="text-stone-500 text-[11px]">Assigned Vehicle: {sq.reg}</div>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
          )}

          {/* ======================= VIEW 4: GIS TACTICAL RADAR (FULL SCREEN VIEW) ======================= */}
          {activeNav === "map" && (
            <GisTacticalRadar
              incidents={incidents}
              selectedIncidentIdx={selectedIncidentIdx}
              setSelectedIncidentIdx={setSelectedIncidentIdx}
              vansData={vansData}
              polyclinicsData={polyclinicsData}
              sheltersData={sheltersData}
              activeLayer={activeLayer}
              setActiveLayer={setActiveLayer}
              layers={layers}
              onViewDossier={(inc) => setSelectedCaseModal(inc)}
              addToast={addToast}
            />
          )}

          {/* ======================= VIEW 5: VETERINARY POLY-CLINICS NETWORK ======================= */}
          {activeNav === "veterinary" && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-black text-stone-900 leading-tight">
                    Apex Veterinary Hospitals & Referral Poly-Clinic Network
                  </h1>
                  <p className="text-xs text-stone-500 mt-1">
                    State teaching hospitals, surgical operation theaters, and trauma ICU infrastructure
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => addToast("Referral Initiated", "Inter-hospital referral transfer request window opened.", "info")}
                  className="px-4 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5"
                >
                  <Icon n="local_hospital" c="text-[18px]" />
                  <span>New Poly-Clinic Referral</span>
                </button>
              </div>

              {/* Hospital Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {polyclinicsData.map((h) => (
                  <div key={h.name} className="p-5 bg-white rounded-2xl border border-stone-200 shadow-xs space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-stone-900">{h.name}</h3>
                        <p className="text-xs text-emerald-800 font-semibold">{h.type}</p>
                        <p className="text-[11px] text-stone-500 mt-0.5">{h.address}</p>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold shrink-0 ${h.statusBadge}`}>
                        {h.status}
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/80 space-y-1.5 text-xs">
                      <div>Superintendent: <strong className="text-stone-900">{h.superintendent}</strong></div>
                      <div>Trauma Stalls & ICU: <strong className="text-stone-800">{h.beds}</strong></div>
                      <div>Diagnostic Radiology: <strong className="text-stone-800">{h.radiology}</strong></div>
                      <div>Hoist Infrastructure: <strong className="text-stone-800">{h.hoist}</strong></div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-stone-100 text-xs">
                      <span>Duty Surgeons Logged: <strong className="text-emerald-800">{h.surgeonsOnFloor} Officers</strong></span>
                      <button
                        type="button"
                        onClick={() => addToast("Direct Comms Linked", `Dialed hotline for ${h.name}.`, "success")}
                        className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-lg font-semibold text-xs transition-colors border border-stone-300"
                      >
                        Contact Floor
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Live Surgical OT Schedule */}
              <Panel className="p-5 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-stone-100">
                  <div className="flex items-center gap-2">
                    <Icon n="medical_services" c="text-indigo-700 text-[20px]" />
                    <h3 className="text-base font-bold text-stone-900">Today's Active Surgical & Trauma Schedule</h3>
                  </div>
                  <span className="text-xs text-stone-500">4 Major Procedures Scheduled</span>
                </div>
                <div className="space-y-2">
                  {otScheduleData.map((ot) => (
                    <div key={ot.caseId} className="p-3 rounded-lg bg-stone-50 border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-stone-500 font-bold">{ot.time}</span>
                        <span className="font-mono font-bold text-emerald-900">{ot.caseId}</span>
                        <span className="font-bold text-stone-900">{ot.sp}:</span>
                        <span className="text-stone-700">{ot.proc}</span>
                      </div>
                      <div className="flex items-center gap-4 text-stone-600">
                        <span>Surgeon: <strong>{ot.surgeon}</strong></span>
                        <span className="font-medium text-indigo-900">{ot.ot}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
          )}

          {/* ======================= VIEW 6: EPIDEMIOLOGICAL WATCH ======================= */}
          {activeNav === "surveillance" && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-black text-stone-900 leading-tight">
                    Animal Health & Epidemiological Surveillance Matrix
                  </h1>
                  <p className="text-xs text-stone-500 mt-1">
                    Continuous pathogen tracking and bio-security containment under Section 14 Contagious Diseases Act
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => addToast("Containment Order Issued", "Emergency 3km quarantine buffer reaffirmed for Sector 4.", "warning")}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5"
                >
                  <Icon n="shield" c="text-[18px]" />
                  <span>Issue Quarantine Directive</span>
                </button>
              </div>

              {/* Disease Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {diseasesData.map((d) => (
                  <div key={d.name} className="p-5 bg-white rounded-2xl border border-stone-200 shadow-xs space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-stone-900">{d.name}</h3>
                        <p className="text-xs text-stone-500 mt-0.5">{d.cluster}</p>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${d.tagCls}`}>{d.tag}</span>
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <div className="flex justify-between text-xs font-medium">
                        <span className="text-stone-600">{d.metric}</span>
                        <span className="font-bold text-stone-900">{d.stat}</span>
                      </div>
                      <Bar pct={d.pct} c={d.barCls} />
                    </div>

                    <div className="p-2.5 rounded-lg bg-stone-50 border border-stone-200 text-xs space-y-1">
                      <div>{d.detail1[0]}<strong>{d.detail1[1]}</strong></div>
                      <div>{d.detail2[0]}<strong className="text-emerald-900">{d.detail2[1]}</strong></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ======================= VIEW 7: SHELTERS & INFIRMARIES ======================= */}
          {activeNav === "shelters" && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-black text-stone-900 leading-tight">
                    Designated Holding Infrastructure, Shelters & Gaushalas
                  </h1>
                  <p className="text-xs text-stone-500 mt-1">
                    Municipal holding stalls, post-operative convalescence wards, and feeding logistics
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => addToast("Stall Allocated", "New shelter intake reservation generated.", "success")}
                  className="px-4 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5"
                >
                  <Icon n="roofing" c="text-[18px]" />
                  <span>Reserve Holding Stall</span>
                </button>
              </div>

              {/* Shelters Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {sheltersData.map((s) => (
                  <div key={s.name} className="p-5 bg-white rounded-2xl border border-stone-200 shadow-xs space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-stone-900">{s.name}</h3>
                      <span className={`text-xs px-2 py-0.5 rounded-full ${s.pct > 90 ? "bg-red-100 text-red-800 font-bold" : "bg-emerald-100 text-emerald-800"}`}>
                        {s.alert}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-stone-500">Current Occupancy:</span>
                        <span className={s.textCls}>{s.cap}</span>
                      </div>
                      <Bar pct={s.pct} c={s.barCls} />
                    </div>
                    <div className="p-2.5 rounded-lg bg-stone-50 border border-stone-200 text-xs text-stone-700">
                      Stall Breakdown: <strong>{s.stalls}</strong>
                    </div>
                  </div>
                ))}
              </div>

              {/* Inventory Management Panel */}
              <Panel className="p-5 space-y-3">
                <h3 className="text-base font-bold text-stone-900 border-b border-stone-100 pb-2">
                  Shelter Feed, Bedding & Emergency Medical Inventory
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  {inventoryData.map((inv) => (
                    <div key={inv.item} className="p-3 rounded-lg bg-stone-50 border border-stone-200 space-y-2">
                      <div className="flex justify-between font-bold text-stone-900">
                        <span>{inv.item}</span>
                        <span className="text-emerald-900">{inv.current}</span>
                      </div>
                      <Bar pct={inv.pct} c={inv.bar} />
                      <div className="flex justify-between text-[11px] text-stone-500">
                        <span>Target: {inv.target}</span>
                        <span className="font-semibold text-emerald-800">{inv.alert}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
          )}

          {/* ======================= VIEW 8: AMBULANCE TRANSPORT FLEET ======================= */}
          {activeNav === "transport" && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-black text-stone-900 leading-tight">
                    Mobile Veterinary Ambulance Fleet & Transit Management
                  </h1>
                  <p className="text-xs text-stone-500 mt-1">
                    7 Dedicated hydraulic rescue vans with GPS telemetry and medical oxygen monitoring
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDispatchModal(true)}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5"
                >
                  <Icon n="ambulance" c="text-[18px]" />
                  <span>Dispatch Van</span>
                </button>
              </div>

              {/* Fleet Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {vansData.map((v) => (
                  <div key={v.id} className="p-4 bg-white rounded-xl border border-stone-200 shadow-xs space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Icon n="ambulance" c="text-emerald-800 text-[20px]" />
                        <span className="font-bold text-stone-900 text-sm">{v.name}</span>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${v.statusCls}`}>
                        {v.status}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-lg bg-stone-50 border border-stone-200 text-xs space-y-1">
                      <div>Reg No: <strong className="font-mono text-stone-900">{v.reg}</strong></div>
                      <div>Crew: <strong className="text-stone-800">{v.driver}</strong></div>
                      <div>Station Base: <span className="text-stone-600">{v.loc}</span></div>
                      <div className="pt-1 flex justify-between font-mono text-[11px] text-stone-600 border-t border-stone-200/60">
                        <span>Speed: {v.speed}</span>
                        <span>O2 Level: <strong className="text-emerald-800">{v.o2}</strong></span>
                      </div>
                      <div className="text-[11px] text-emerald-800 font-semibold">{v.hoist}</div>
                    </div>

                    <button
                      type="button"
                      onClick={() => addToast("Ambulance Selected", `Radio linked to ${v.callsign}.`, "info")}
                      className="w-full py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-lg text-xs font-bold border border-stone-300 transition-colors"
                    >
                      Radio Connect ({v.callsign})
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ======================= VIEW 9: 3-TIER AUTHORITY CADRE ======================= */}
          {activeNav === "cadre" && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-black text-stone-900 leading-tight">
                    3-Tier Statutory Authority Hierarchy & Delegated Powers
                  </h1>
                  <p className="text-xs text-stone-500 mt-1">
                    Constitutional Cadre Matrix under West Bengal Animal Welfare Directive & PCA Act, 1960
                  </p>
                </div>
                <span className="text-xs font-mono bg-emerald-50 text-emerald-900 border border-emerald-300 px-3 py-1.5 rounded-lg font-bold">
                  Gazette Rule 4(b) Active
                </span>
              </div>

              {/* Tiers Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {tiers.map((t) => (
                  <div
                    key={t.lvl}
                    className={`rounded-2xl p-5 flex flex-col justify-between border transition-all ${
                      t.active ? "bg-gradient-to-b from-emerald-50/70 to-white border-emerald-400 shadow-lg relative" : "bg-white border-stone-200"
                    }`}
                  >
                    {t.active && (
                      <div className="absolute top-3 right-3 flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-700 text-white text-[10px] font-bold tracking-wide shadow-xs">
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                        TERMINAL ACTIVE
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">{t.lvl}</span>
                      <h3 className="text-base font-bold text-stone-900 leading-tight">{t.title}</h3>
                      <p className="text-xs text-stone-600 font-medium">{t.juris}</p>
                      <p className="text-xs text-emerald-800 font-bold">{t.officer}</p>
                    </div>

                    <div className="my-4 space-y-2 pt-3 border-t border-stone-100 text-xs">
                      {t.rows.map(([k, v]) => (
                        <div key={k} className="flex justify-between items-baseline gap-2">
                          <span className="text-stone-500 text-[11px]">{k}:</span>
                          <span className="text-stone-900 font-bold text-right text-[11px]">{v}</span>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => addToast("Authority Verified", `Cadre credentials for ${t.title} verified.`, "info")}
                      className={`w-full py-2 rounded-xl text-xs font-bold transition-all ${
                        t.active ? "bg-emerald-800 hover:bg-emerald-900 text-white shadow-xs" : "bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-300"
                      }`}
                    >
                      {t.btn}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ======================= VIEW 10: SECTION 11 ESCALATIONS ======================= */}
          {activeNav === "escalations" && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-black text-stone-900 leading-tight">
                    Formal Statutory Escalation Stream (Section 11 PCA Act)
                  </h1>
                  <p className="text-xs text-stone-500 mt-1">
                    Administrative handoffs requiring gazetted officer authorization or police coordination
                  </p>
                </div>
                <span className="px-3 py-1.5 rounded-full bg-amber-100 text-amber-900 font-bold text-xs border border-amber-300">
                  3 Matters Awaiting Sign-off
                </span>
              </div>

              {/* Escalations Table */}
              <Panel className="p-5">
                <div className="overflow-x-auto gov-scrollbar">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-stone-50 text-stone-600 uppercase text-[10px] font-bold tracking-wider border-b border-stone-200">
                        <th className="py-2.5 px-3">Escalation ID</th>
                        <th className="py-2.5 px-3">Case Reference</th>
                        <th className="py-2.5 px-3">Escalation Path</th>
                        <th className="py-2.5 px-3">Statutory Reason</th>
                        <th className="py-2.5 px-3">Priority</th>
                        <th className="py-2.5 px-3">Current Stage</th>
                        <th className="py-2.5 px-3 text-right">Directorate Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200 text-stone-800">
                      {escalationsData.map((esc) => (
                        <tr key={esc.id} className="hover:bg-stone-50 transition-colors">
                          <td className="py-3 px-3 font-mono font-bold text-blue-900">{esc.id}</td>
                          <td className="py-3 px-3 font-mono font-bold text-stone-700">{esc.ref}</td>
                          <td className="py-3 px-3">
                            <span className="font-semibold text-stone-900">{esc.path[0]}</span>
                            <span className="text-stone-400 mx-1">→</span>
                            <span className="font-bold text-emerald-800">{esc.path[1]}</span>
                          </td>
                          <td className="py-3 px-3 max-w-xs">{esc.reason}</td>
                          <td className="py-3 px-3">
                            <Pill c={PRI[esc.pri] || PRI.High}>{esc.pri}</Pill>
                          </td>
                          <td className="py-3 px-3">
                            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
                              {esc.stage}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                const detail = {
                                  "Approve Warrant": "Section 11 PCA warrant signed. Police notified for execution.",
                                  "Review Interlock": "Inter-departmental legal interlock opened for state legal cell review.",
                                  "Issue Disposal Order": "Magistrate-approved disposal order issued to the enforcement cell.",
                                }[esc.action] || "Statutory action recorded against this escalation.";
                                addToast(`${esc.action} — ${esc.id}`, detail, "success");
                              }}
                              className="px-3 py-1 rounded bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-xs shadow-xs transition-all mr-1.5"
                            >
                              {esc.action}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>
            </div>
          )}

          {/* ======================= VIEW 11: STATUTORY AUDIT LEDGER ======================= */}
          {activeNav === "audit" && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-black text-stone-900 leading-tight">
                    Statutory Authority Audit & Cryptographic Event Trail (SHA-256)
                  </h1>
                  <p className="text-xs text-stone-500 mt-1">
                    Immutable Chain of Custody certified locally under Section 38 PCA Act Standards
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => addToast("Audit Chain Verified", "All 428 cryptographic ledger blocks verified with 0 discrepancies.", "success")}
                  className="px-4 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5"
                >
                  <Icon n="verified" c="text-[18px]" />
                  <span>Verify SHA-256 Ledger Integrity</span>
                </button>
              </div>

              {/* Logs List */}
              <Panel className="p-5 space-y-3">
                <div className="space-y-2">
                  {auditLogs.map((log) => (
                    <div key={log.time + log.sig} className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3 flex-wrap min-w-0">
                        <span className="font-mono text-[11px] text-stone-500 font-semibold">{log.time}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${log.lvlCls}`}>{log.lvl}</span>
                        <span className="font-bold text-stone-900">{log.who}</span>
                        <span className="text-stone-700">{log.what}</span>
                      </div>
                      <div className="flex items-center gap-3 font-mono text-[11px] text-stone-500 shrink-0">
                        <span>{log.ip}</span>
                        <span className="px-2 py-0.5 rounded bg-white border border-stone-300 text-emerald-800 font-bold">{log.sig}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
          )}

          {/* ======================= VIEW 12: PUBLIC HEALTH ADVISORIES ======================= */}
          {activeNav === "advisories" && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-black text-stone-900 leading-tight">
                    Public Animal Health Advisories & Citizen Broadcast Console
                  </h1>
                  <p className="text-xs text-stone-500 mt-1">
                    Emergency public alerts, anti-rabies notices, and municipal sound/heat wave advisories
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAdvisoryModal(true)}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5"
                >
                  <Icon n="campaign" c="text-[18px]" />
                  <span>Compose Public Advisory</span>
                </button>
              </div>

              {/* Advisories History */}
              <div className="space-y-3">
                {advisoriesHistoryData.map((adv) => (
                  <div key={adv.id} className="p-5 bg-white rounded-xl border border-stone-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-emerald-900 font-bold">{adv.id}</span>
                        <span className="text-stone-400">•</span>
                        <span className="text-stone-500 font-medium">{adv.date}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${adv.statusBadge}`}>{adv.status}</span>
                      </div>
                      <h4 className="text-sm font-bold text-stone-900">{adv.title}</h4>
                      <p className="text-stone-600">Target Area: <strong>{adv.target}</strong></p>
                      <p className="text-stone-500 text-[11px]">Audience Reach: {adv.reach}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addToast("Advisory Re-sent", `Broadcast re-pushed to ${adv.target}.`, "info")}
                      className="px-3.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-lg font-bold border border-stone-300 shrink-0"
                    >
                      Re-Broadcast
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ======================= VIEW 13: GAZETTE DIRECTIVES ======================= */}
          {activeNav === "gazette" && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-black text-stone-900 leading-tight">
                    State Animal Welfare Gazette Notifications & Regulatory Directives
                  </h1>
                  <p className="text-xs text-stone-500 mt-1">
                    Official statutory instruments, gazette extraordinary issues, and SOP directives
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportDossier}
                  className="px-4 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5"
                >
                  <Icon n="picture_as_pdf" c="text-[18px]" />
                  <span>Export Full Gazette File</span>
                </button>
              </div>

              {/* Gazette Documents List */}
              <div className="space-y-3">
                {gazetteDocsData.map((doc) => (
                  <div key={doc.id} className="p-5 bg-white rounded-xl border border-stone-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-emerald-900 font-bold">{doc.id}</span>
                        <span className="text-stone-400">•</span>
                        <span className="text-amber-800 font-bold">{doc.gazetteNo}</span>
                        <span className="text-stone-400">•</span>
                        <span className="text-stone-500">{doc.date}</span>
                      </div>
                      <h4 className="text-sm font-bold text-stone-900">{doc.title}</h4>
                      <p className="text-stone-600 leading-relaxed max-w-3xl">{doc.summary}</p>
                      <span className="inline-block text-[10px] font-mono bg-stone-100 text-stone-600 px-2 py-0.5 rounded mt-1 border border-stone-200">
                        Authority: {doc.sec}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        downloadGovPdf(`${doc.id}-gazette.pdf`, "PashuSahay - Official Gazette Notification", [
                          `Document ID: ${doc.id}`,
                          `Gazette No: ${doc.gazetteNo}`,
                          `Published: ${doc.date}`,
                          `Title: ${doc.title}`,
                          "",
                          doc.summary,
                          "",
                          `Authority: ${doc.sec}`,
                          "Government of West Bengal - Animal Resources Development Department",
                        ]);
                        addToast("Gazette Downloaded", `Official PDF downloaded for ${doc.id}.`, "success");
                      }}
                      className="px-3.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold rounded-lg border border-emerald-300 shrink-0 flex items-center gap-1"
                    >
                      <Icon n="download" c="text-[16px]" />
                      <span>Download PDF</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ======================= VIEW 14: SETTINGS ======================= */}
          {activeNav === "settings" && (
            <div className="space-y-5 animate-in fade-in duration-200 max-w-4xl">
              <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm">
                <h1 className="text-xl font-black text-stone-900 leading-tight">
                  GovOps Terminal & Node Configuration
                </h1>
                <p className="text-xs text-stone-500 mt-1">
                  Local connection parameters, digital certificate (DSC) validity, and refresh cycles
                </p>
              </div>

              <Panel className="p-5 space-y-4">
                <h3 className="text-sm font-bold text-stone-900 border-b border-stone-100 pb-2">
                  Officer Credentials & Digital Signature
                </h3>
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block text-stone-500 mb-1">Logged In Officer</label>
                    <input
                      type="text"
                      disabled
                      defaultValue="Dr. K. S. Mukherjee, IAS (Joint Secretary)"
                      className="w-full px-3 py-2 bg-stone-100 border border-stone-300 rounded-lg text-stone-800 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-500 mb-1">DSC Token Status</label>
                    <input
                      type="text"
                      disabled
                      defaultValue="Active (ID: #8a3f91 • Valid until Oct 2028)"
                      className="w-full px-3 py-2 bg-emerald-50 border border-emerald-300 rounded-lg text-emerald-900 font-bold"
                    />
                  </div>
                </div>

                <h3 className="text-sm font-bold text-stone-900 border-b border-stone-100 pb-2 pt-2">
                  Telemetry & System Parameters
                </h3>
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block text-stone-500 mb-1">Telemetry Sync Cycle</label>
                    <select
                      value={settings.syncCycle}
                      onChange={(e) => setSettings((s) => ({ ...s, syncCycle: e.target.value }))}
                      className="w-full px-3 py-2 bg-white border border-stone-300 rounded-lg text-stone-900 font-semibold"
                    >
                      <option>15 Seconds (Rapid Radar Mode)</option>
                      <option>30 Seconds (Local Refresh)</option>
                      <option>60 Seconds (Low Bandwidth)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-stone-500 mb-1">NIC Gateway Node</label>
                    <input
                      type="text"
                      disabled
                      defaultValue="https://wb-ard-grid.govcloud.nic.in"
                      className="w-full px-3 py-2 bg-stone-100 border border-stone-300 rounded-lg text-stone-800 font-mono"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-stone-100 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      try { localStorage.setItem("gov_terminal_settings", JSON.stringify(settings)); } catch (e) { /* storage unavailable */ }
                      downloadGovFile("govops-terminal-config.txt", [
                        "PashuSahay GovOps Terminal Configuration",
                        `Telemetry Sync Cycle: ${settings.syncCycle}`,
                        "NIC Gateway Node: https://wb-ard-grid.govcloud.nic.in",
                        `Exported: ${now.toLocaleString()}`,
                      ].join("\r\n"));
                      addToast("Settings Saved", "Terminal configuration persisted and exported.", "success");
                    }}
                    className="px-4 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg text-xs font-bold shadow-xs"
                  >
                    Save Preferences
                  </button>
                </div>
              </Panel>
            </div>
          )}
        </main>
      </div>

      {/* ======================= CASE DOSSIER MODAL ======================= */}
      {selectedCaseModal && (
        <div className="fixed inset-0 z-50 bg-stone-950/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setSelectedCaseModal(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Statutory case dossier ${selectedCaseModal.id}`}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-2xl w-full border border-stone-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]"
          >
            <div className="p-4 bg-[#0c3327] text-white flex items-center justify-between border-b border-[#154635]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded bg-amber-400 text-emerald-950 flex items-center justify-center font-bold">
                  <Icon n="assignment" c="text-[20px]" />
                </div>
                <div>
                  <h3 className="font-bold text-sm tracking-wide">Statutory Government Case Dossier</h3>
                  <p className="text-[11px] text-emerald-200 font-mono">{selectedCaseModal.id} • PCA Act 1960 Regulatory Record</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCaseModal(null)}
                aria-label="Close case dossier"
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-white/80 hover:text-white"
              >
                <Icon n="close" c="text-[20px]" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs text-stone-800 gov-scrollbar">
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">West Bengal State Animal Welfare Directive</span>
                  <div className="text-sm font-bold text-emerald-950 mt-0.5">{selectedCaseModal.species}</div>
                </div>
                <div className="text-right">
                  <span className={`px-2.5 py-0.5 rounded-full font-bold ${selectedCaseModal.priCls}`}>{selectedCaseModal.priority} Triage</span>
                  <div className="text-[10px] text-stone-500 font-mono mt-1">Geo: {selectedCaseModal.geo || "22.5726° N, 88.3639° E"}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-stone-50 border border-stone-200">
                  <span className="text-[10px] font-bold uppercase text-stone-400">Incident Location</span>
                  <div className="font-semibold text-stone-900 mt-0.5">{selectedCaseModal.location}</div>
                </div>
                <div className="p-3 rounded-lg bg-stone-50 border border-stone-200">
                  <span className="text-[10px] font-bold uppercase text-stone-400">Assigned Response Unit</span>
                  <div className="font-semibold text-emerald-900 mt-0.5">{selectedCaseModal.assigned}</div>
                </div>
                <div className="p-3 rounded-lg bg-stone-50 border border-stone-200">
                  <span className="text-[10px] font-bold uppercase text-stone-400">Referral Veterinary Hospital</span>
                  <div className="font-semibold text-stone-900 mt-0.5">{selectedCaseModal.hospital || "Belgachia Apex Poly-clinic"}</div>
                </div>
                <div className="p-3 rounded-lg bg-stone-50 border border-stone-200">
                  <span className="text-[10px] font-bold uppercase text-stone-400">Shelter Stall Allocation</span>
                  <div className="font-semibold text-stone-900 mt-0.5">{selectedCaseModal.shelterStall || "KMC Cattle Infirmary Stall #14"}</div>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-stone-50 border border-stone-200 space-y-1">
                <span className="text-[10px] font-bold uppercase text-stone-400">Clinical Synopsis & Incident Report</span>
                <p className="text-stone-700 leading-relaxed">{selectedCaseModal.desc}</p>
                <div className="pt-2 flex items-center justify-between text-[11px] text-stone-500 border-t border-stone-200/60 font-medium">
                  <span>Intake Reporter: {selectedCaseModal.reporter || "Citizen 1962 Distress Call"}</span>
                  <span className="text-emerald-700 font-semibold">CCTV & Traffic Proof Attached</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/80 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Icon n="verified_user" c="text-[24px] text-amber-700" />
                  <div>
                    <div className="font-bold text-amber-950">Statutory Gazetted Certification</div>
                    <div className="text-[10px] text-amber-800">Digitally signed by Dr. K. S. Mukherjee, IAS (Joint Secy, ARD Dept)</div>
                  </div>
                </div>
                <div className="font-mono text-[10px] text-stone-600 bg-white px-2 py-1 rounded border border-stone-200 font-bold">
                  SHA-256: 8a3f91...c4
                </div>
              </div>
            </div>

            <div className="p-4 bg-stone-50 border-t border-stone-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => downloadGovPdf(`official-dossier-${selectedCaseModal.id}.pdf`, "PashuSahay - Official Case Dossier", [
                  `Case ID: ${selectedCaseModal.id}`,
                  `Species: ${selectedCaseModal.species}`,
                  `Priority: ${selectedCaseModal.priority}`,
                  `Location: ${selectedCaseModal.location}`,
                  `Assigned Unit: ${selectedCaseModal.assigned}`,
                  `Referral Hospital: ${selectedCaseModal.hospital || "Belgachia Apex Poly-clinic"}`,
                  `Shelter Stall: ${selectedCaseModal.shelterStall || "KMC Cattle Infirmary Stall #14"}`,
                  `Geo: ${selectedCaseModal.geo || "22.5726° N, 88.3639° E"}`,
                  "",
                  `Synopsis: ${selectedCaseModal.desc}`,
                  `Reporter: ${selectedCaseModal.reporter || "Citizen 1962 Distress Call"}`,
                  "Digitally signed: Dr. K. S. Mukherjee, IAS (Joint Secy, ARD Dept)",
                  "DSC Reference: #8a3f91 (Verified)"
                ])}
                className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 font-semibold text-xs flex items-center gap-1.5 shadow-xs"
              >
                <Icon n="picture_as_pdf" c="text-[16px]" />
                <span>Download Official Dossier (PDF)</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCaseModal(null);
                    addToast("Case Protocol Countersigned", `Official DSC stamp applied to ${selectedCaseModal.id}`, "success");
                  }}
                  className="px-4 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-xs shadow-xs"
                >
                  Confirm & Countersign
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCaseModal(null)}
                  className="px-3.5 py-1.5 rounded-lg bg-stone-200 hover:bg-stone-300 text-stone-700 font-semibold text-xs"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================= ADVISORY MODAL ======================= */}
      {showAdvisoryModal && (
        <div className="fixed inset-0 z-50 bg-stone-950/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowAdvisoryModal(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Broadcast public health advisory"
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-lg w-full border border-stone-200 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div className="flex items-center gap-2">
                <Icon n="campaign" c="text-amber-600 text-[22px]" />
                <h3 className="font-bold text-base text-stone-900">Broadcast Public Health Advisory</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAdvisoryModal(false)}
                aria-label="Close advisory dialog"
                className="p-1 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-stone-600"
              >
                <Icon n="close" c="text-[20px]" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1">Advisory Subject / Heading</label>
                <input
                  type="text"
                  autoFocus
                  value={advisory.subject}
                  onChange={(e) => setAdvisory((a) => ({ ...a, subject: e.target.value }))}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-300 rounded-lg text-stone-900 font-medium focus:outline-none focus:border-emerald-700 focus:bg-white"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Target Wards / Boroughs</label>
                <input
                  type="text"
                  value={advisory.target}
                  onChange={(e) => setAdvisory((a) => ({ ...a, target: e.target.value }))}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-300 rounded-lg text-stone-900 font-medium focus:outline-none focus:border-emerald-700 focus:bg-white"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Advisory Notice Text</label>
                <textarea
                  rows={4}
                  value={advisory.text}
                  onChange={(e) => setAdvisory((a) => ({ ...a, text: e.target.value }))}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-300 rounded-lg text-stone-900 font-medium focus:outline-none focus:border-emerald-700 focus:bg-white"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setShowAdvisoryModal(false)}
                className="px-3.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!advisory.subject.trim()) {
                    addToast("Advisory Not Broadcast", "A subject heading is required.", "warning");
                    return;
                  }
                  const history = (() => { try { return JSON.parse(localStorage.getItem("gov_advisories") || "[]"); } catch { return []; } })();
                  history.unshift({ ...advisory, date: now.toLocaleDateString(), id: `ADV-${String(history.length + 1).padStart(3, "0")}` });
                  try { localStorage.setItem("gov_advisories", JSON.stringify(history.slice(0, 25))); } catch (e) { /* storage unavailable */ }
                  downloadGovFile(`${advisory.subject.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-advisory.txt`, [
                    "PashuSahay - Public Health Advisory",
                    `Subject: ${advisory.subject}`,
                    `Target Wards: ${advisory.target}`,
                    "",
                    advisory.text,
                    "",
                    `Issued: ${now.toLocaleString()}`,
                  ].join("\r\n"));
                  setShowAdvisoryModal(false);
                  addToast("Advisory Broadcasted", `“${advisory.subject}” pushed to ${advisory.target || "all wards"}.`, "success");
                }}
                className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs"
              >
                Broadcast to 144 Wards
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================= RAPID DISPATCH MODAL ======================= */}
      {showDispatchModal && (
        <div className="fixed inset-0 z-50 bg-stone-950/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowDispatchModal(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Rapid SOS unit dispatch"
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-lg w-full border border-stone-200 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div className="flex items-center gap-2">
                <Icon n="e911_emergency" c="text-red-600 text-[22px]" />
                <h3 className="font-bold text-base text-stone-900">Rapid SOS Unit Dispatch</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDispatchModal(false)}
                aria-label="Close dispatch dialog"
                className="p-1 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-stone-600"
              >
                <Icon n="close" c="text-[20px]" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1">Select Hydraulic Ambulance Unit</label>
                <select
                  value={dispatch.unit}
                  onChange={(e) => setDispatch((d) => ({ ...d, unit: e.target.value }))}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-300 rounded-lg text-stone-900 font-semibold focus:outline-none focus:border-emerald-700"
                >
                  <option>Van 01 (Central HQ - Available)</option>
                  <option>Van 03 (South Kolkata - Available)</option>
                  <option>Van 04 (Behala - Available)</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Target Ward & Landmark</label>
                <input
                  type="text"
                  autoFocus
                  value={dispatch.location}
                  onChange={(e) => setDispatch((d) => ({ ...d, location: e.target.value }))}
                  placeholder="e.g. Ward 64, Park Circus 7-Point crossing"
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-300 rounded-lg text-stone-900 font-medium focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Urgency Priority Level</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    ["Critical (Code Red)", "bg-red-100 text-red-800 border-red-300 font-bold"],
                    ["High (Urgent)", "bg-amber-50 text-amber-800 border-amber-200 font-medium"],
                    ["Medium Routine", "bg-stone-100 text-stone-700 border-stone-200 font-medium"],
                  ].map(([label, cls]) => (
                    <button
                      key={label}
                      type="button"
                      aria-pressed={dispatch.priority === label}
                      onClick={() => setDispatch((d) => ({ ...d, priority: label }))}
                      className={`py-2 rounded-lg border text-center transition-all ${dispatch.priority === label ? cls + " ring-2 ring-emerald-600/50" : "bg-white text-stone-500 border-stone-200 font-medium hover:bg-stone-50"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setShowDispatchModal(false)}
                className="px-3.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!dispatch.location.trim()) {
                    addToast("Dispatch Not Issued", "A target ward & landmark is required.", "warning");
                    return;
                  }
                  setShowDispatchModal(false);
                  addToast("Rapid Unit Dispatched", `${dispatch.unit.split(" (")[0]} siren-cleared to ${dispatch.location} • ${dispatch.priority}.`, "success");
                }}
                className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-xs"
              >
                Issue Sirens & Dispatch
              </button>
            </div>
          </div>
        </div>
      )}

      
      {/* ======================= NEW INCIDENT CASE MODAL ======================= */}
      <NewIncidentCaseModal open={showNewCaseModal} onClose={() => setShowNewCaseModal(false)} onSubmit={handleNewCase} />

      {/* ======================= COMMAND PALETTE / SPOTLIGHT MODAL ======================= */}
      {showCommandPalette && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4">
          <div
            className="fixed inset-0 bg-stone-900/60 backdrop-blur-sm animate-in fade-in duration-150"
            onClick={() => setShowCommandPalette(false)}
          />
          <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-stone-200 overflow-hidden flex flex-col max-h-[80vh] z-10 animate-in fade-in zoom-in-95 duration-150">
            {/* Search Input Bar */}
            <div className="flex items-center px-4 py-3.5 border-b border-stone-200 bg-stone-50/50 gap-3">
              <Icon n="search" c="text-emerald-700 text-[22px] flex-shrink-0" />
              <input
                type="text"
                autoFocus
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                placeholder="Search case records, wards, squad calls, hospitals, directives, or jump to page..."
                className="w-full bg-transparent text-sm font-medium text-stone-900 placeholder:text-stone-400 focus:outline-none"
              />
              {paletteQuery && (
                <button
                  type="button"
                  onClick={() => setPaletteQuery("")}
                  className="p-1 rounded-md text-stone-400 hover:text-stone-700 hover:bg-stone-200/60"
                >
                  <Icon n="close" c="text-[18px]" />
                </button>
              )}
              <kbd className="hidden sm:inline-flex px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-stone-200/80 text-stone-600 border border-stone-300">
                ESC
              </kbd>
            </div>

            {/* Category Filter Chips */}
            <div className="flex items-center gap-1.5 px-4 py-2 border-b border-stone-100 bg-white overflow-x-auto no-scrollbar">
              {[
                ["all", "All Results", "apps"],
                ["pages", "Modules (14)", "dashboard"],
                ["cases", "Live Incidents", "emergency"],
                ["hospitals", "Poly-Clinics", "local_hospital"],
                ["fleet", "Ambulances", "ambulance"],
                ["legal", "Directives", "gavel"],
              ].map(([key, label, iconName]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPaletteCategory(key)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    paletteCategory === key
                      ? "bg-emerald-800 text-white shadow-xs"
                      : "bg-stone-100 hover:bg-stone-200 text-stone-600"
                  }`}
                >
                  <Icon n={iconName} c="text-[14px]" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {/* Results List */}
            <div className="flex-1 overflow-y-auto p-2 divide-y divide-stone-100 gov-scrollbar">
              {filteredPaletteResults.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <div className="w-12 h-12 rounded-full bg-stone-100 flex items-center justify-center mx-auto text-stone-400">
                    <Icon n="search_off" c="text-[24px]" />
                  </div>
                  <div className="text-xs font-bold text-stone-700">No matching statutory records found</div>
                  <div className="text-[11px] text-stone-500 max-w-sm mx-auto">
                    Try searching by Case ID (e.g. #0891), species name (Bovine, Canine), hospital name, or fleet callsign.
                  </div>
                </div>
              ) : (
                filteredPaletteResults.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectPaletteItem(item)}
                    className="w-full text-left p-3 rounded-xl hover:bg-emerald-50/70 flex items-center justify-between gap-3 group transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-stone-100 group-hover:bg-emerald-100 flex items-center justify-center text-stone-600 group-hover:text-emerald-800 flex-shrink-0 transition-colors">
                        <Icon n={item.icon} c="text-[20px]" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-stone-900 group-hover:text-emerald-950 truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-stone-500 truncate">
                          {item.subtitle}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${item.badgeCls}`}>
                        {item.badge}
                      </span>
                      <Icon n="chevron_right" c="text-[16px] text-stone-300 group-hover:text-emerald-700 group-hover:translate-x-0.5 transition-all" />
                    </div>
                  </button>
                ))
              )}
            </div>

            {/* Palette Footer */}
            <div className="px-4 py-2.5 bg-stone-50 border-t border-stone-200 flex items-center justify-between text-[11px] text-stone-500 font-medium">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <kbd className="px-1.5 py-0.5 bg-white border border-stone-200 rounded font-mono text-[10px]">↵</kbd> Select
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="px-1.5 py-0.5 bg-white border border-stone-200 rounded font-mono text-[10px]">ESC</kbd> Close
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-emerald-800 font-semibold font-mono text-[10px]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                NIC GovOps Search Engine • {filteredPaletteResults.length} records active
              </div>
            </div>
          </div>
        </div>
      )}

{/* ======================= TOAST NOTIFICATIONS ======================= */}
      <div className="fixed bottom-5 right-5 z-50 space-y-2 max-w-sm pointer-events-none" aria-live="polite" role="status">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`p-3.5 rounded-xl shadow-2xl border text-xs pointer-events-auto flex items-start gap-2.5 animate-in slide-in-from-bottom-3 duration-200 ${
              t.type === "success"
                ? "bg-[#0c3327] text-white border-emerald-500/50"
                : t.type === "warning"
                ? "bg-amber-950 text-amber-100 border-amber-500/50"
                : "bg-stone-900 text-white border-stone-700"
            }`}
          >
            <Icon
              n={t.type === "success" ? "check_circle" : t.type === "warning" ? "warning" : "info"}
              c={`text-[18px] shrink-0 mt-0.5 ${
                t.type === "success" ? "text-emerald-400" : t.type === "warning" ? "text-amber-400" : "text-blue-400"
              }`}
            />
            <div className="min-w-0">
              <div className="font-bold text-xs leading-tight">{t.title}</div>
              <div className="text-[11px] opacity-85 mt-0.5 leading-snug">{t.message}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

return GovernmentOperationsDashboard;
})();
/* ============================= MOBILE VIEW ============================= */
const MobileGovernment = (() => {
const CSS = `.pb-safe{padding-bottom:env(safe-area-inset-bottom,0px)}.pt-safe{padding-top:env(safe-area-inset-top,0px)}.no-scrollbar::-webkit-scrollbar,::-webkit-scrollbar{display:none}body{margin:0;overscroll-behavior-y:none;-webkit-tap-highlight-color:transparent}`;
const U = "https://lh3.googleusercontent.com/aida-public/";
const IMG = {
  h1: U + "AB6AXuAW8Ew0Wej8YSWKXPRjf4bpQqcrUzcTipcRoQKvWc-pGMKJjBsdBRYOHvCWMv_6NJxGHvJSjV8N4u5iS2Hh_plnBXAfBGbo6BONRiMrOm34Xll1NVR5KEf-eYIScoAWOuG4nVZYb7dod8E7BTBWm5f5fmNIMLl2_-HZpOAtR6J34Bb0SZdP2tNHKxm-FmQ8wiL-cETDiXbQ1QIMIC0av6oLDpJXhsPM9OsrypExmjJ2cDcJK49iGi0k",
  h2: U + "AB6AXuDkroOSYrUgLas-P5CiCMCvP3nmhdvf4GH1eD-YHTEPnWOQ-J2zbZAOnRINBNwC2j4xTDEIZPmPAPBk8Y6jRinm0riBEBvZ4IHuLU6tLyzBlo3538_qDH84zLUvctd5BU6wmWRmlTd6DIWzwqb8gD5C1QCFcgKesswrc_0HpH1JdNMyn-yWXedoE0UcUIhgb925ChiiZ-ylEI8X5XkT3c6gZmj353AgV1g3NgYUbhYqHiTY2sDcMlvv",
  map: U + "AB6AXuCYosQeFiKUmvQba-7923056Tk3lStngEZp5UL8m3aMmPOXGYJo5CzcInnu8_0E5zuYINpBfKxgQAbNsus9oOllzMmFenuISxZNCvQFqWRHZLaVh1C2A5dZXq6g9QdLkOAPnUtNDruK17LJkGScaQsRJrjOPpTF4-55VC_2DYOasnmOCdiNIQDW6CPgH-Y35asyZfjdBwjV3OPyiaqN1XZcg35N2wnN2phKVmoVF_zvFaWPDD_D6xZE",
  det: U + "AB6AXuCQktqIq6uSfuAzkR4PxLSW02p7PqozT9SJllp5mrod4CgjMc0SIl57YTWCshmE9IdXZK62H-m06UG_EJEjwAMifZpWDqNLMxxDD9AmfM4T59bY6c4oKIsue9fTS3BYraBuH5Wpp0TmauAM2MQ6kcLTYvI1EcleHhlN3Q_D6RqlKSci2IXZrFqhFB0BNlkIh9UUywWeydvzCnjR8ilwG6wwqZpDGfZZhUVjVVrfprchCmRWfeNKcZVd",
};

/* ------------------------------ helpers ------------------------------ */
const Icon = ({ n, c = "" }) => <span className={`material-symbols-outlined ${c}`}>{n}</span>;
const FIX = "fixed left-1/2 -translate-x-1/2 w-full max-w-[430px]";
const Btn = ({ className = "", children, ...p }) => <button type="button" className={className} {...p}>{children}</button>;

/* -------------------------------- data -------------------------------- */
const tabs = [["home", "Home", "dashboard"], ["cases", "Cases", "folder_managed"], ["map", "Map", "explore"], ["ops", "Operations", "local_shipping"], ["more", "More", "apps"]];

const metrics = [
  ["Active Cases", "142", "+6 past hr", "bg-surface-bright", "text-on-surface-variant", "font-display text-display text-on-surface"],
  ["Critical SOS", "09", "Immediate", "bg-surface-container-low", "text-error font-semibold", "font-display text-display text-error", true],
  ["Active Rescues", "24", "16 transit / 8 site", "bg-surface-container-low", "text-on-surface-variant", "font-display text-display text-on-surface"],
  ["Vet Referrals", "38", "Polyclinic & OT", "bg-surface-bright", "text-on-surface-variant", "font-display text-display text-primary"],
  ["Field Squads", "18/22", "82% Deployed", "bg-surface-bright", "text-on-surface-variant", "font-title text-title text-on-surface", false, "text-primary font-semibold"],
  ["Ambulances", "07", "Rapid Tier 1", "bg-surface-container-low", "text-on-surface-variant", "font-title text-title text-on-surface"],
  ["Pending Approvals", "05", "Sec 11 Warrants", "bg-surface-container-low", "text-on-surface-variant", "font-title text-title text-tertiary", false, "text-on-tertiary-container"],
  ["Shelter Capacity", "78%", "312/400", "bg-surface-bright", "text-on-surface-variant", "font-title text-title text-on-surface", false, "", 78],
];
const actions = [["e911_emergency", "Triage SOS", "bg-error text-on-error hover:opacity-90", "cases"], ["group_add", "Assign Squad", "bg-surface-bright text-primary hover:bg-surface-container-high", "ops"], ["campaign", "Advisory", "bg-surface-bright text-on-surface hover:bg-surface-container-high", "more", "advisories"], ["lab_profile", "Audit File", "bg-surface-bright text-on-surface hover:bg-surface-container-high", "more", "reports"]];
const queue = [
  { id: "CASE-2026-01482", tag: "Critical", tagCls: "bg-error text-on-error", right: ["timer", "ETA 4m", "text-error"], img: IMG.h1, title: "Canine (Indie Dog, ~18kg)", loc: "Shyambazar 5-Point Metro, Gate 3", who: "Assigned: Field Team 04 (AMB-02) • En Route", whoCls: "text-secondary", foot: ["local_hospital", "Trauma / Road Hazard"], dossier: true },
  { id: "CASE-2026-01479", tag: "Emergency", tagCls: "bg-tertiary text-on-primary", right: ["check_circle", "At Location", "text-primary"], img: IMG.h2, title: "Bovine (Gir Cow, Heavy)", loc: "VIP Road Flyover Incline (Northbound)", who: "Assigned: Heavy Van 01 (Hydraulic Squad)", whoCls: "text-primary", foot: ["traffic", "Traffic Congestion Protocol"] },
];
const audit = [["bg-primary", "Section 11 Notice Issued: Diary Ward 34", "Officer Dr. A. Banerjee (Chief Vet Inspector)", "11:32 AM"], ["bg-secondary", "Transit Warrant Counter-Signed: Amb-02", "Desk Off. P. Mukherjee (District Control)", "10:55 AM"]];

const chips = [["all", "All (142)", "bg-primary text-on-primary"], ["critical", "Critical (9)", "bg-error-container text-on-error-container"], ["high", "High (18)"], ["medium", "Medium (45)"], ["unverified", "New / Unverified (12)"], ["assigned", "Assigned / En Route (24)"], ["escalated", "Escalated (5)", "bg-tertiary-fixed text-on-tertiary-container"], ["resolved", "Resolved (48)"]];
const cases = [
  { id: "01482", sev: "critical", tags: ["assigned", "escalated"], src: "Citizen SOS", time: "11:42 AM (6m ago)", timeCls: "text-error font-medium", ping: true,
    badges: [["CRITICAL", "bg-error-container text-on-error-container font-bold tracking-wide uppercase"], ["Assigned / En Route", "bg-secondary-container text-on-secondary-container font-semibold"], ["Priority 1 Transit", "bg-surface-container-high text-on-surface"]],
    title: "Canine (Community Indie, ~18kg)", sub: "Male • Adult", clin: ["Clinical:", "text-error", "Compound bilateral tibial fracture, active arterial hemorrhage. Vehicular collision on transit corridor."],
    loc: "Shyambazar 5-Point Crossing, Ward 12", locSub: "0.8 km • ETA 4 mins",
    logi: [["ambulance", "text-secondary", "Field Unit 04 (Arjun M., Lead Paravet) • AMB-02"], ["account_balance", "", "District Authority (Kolkata)"]],
    acts: [["View Case Dossier", "folder_open", "col-span-6 bg-primary text-on-primary font-medium shadow-sm hover:opacity-95", true], ["Call", "call", "col-span-3 bg-secondary-container text-on-secondary-container font-medium hover:bg-secondary hover:text-on-secondary"], ["Escalate", "warning", "col-span-3 bg-error-container text-on-error-container font-medium hover:bg-error hover:text-on-error"]], grid: "grid-cols-12" },
  { id: "01479", sev: "critical", tags: ["assigned"], src: "Traffic Police Dispatch", time: "11:15 AM (33m ago)", timeCls: "text-on-surface-variant",
    badges: [["EMERGENCY", "bg-error-container text-on-error-container font-bold tracking-wide uppercase"], ["At Location / Securing", "bg-surface-container-high text-on-surface font-medium"], ["Heavy Lifter Req.", "bg-secondary-container text-on-secondary-container"]],
    title: "Bovine (Indigenous Gir Cow, ~380kg)", sub: "Female • Microchip #892", clin: ["Clinical:", "text-tertiary", "Downer cow presentation, severe pelvic impact trauma, dehydration. Recumbent in arterial slow lane."],
    loc: "VIP Road Flyover Incline, Kestopur", locSub: "2.4 km • Squad On Site",
    logi: [["rv_hookup", "text-secondary", "Heavy Bovine Squad • Hydraulic Van 01"], ["account_balance", "", "District Authority"]],
    acts: [["View Case Dossier", "folder_open", "bg-primary text-on-primary font-medium shadow-sm hover:opacity-95", true], ["Update Status", "edit_note", "bg-surface-container-high text-on-surface font-medium hover:bg-surface-dim"]], grid: "grid-cols-2" },
  { id: "01495", sev: "high", tags: ["unverified"], src: "Registered Feeder Network", time: "11:38 AM (10m ago)", timeCls: "text-tertiary font-medium",
    badges: [["HIGH PRIORITY", "bg-tertiary-fixed text-on-tertiary-container font-bold tracking-wide uppercase"], ["Unassigned • Action Needed", "bg-error-container text-on-error-container font-semibold"]],
    title: "Canine Litter (4 Neonatal Pups, ~10 days)", sub: "Neonatal • Unweaned", clin: ["Condition:", "text-tertiary", "Open stormwater drain breach with rising water runoff. Hypothermia risk, mother untraceable."],
    loc: "Baghbazar Circular Rail Platform, Ward 07", locSub: "1.2 km • Unassigned queue", alert: "No Squad Assigned Yet • Immediate Dispatch Needed",
    acts: [["Assign Field Team", "send_time_extension", "bg-error text-on-error font-medium shadow-sm hover:opacity-95"], ["View Dossier", "description", "bg-surface-container-high text-on-surface font-medium hover:bg-surface-dim"]], grid: "grid-cols-2" },
  { id: "01488", sev: "medium", tags: ["assigned"], src: "Municipal Health Ward", time: "10:50 AM", timeCls: "text-on-surface-variant",
    badges: [["MEDIUM", "bg-surface-container-high text-on-surface font-bold tracking-wide uppercase"], ["Veterinary Transfer", "bg-secondary-container text-on-secondary-container font-medium"], ["Stable", "bg-surface-container-low text-on-surface-variant"]],
    title: "Caprine (Bengal Goat, Female)", sub: "Tag #WB-CAP-409", clin: ["Condition:", "text-secondary", "Deep canine bite laceration on cervical margin; on-site hemostasis achieved. Transit to Belgachia State Clinic."],
    loc: "Rajarhat Main Road", locSub: "3.1 km • In Transit", logi: [["two_wheeler", "text-secondary", "Bike Squad 02 • Paravet Priya M."]],
    acts: [["View Case Dossier", "folder_open", "bg-primary text-on-primary font-medium shadow-sm hover:opacity-95", true], ["Transfer Slip", "receipt_long", "bg-secondary-container text-on-secondary-container font-medium hover:bg-secondary hover:text-on-secondary"]], grid: "grid-cols-2" },
];

const layers = [["Critical Triage (9)", null, "bg-error text-on-error"], ["Ambulances (7)", "ambulance", "text-secondary"], ["Vet Polyclinics (6)", "medical_services", "text-on-surface"], ["LSD Buffer Zones", "crisis_alert", "text-tertiary"], ["Active Rescues (24)", "pets", "text-on-surface-variant"], ["Shelters (8)", "cottage", "text-on-surface-variant"]];

const stages = [
  ["01. Citizen Call Received", "Dial-1962 Control Room • Operator #44", "11:42 AM"],
  ["02. Incident Triaged & Verified", "Coordinator Dr. S. Roy", "11:45 AM"],
  ["03. Priority Assigned: Critical", "Code Red Emergency Protocol", "11:46 AM", "text-error font-medium"],
  ["04. Field Unit 04 Dispatched", "Ambulance 02 en route", "11:48 AM"],
  ["05. On-Site Stabilization", "Team reached location. Applying trauma dressing.", "11:55 AM"],
  ["06. Animal Secured in Ambulance", "Incline crate stretcher secured"],
  ["07. Transit to WBUAFS Hospital", "Belgachia Apex Trauma Unit"],
  ["08. Post-Op Shelter Intake", "Gazette Handover Registry"],
  ["09. Statutory Case Audit Sign-Off", "Chief Veterinary Officer Endorsement"],
];
const vitals = [["Heart Rate", "142", " bpm", "Elevated", "text-error"], ["Respiration", "36", " bpm", "Rapid/Shallow", "text-tertiary"], ["Body Temp", "37.8", "°C", "Within Range", "text-primary"]];

/* ------------------------------ chrome ------------------------------ */
function Header({ stack, onBack, onMenu, onNotifications, onProfile }) {
  return (
    <header className={`${FIX} top-0 z-50 pt-safe bg-surface/90 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)]`}>
      <div className="h-28 flex flex-col justify-between">
        <div className="h-16 px-space-md flex items-center justify-between gap-space-sm">
          <div className="flex items-center gap-space-sm min-w-0 flex-1">
            <button aria-label={stack ? "Navigate Back" : "Open Navigation Menu"} aria-expanded={stack ? undefined : !!onMenu} onClick={stack ? onBack : onMenu} className="w-11 h-11 flex items-center justify-center rounded-lg text-on-surface hover:bg-surface-container-high transition-colors flex-shrink-0" type="button"><Icon n={stack ? "arrow_back" : "menu"} c="text-[24px]" /></button>
            <div className="h-8 w-8 rounded-md bg-primary text-on-primary flex items-center justify-center flex-shrink-0"><Icon n="pets" c="text-[18px]" /></div>
            {stack ? <div className="min-w-0 flex-1"><h1 className="font-title text-title text-on-surface truncate">Case Dossier & Statutory Chain</h1></div>
              : <div className="flex flex-col min-w-0"><span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider truncate">PashuSahay</span><h1 className="font-title-sm text-title-sm text-on-surface font-semibold truncate leading-tight">Govt Operations</h1></div>}
          </div>
          <div className="flex items-center gap-space-xs flex-shrink-0">
            {stack ? <button aria-label="Export Statutory Case Dossier" className="w-11 h-11 flex items-center justify-center rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors" type="button"><Icon n="ios_share" c="text-[22px]" /></button>
              : <button aria-label="Open Operations" onClick={onNotifications} className="relative w-11 h-11 flex items-center justify-center rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors" type="button"><Icon n="notifications" c="text-[22px]" /><span className="absolute top-2 right-2 flex h-2 w-2"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-error opacity-75" /><span className="relative inline-flex rounded-full h-2 w-2 bg-error" /></span></button>}
            <button aria-label="Open profile and settings" onClick={onProfile} className="w-8 h-8 rounded-full bg-primary flex items-center justify-center flex-shrink-0 ml-1" type="button"><Icon n="person" c="text-on-primary text-[18px]" /></button>
          </div>
        </div>
        <div className="h-12 px-space-md flex items-center justify-between bg-surface-container-low/70">
          {stack ? <div className="flex items-center gap-space-sm"><span className="font-label-sm text-label-sm text-on-surface-variant font-mono uppercase tracking-wider font-semibold">CASE-2026-01482</span><span className="text-outline-variant font-label-sm">•</span><span className="font-label-sm text-label-sm text-error font-bold tracking-wide">CRITICAL</span></div>
            : <div className="flex items-center gap-space-sm overflow-hidden whitespace-nowrap"><span className="font-label-sm text-label-sm text-on-surface-variant uppercase font-semibold tracking-wider">District Authority</span><span className="text-outline-variant font-label-sm">•</span><span className="font-label text-label text-on-surface font-medium truncate">Kolkata District</span></div>}
          {stack ? <div className="bg-surface-bright px-2.5 py-1 rounded-full shadow-[0_1px_4px_rgba(0,0,0,0.03)]"><span className="font-label-sm text-label-sm text-secondary font-semibold uppercase tracking-wider">Level 2 Oversight</span></div>
            : <div className="flex items-center gap-1.5 flex-shrink-0 bg-surface-bright px-2.5 py-1 rounded-full shadow-[0_1px_4px_rgba(0,0,0,0.03)]"><span className="w-2 h-2 rounded-full bg-primary animate-pulse" /><span className="font-label-sm text-label-sm text-primary font-semibold">Operational</span></div>}
        </div>
      </div>
    </header>
  );
}

function BottomNav({ screen, go }) {
  return (
    <nav className={`${FIX} bottom-0 z-50 pb-safe bg-surface/95 backdrop-blur-xl shadow-[0_-2px_12px_rgba(0,0,0,0.05)]`}>
      <div className="flex items-center justify-around h-16 px-space-xs">
        {tabs.map(([k, l, ic]) => (
          <a key={k} href="#" aria-current={screen === k ? "page" : undefined} onClick={(e) => { e.preventDefault(); go(k); }} className={`relative flex flex-col items-center justify-center min-w-[60px] h-12 rounded-lg transition-all gap-0.5 ${screen === k ? "text-primary font-semibold bg-surface-container-low/80" : "text-on-surface-variant hover:text-on-surface"}`}>
            <div className="relative"><Icon n={ic} c="text-[22px]" />{k === "cases" && <span className="absolute -top-1 -right-2.5 px-1 bg-tertiary text-on-primary font-label-sm text-[10px] rounded-full leading-none font-bold">14</span>}</div>
            <span className="font-label-sm text-label-sm tracking-tight">{l}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}

/* -------------------------------- HOME -------------------------------- */
function Home({ open, go }) {
  const [tier, setTier] = useState(1);
  const [sync, setSync] = useState(false);
  return (
    <div className="flex flex-col w-full gap-space-md">
      <section className="bg-surface-container-low rounded-lg p-space-xs shadow-sm">
        <div className="grid grid-cols-3 gap-1" role="tablist" aria-label="Administrative Tier Switcher">
          {[["Level 1", "State Apex"], ["Level 2", "District (Kolkata)"], ["Level 3", "Field Ward Grid"]].map(([a, b], i) => (
            <button key={a} role="tab" aria-selected={tier === i} onClick={() => setTier(i)} type="button" className={`py-2 px-1 text-center rounded flex flex-col items-center justify-center transition-all ${tier === i ? "bg-primary text-on-primary shadow-sm" : "text-on-surface-variant hover:bg-surface-bright"}`}>
              <div className="flex items-center gap-1">{tier === i && <Icon n="shield" c="text-[14px]" />}<span className={`font-label-sm text-label-sm uppercase tracking-wide ${tier === i ? "font-semibold" : "opacity-75"}`}>{a}</span></div>
              <span className="font-title-sm text-xs font-semibold leading-tight">{b}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="bg-secondary-container text-on-secondary-container rounded-lg p-space-sm flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-2 min-w-0"><span className="w-2.5 h-2.5 rounded-full bg-secondary flex-shrink-0 animate-pulse" /><div className="flex flex-col min-w-0"><div className="flex items-center gap-1 text-xs font-semibold leading-tight truncate"><span>Local Mode: Ready</span><span className="opacity-50">•</span><span>11:48 AM</span></div><span className="font-label-sm text-label-sm text-secondary truncate">{sync ? "All local actions saved" : "3 local actions queued"}</span></div></div>
        <button onClick={() => setSync(true)} type="button" className="px-2.5 py-1 bg-surface-bright text-secondary text-xs font-semibold rounded shadow-sm hover:bg-secondary hover:text-on-secondary transition-colors flex items-center gap-1 flex-shrink-0"><Icon n="sync" c="text-[14px]" /><span>Refresh Now</span></button>
      </div>

      <section className="bg-surface-bright rounded-lg shadow-sm overflow-hidden">
        <div className="p-3 bg-surface-container-high flex items-center justify-between"><div className="flex items-center gap-1.5"><Icon n="analytics" c="text-primary text-[18px]" /><span className="font-title-sm text-xs uppercase tracking-wider text-on-surface font-semibold">Operational Summary Matrix</span></div><span className="font-label-sm text-label-sm text-on-surface-variant font-medium">Auto-refresh 30s</span></div>
        <div className="grid grid-cols-2 divide-y divide-surface-container-high">
          {metrics.map(([l, v, s, bg, lc, vc, imm, sc = "text-on-surface-variant", bar]) => (
            <div key={l} className={`p-3 flex flex-col ${bg}`}>
              <span className={`font-label-sm text-label-sm uppercase ${l === "Critical SOS" ? "text-error font-semibold" : "text-on-surface-variant"}`}>{l}</span>
              <div className="flex items-baseline justify-between mt-1">
                <span className={`${vc} font-bold leading-none`}>{v.includes("/") ? <>{v.split("/")[0]}<span className="text-xs text-on-surface-variant font-normal">/{v.split("/")[1]}</span></> : v}</span>
                {imm ? <span className="px-1.5 py-0.5 rounded bg-error text-on-error font-label-sm text-[10px] font-bold tracking-wide uppercase">{s}</span> : <span className={`font-label-sm text-label-sm ${sc}`}>{s}</span>}
              </div>
              {bar && <div className="w-full bg-surface-container-high h-1.5 rounded-full mt-2 overflow-hidden"><div className="bg-primary h-full rounded-full" style={{ width: `${bar}%` }} /></div>}
            </div>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-4 gap-2">
        {actions.map(([ic, l, c, target, topic]) => <button key={l} onClick={() => { if (target) go(target, topic); }} type="button" className={`flex flex-col items-center justify-center p-2.5 rounded-lg shadow-sm active:scale-95 transition-all text-center ${c}`}><Icon n={ic} c="text-[20px] mb-1" /><span className="font-label-sm text-[10px] leading-tight font-semibold">{l}</span></button>)}
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-1"><div className="flex items-center gap-1.5"><Icon n="notification_important" c="text-error text-[18px]" /><h2 className="font-title-sm text-on-surface font-bold uppercase tracking-wide text-xs">Priority Dispatch Queue</h2></div><a className="font-label-sm text-label-sm text-secondary font-semibold hover:underline" href="#" onClick={(e) => { e.preventDefault(); go("cases"); }}>View All (142)</a></div>
        {queue.map((q) => (
          <div key={q.id} className="bg-surface-bright rounded-lg p-space-sm shadow-sm flex flex-col gap-space-xs">
            <div className="flex items-center justify-between"><div className="flex items-center gap-1.5"><span className="font-label-sm text-label-sm font-bold text-on-surface">{q.id}</span><span className={`px-2 py-0.5 rounded font-label-sm text-[10px] font-bold uppercase tracking-wider ${q.tagCls}`}>{q.tag}</span></div><span className={`font-label-sm text-label-sm font-bold flex items-center gap-0.5 ${q.right[2]}`}><Icon n={q.right[0]} c="text-[14px]" /> {q.right[1]}</span></div>
            <div className="flex items-start gap-2.5 py-1">
              <img className="w-14 h-14 rounded-lg object-cover flex-shrink-0 bg-surface-container-high" alt={q.title} src={q.img} />
              <div className="flex flex-col min-w-0 flex-1"><span className="font-body-medium text-body-medium font-semibold text-on-surface leading-tight truncate">{q.title}</span><span className="font-label-sm text-label-sm text-on-surface-variant flex items-center gap-1 mt-0.5 truncate"><Icon n="location_on" c="text-[13px]" />{q.loc}</span><span className={`font-label-sm text-label-sm font-medium mt-1 truncate ${q.whoCls}`}>{q.who}</span></div>
            </div>
            <div className="flex items-center justify-between pt-2 bg-surface-container-low -mx-space-sm -mb-space-sm px-space-sm pb-space-sm rounded-b-lg">
              <div className="flex items-center gap-1 text-on-surface-variant font-label-sm text-[11px]"><Icon n={q.foot[0]} c="text-[14px]" /><span>{q.foot[1]}</span></div>
              <button onClick={q.dossier ? open : undefined} type="button" className="px-3 py-1 bg-primary text-on-primary font-label-sm text-label-sm font-semibold rounded hover:opacity-90 transition-opacity">Open Case</button>
            </div>
          </div>
        ))}
      </section>

      <section className="bg-surface-bright rounded-lg shadow-sm p-space-sm flex flex-col gap-3">
        <div className="flex items-center justify-between"><div className="flex items-center gap-1.5"><Icon n="biotech" c="text-primary text-[18px]" /><h2 className="font-title-sm text-on-surface font-bold uppercase tracking-wide text-xs">Epidemiological Surveillance</h2></div><span className="px-2 py-0.5 rounded bg-surface-container-high text-primary font-label-sm text-[11px] font-semibold">Active Cycle</span></div>
        <div className="bg-surface-container-low rounded p-2.5 flex flex-col gap-1.5">
          <div className="flex items-center justify-between"><span className="font-body-medium text-xs font-semibold text-on-surface">Lumpy Skin Disease (LSD) — Bovine</span><span className="font-label-sm text-label-sm text-primary font-bold">85.5% (3,420/4,000)</span></div>
          <div className="w-full bg-surface-container-high h-2 rounded-full overflow-hidden"><div className="bg-primary h-full rounded-full" style={{ width: "85.5%" }} /></div>
          <div className="flex items-center justify-between text-on-surface-variant font-label-sm text-[11px] mt-0.5"><span className="flex items-center gap-1 text-tertiary font-semibold"><Icon n="warning" c="text-[13px]" /> 3km Quarantined Buffer</span><span>Eastern Kolkata Sector</span></div>
        </div>
        <div className="bg-surface-container-low rounded p-2.5 flex items-center justify-between"><div className="flex flex-col min-w-0"><span className="font-body-medium text-xs font-semibold text-on-surface truncate">Canine Leptospirosis & Rabies Vector</span><span className="font-label-sm text-label-sm text-on-surface-variant truncate">Targeted Ward Inoculation Drive</span></div><div className="text-right flex-shrink-0 ml-2"><span className="font-title text-sm font-bold text-on-surface leading-none">1,120</span><span className="font-label-sm text-label-sm text-on-surface-variant block mt-0.5">Doses Done</span></div></div>
      </section>

      <section className="bg-surface-bright rounded-lg shadow-sm p-space-sm flex flex-col gap-2">
        <div className="flex items-center justify-between"><div className="flex items-center gap-1.5"><Icon n="verified_user" c="text-secondary text-[18px]" /><h2 className="font-title-sm text-on-surface font-bold uppercase tracking-wide text-xs">Statutory Audit Trail</h2></div><span className="font-label-sm text-label-sm text-on-surface-variant">PCA Act 1960</span></div>
        <div className="flex flex-col divide-y divide-surface-container-high">
          {audit.map(([c, t, s, time]) => <div key={t} className="py-2 flex items-start justify-between gap-2"><div className="flex items-start gap-2 min-w-0"><span className={`w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0 ${c}`} /><div className="flex flex-col min-w-0"><span className="font-body-medium text-xs font-semibold text-on-surface leading-snug truncate">{t}</span><span className="font-label-sm text-label-sm text-on-surface-variant truncate">{s}</span></div></div><span className="font-label-sm text-[10px] text-on-surface-variant flex-shrink-0 mt-0.5">{time}</span></div>)}
        </div>
      </section>
    </div>
  );
}

/* -------------------------------- CASES -------------------------------- */
function Cases({ open }) {
  const [q, setQ] = useState("");
  const [chip, setChip] = useState("all");
  const [modal, setModal] = useState(false);
  const [species, setSpecies] = useState("Canine");
  const [sev, setSev] = useState("CRITICAL");
  const rows = useMemo(() => cases.filter((c) => (chip === "all" || c.sev === chip || c.tags.includes(chip)) && JSON.stringify(c).toLowerCase().includes(q.trim().toLowerCase())), [q, chip]);
  const reset = () => { setQ(""); setChip("all"); };
  const pick = (cur, v, set, cls) => <button key={v} onClick={() => set(v)} type="button" className={`py-2 text-center rounded-lg font-label text-label ${cur === v ? cls : "bg-surface-container-high text-on-surface font-medium"}`}>{v}</button>;
  return (
    <div className="flex flex-col w-full space-y-space-md">
      <div className="flex flex-col space-y-space-sm">
        <div className="flex items-center gap-space-sm">
          <div className="relative flex-1">
            <Icon n="search" c="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px]" />
            <input value={q} onChange={(e) => setQ(e.target.value)} className="w-full pl-10 pr-10 py-2.5 bg-surface-bright rounded-lg font-body text-body text-on-surface placeholder:text-on-surface-variant shadow-sm focus:outline-none focus:bg-surface-container-low transition-colors" placeholder="Search Case ID, Tag ID, Locality, Species (e.g. #01482)..." type="text" />
            {q && <button aria-label="Clear Search" onClick={() => setQ("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface" type="button"><Icon n="close" c="text-[18px]" /></button>}
          </div>
          <button aria-label="Filter Options" className="flex items-center justify-center w-11 h-11 bg-surface-bright text-on-surface rounded-lg shadow-sm hover:bg-surface-container-high transition-colors flex-shrink-0" type="button"><Icon n="tune" c="text-[20px]" /></button>
        </div>
        <div className="flex items-center justify-between px-1"><span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-primary" />Live Triage Queue: 142 Active Records</span><span className="font-label-sm text-label-sm text-on-surface-variant">Local refresh 30s</span></div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-space-md px-space-md no-scrollbar">
          {chips.map(([k, l, c]) => <button key={k} onClick={() => setChip(k)} type="button" className={`flex-shrink-0 px-3 py-1.5 rounded-full font-label text-label transition-all shadow-sm ${chip === k ? "bg-primary text-on-primary" : c || "bg-surface-bright text-on-surface-variant hover:text-on-surface"}`}>{l}</button>)}
        </div>
      </div>

      <div className="flex flex-col space-y-space-md">
        {rows.map((c) => (
          <article key={c.id} className="bg-surface-bright rounded-lg shadow-sm p-space-md flex flex-col space-y-3 transition-transform active:scale-[0.99]">
            <div className="flex items-center justify-between gap-2"><div className="flex items-center gap-1.5 truncate"><span className="font-label-sm text-label-sm font-bold text-primary">#CASE-2026-{c.id}</span><span className="text-outline-variant font-label-sm">•</span><span className="font-label-sm text-label-sm text-on-surface-variant truncate">{c.src}</span></div><span className={`font-label-sm text-label-sm flex-shrink-0 flex items-center gap-1 ${c.timeCls}`}>{c.ping && <span className="w-1.5 h-1.5 rounded-full bg-error animate-ping" />}{c.time}</span></div>
            <div className="flex flex-wrap items-center gap-1.5">{c.badges.map(([t, cl]) => <span key={t} className={`px-2 py-0.5 rounded font-label-sm text-label-sm ${cl}`}>{t}</span>)}</div>
            <div className="flex items-baseline justify-between gap-2"><h2 className="font-title-sm text-title-sm text-on-surface font-semibold truncate">{c.title}</h2><span className="font-label-sm text-label-sm text-on-surface-variant flex-shrink-0">{c.sub}</span></div>
            <div className="bg-surface-container-low p-2.5 rounded-lg"><p className="font-body text-body text-on-surface leading-snug"><span className={`font-semibold ${c.clin[1]}`}>{c.clin[0]}</span> {c.clin[2]}</p></div>
            <div className="flex items-start gap-2 text-on-surface-variant"><Icon n="location_on" c="text-[18px] text-primary flex-shrink-0 mt-0.5" /><div className="flex-1 min-w-0"><p className="font-body text-body text-on-surface truncate">{c.loc}</p><span className="font-label-sm text-label-sm text-primary font-medium">{c.locSub}</span></div></div>
            {c.logi && <div className="flex flex-col space-y-1.5 pt-1">{c.logi.map(([ic, icc, t]) => <div key={t} className="flex items-center gap-2 text-on-surface-variant"><Icon n={ic} c={`text-[18px] flex-shrink-0 ${icc}`} /><p className="font-label text-label truncate">{t}</p></div>)}</div>}
            {c.alert && <div className="flex items-center gap-2 p-2 bg-error-container/40 rounded-lg text-on-error-container"><Icon n="notification_important" c="text-[18px] text-error flex-shrink-0" /><p className="font-label-sm text-label-sm font-semibold truncate">{c.alert}</p></div>}
            <div className={`grid ${c.grid} gap-2 pt-2`}>
              {c.acts.map(([l, ic, cl, dos]) => <button key={l} onClick={dos ? open : undefined} type="button" className={`py-2 px-2 rounded-lg font-label text-label flex items-center justify-center gap-1.5 transition-colors ${cl}`}><Icon n={ic} c="text-[16px]" /><span>{l}</span></button>)}
            </div>
          </article>
        ))}
        {!rows.length && (
          <div className="flex flex-col items-center justify-center py-12 px-4 text-center bg-surface-bright rounded-lg shadow-sm">
            <div className="w-14 h-14 rounded-full bg-surface-container-high flex items-center justify-center mb-3"><Icon n="search_off" c="text-primary text-[28px]" /></div>
            <h3 className="font-title text-title text-on-surface font-semibold mb-1">No Matching Records Found</h3>
            <p className="font-body text-body text-on-surface-variant max-w-xs mb-4">Try clearing your filter chips or search query to review the entire municipal queue.</p>
            <button onClick={reset} className="bg-primary text-on-primary px-4 py-2 rounded-lg font-label text-label font-medium shadow-sm" type="button">Reset Filters</button>
          </div>
        )}
      </div>

      <div className="sticky bottom-20 z-40 w-full pt-2"><button onClick={() => setModal(true)} className="w-full bg-primary hover:bg-[#0B2D22] text-on-primary py-3.5 px-4 rounded-lg shadow-md flex items-center justify-center gap-2 font-title-sm text-title-sm font-semibold transition-all active:scale-[0.98]" type="button"><Icon n="add_circle" c="text-[20px]" /><span>+ Log Official Incident / Inspection</span></button></div>

      {modal && (
        <div className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm flex flex-col justify-end items-center" onClick={() => setModal(false)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-surface-bright w-full max-w-[430px] rounded-t-xl p-space-md shadow-xl flex flex-col space-y-3 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-surface-container-high"><div className="flex items-center gap-2"><Icon n="add_notes" c="text-primary" /><h3 className="font-title text-title text-on-surface font-semibold">New Operational Entry</h3></div><button aria-label="Close" onClick={() => setModal(false)} className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface" type="button"><Icon n="close" c="text-[18px]" /></button></div>
            <div className="space-y-3 text-left">
              <div><label className="block font-label-sm text-label-sm text-on-surface-variant font-medium mb-1">INCIDENT ORIGIN</label><select className="w-full p-2.5 bg-surface-container-low rounded-lg font-body text-body text-on-surface">{["Direct Field Officer Inspection", "Police Control Room (112) Dispatch", "Citizen SOS Toll-free Hotline", "Municipal Ward Health Office"].map((o) => <option key={o}>{o}</option>)}</select></div>
              <div><label className="block font-label-sm text-label-sm text-on-surface-variant font-medium mb-1">SPECIES CLASSIFICATION</label><div className="grid grid-cols-3 gap-2">{["Canine", "Bovine", "Feline / Other"].map((v) => pick(species, v, setSpecies, "bg-primary text-on-primary font-medium"))}</div></div>
              <div><label className="block font-label-sm text-label-sm text-on-surface-variant font-medium mb-1">SEVERITY LEVEL</label><div className="grid grid-cols-3 gap-2">{["CRITICAL", "HIGH", "MEDIUM"].map((v) => pick(sev, v, setSev, "bg-error-container text-on-error-container font-bold"))}</div></div>
              <div><label className="block font-label-sm text-label-sm text-on-surface-variant font-medium mb-1">LOCATION & LANDMARK</label><input className="w-full p-2.5 bg-surface-container-low rounded-lg font-body text-body text-on-surface placeholder:text-on-surface-variant" placeholder="Ward number, landmark or GPS fix..." type="text" /></div>
              <div><label className="block font-label-sm text-label-sm text-on-surface-variant font-medium mb-1">CLINICAL OBSERVATION</label><textarea className="w-full p-2.5 bg-surface-container-low rounded-lg font-body text-body text-on-surface placeholder:text-on-surface-variant" placeholder="Brief wound description, ambulatory state, trauma status..." rows={2} /></div>
            </div>
            <button onClick={() => setModal(false)} className="w-full bg-primary text-on-primary py-3 rounded-lg font-title-sm text-title-sm font-semibold shadow-sm" type="button">Submit & Dispatch Unit</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* --------------------------------- MAP --------------------------------- */
function MapView({ open }) {
  const [on, setOn] = useState({ 0: true });
  const [flash, setFlash] = useState(false);
  const [lay, setLay] = useState(false);
  const toggle = (i) => setOn((s) => ({ ...s, [i]: !s[i] }));
  const recenter = () => { setFlash(true); setTimeout(() => setFlash(false), 600); };
  const tag = "px-1.5 py-0.5 rounded bg-surface-bright/95 text-on-surface font-label-sm text-[9px] shadow-sm font-semibold whitespace-nowrap";
  return (
    <div className="flex flex-col w-full gap-space-sm relative">
      <div className="flex flex-col gap-space-xs z-20">
        <div className="flex items-center gap-space-xs bg-surface-bright shadow-sm rounded-xl p-1.5">
          <div className="w-9 h-9 rounded-lg bg-surface-container-low flex items-center justify-center text-on-surface-variant flex-shrink-0"><Icon n="search" c="text-[20px]" /></div>
          <input className="flex-1 bg-transparent font-body text-body text-on-surface placeholder:text-on-surface-variant focus:outline-none min-w-0" placeholder="Search Ward, Sector, GPS coordinates..." type="text" defaultValue="Shyambazar 5-Point, Ward 12" />
          <button aria-label="Re-center GPS" onClick={recenter} className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors flex-shrink-0 ${flash ? "bg-primary text-on-primary" : "bg-surface-container-low hover:bg-surface-container-high text-primary"}`} type="button"><Icon n="my_location" c="text-[20px]" /></button>
          <button aria-label="Filter Layers" onClick={() => setLay(!lay)} className={`w-9 h-9 rounded-lg text-on-primary flex items-center justify-center shadow-sm flex-shrink-0 ${lay ? "bg-tertiary" : "bg-primary-container"}`} type="button"><Icon n="layers" c="text-[20px]" /></button>
        </div>
        <div className="flex items-center gap-space-xs overflow-x-auto pb-1 no-scrollbar whitespace-nowrap">
          {layers.map(([l, ic, c], i) => (
            <button key={l} onClick={() => toggle(i)} type="button" className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full font-label text-label shadow-sm flex-shrink-0 ${on[i] ? "bg-primary text-on-primary" : i === 0 ? "bg-error text-on-error" : `bg-surface-bright ${c}`}`}>
              {i === 0 ? <span className="w-2 h-2 rounded-full bg-on-error animate-ping" /> : <Icon n={ic} c="text-[15px]" />}<span>{l}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="relative w-full h-[370px] rounded-xl overflow-hidden shadow-sm bg-surface-container-low select-none">
        <svg className="absolute inset-0 w-full h-full" preserveAspectRatio="none" viewBox="0 0 400 370" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs><pattern height="24" id="urban-grid" patternUnits="userSpaceOnUse" width="24"><path d="M 24 0 L 0 0 0 24" fill="none" stroke="#DCE3DE" strokeOpacity="0.6" strokeWidth="0.75" /></pattern></defs>
          <rect fill="#F5F4F0" height="100%" width="100%" /><rect fill="url(#urban-grid)" height="100%" width="100%" />
          <path d="M -20,20 C 60,60 40,160 85,240 C 115,295 95,350 90,390 L -20,390 Z" fill="#D3E4FF" opacity="0.85" />
          <text fill="#2B6CB0" fontFamily="Inter" fontSize="10" fontWeight="600" letterSpacing="2" transform="rotate(75, 12, 180)" x="12" y="180">HOOGHLY RIVER</text>
          <circle cx="310" cy="115" fill="#B7791F" fillOpacity="0.15" r="54" stroke="#B7791F" strokeDasharray="4,3" strokeWidth="1.5" />
          <text fill="#744210" fontFamily="Inter" fontSize="9" fontWeight="600" x="272" y="118">LSD 3km Bio-Buffer</text>
          {[["M 120,0 Q 220,110 395,130", 8, 6], ["M 190,0 L 195,370", 9, 6], ["M 120,95 L 300,75", 7, 5], ["M 285,0 Q 330,190 380,370", 8, 5.5]].map(([d, a, b]) => <g key={d} fill="none"><path d={d} stroke="#FFFFFF" strokeLinecap="round" strokeWidth={a} /><path d={d} stroke="#DCE3DE" strokeLinecap="round" strokeWidth={b} /></g>)}
          <path d="M 192,205 L 192,108" fill="none" stroke="#2B6CB0" strokeDasharray="5,3" strokeLinecap="round" strokeWidth="3" />
          <text fill="#4A5568" fontFamily="Inter" fontSize="8" fontWeight="500" transform="rotate(88, 202, 270)" x="202" y="270">CENTRAL AVE / APC RD</text>
          <text fill="#4A5568" fontFamily="Inter" fontSize="8" fontWeight="500" x="260" y="70">BELGACHIA RD</text>
          <text fill="#4A5568" fontFamily="Inter" fontSize="8" fontWeight="500" transform="rotate(72, 325, 230)" x="325" y="230">EM BYPASS</text>
        </svg>
        {[["top-[68px] left-[200px] -translate-x-1/2 -translate-y-1/2", "WBUAFS Apex", "local_hospital"], ["top-[180px] right-[45px] -translate-x-1/2", "Salt Lake Poly", "local_hospital"]].map(([pos, t, ic]) => (
          <div key={t} className={`absolute ${pos} flex items-center gap-1 cursor-pointer`}><div className="w-6 h-6 rounded-md bg-primary-container text-on-primary flex items-center justify-center shadow-md"><Icon n={ic} c="text-[16px]" /></div><span className={tag}>{t}</span></div>
        ))}
        <div className="absolute top-[96px] right-[75px] flex flex-col items-center cursor-pointer"><div className="relative flex items-center justify-center"><span className="animate-ping absolute inline-flex h-4 w-4 rounded-full bg-error opacity-70" /><div className="w-5 h-5 rounded-full bg-error text-on-error flex items-center justify-center shadow-md"><Icon n="priority_high" c="text-[13px]" /></div></div><span className="mt-0.5 px-1 rounded bg-error-container text-on-error-container font-label-sm text-[9px] font-bold">#01479</span></div>
        <div className="absolute top-[285px] left-[135px] flex items-center gap-1 cursor-pointer"><div className="w-5 h-5 rounded-full bg-secondary text-on-secondary flex items-center justify-center shadow-md"><Icon n="rv_hookup" c="text-[12px]" /></div><span className="px-1.5 py-0.5 rounded bg-secondary-container text-on-secondary-container font-label-sm text-[9px] font-semibold shadow-sm">Hydraulic Van 01 (On Site)</span></div>
        <div className="absolute top-[220px] right-[115px] flex items-center gap-1 cursor-pointer"><div className="w-5 h-5 rounded-full bg-secondary text-on-secondary flex items-center justify-center shadow-md"><Icon n="two_wheeler" c="text-[12px]" /></div><span className="px-1 py-0.5 rounded bg-surface-bright text-on-surface-variant font-label-sm text-[9px] font-medium shadow-sm">Bike 02</span></div>
        <div className="absolute top-[198px] left-[182px] flex items-center gap-1.5 cursor-pointer z-10"><div className="relative flex items-center justify-center"><span className="animate-ping absolute inline-flex h-6 w-6 rounded-full bg-secondary opacity-40" /><div className="w-7 h-7 rounded-full bg-secondary text-on-secondary flex items-center justify-center shadow-md"><Icon n="navigation" c="text-[16px]" /></div></div><div className="flex flex-col bg-surface-bright/95 px-2 py-0.5 rounded-lg shadow-sm"><span className="font-label-sm text-[10px] text-secondary font-bold leading-tight">AMB-02 (38 km/h)</span><span className="font-label-sm text-[9px] text-on-surface-variant">Bearing North</span></div></div>
        <div className={`absolute top-[102px] left-[180px] -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer z-10 transition-transform ${flash ? "scale-125" : ""}`}><div className="relative flex items-center justify-center"><span className="animate-ping absolute inline-flex h-8 w-8 rounded-full bg-error opacity-75" /><span className="w-7 h-7 rounded-full bg-error text-on-error flex items-center justify-center shadow-lg"><Icon n="emergency" c="text-[17px]" /></span></div><div className="mt-1 px-2 py-0.5 rounded bg-error text-on-error font-label-sm text-[10px] font-bold shadow-sm whitespace-nowrap">#01482 Shyambazar 5-Pt</div></div>
        <div className="absolute bottom-2.5 right-2.5 flex flex-col items-end gap-1.5 z-10 pointer-events-none"><div className="px-2 py-1 rounded bg-surface-bright/90 shadow-sm flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" /><span className="font-label-sm text-label-sm text-on-surface font-semibold tracking-wider">GRID: KOL-N-12</span></div><div className="w-7 h-7 rounded bg-surface-bright/90 text-on-surface-variant flex items-center justify-center shadow-sm"><span className="font-label-sm text-[10px] font-bold">N ↑</span></div></div>
      </div>

      <div className="w-full bg-surface-bright rounded-2xl shadow-md p-space-md flex flex-col gap-space-sm z-20">
        <div className="w-12 h-1 bg-surface-container-high rounded-full self-center" />
        <div className="flex items-center justify-between gap-space-xs"><div className="flex items-center gap-1.5 bg-error-container text-on-error-container px-2.5 py-1 rounded-full"><span className="w-2 h-2 rounded-full bg-error animate-pulse" /><span className="font-label-sm text-label-sm font-bold uppercase tracking-wide">Critical Triage • Level 2 Oversight</span></div><div className="flex items-center gap-1 text-tertiary bg-surface-container-low px-2 py-0.5 rounded font-label-sm text-label-sm font-semibold"><Icon n="timer" c="text-[15px]" /><span>ETA 4 MINS</span></div></div>
        <div className="flex flex-col">
          <div className="flex items-center justify-between"><span className="font-label-sm text-label-sm text-on-surface-variant font-medium">CASE #CASE-2026-01482</span><span className="font-label-sm text-label-sm text-secondary font-semibold">Ward 12 Dispatch</span></div>
          <h2 className="font-title text-title text-on-surface font-bold leading-tight mt-0.5">Canine Bilateral Tibial Trauma & Arterial Bleed</h2>
          <div className="flex items-center gap-1 text-on-surface-variant font-body text-body mt-1"><Icon n="location_on" c="text-[17px] text-error flex-shrink-0" /><span className="truncate font-medium text-on-surface">Shyambazar 5-Point Tram Depot, Ward 12</span><span className="text-on-surface-variant text-label-sm whitespace-nowrap">(0.8 km away)</span></div>
        </div>
        <div className="flex items-center gap-space-sm p-space-xs bg-surface-container-low rounded-xl">
          <img className="w-20 h-20 rounded-lg object-cover flex-shrink-0" alt="Paravet assisting an injured street dog" src={IMG.map} />
          <div className="flex flex-col justify-between py-0.5 flex-1 min-w-0"><div className="flex items-center gap-1"><Icon n="verified" c="text-primary text-[15px]" /><span className="font-label-sm text-label-sm text-primary font-bold">CITIZEN EVIDENCE LOCKED</span></div><p className="font-label-sm text-label-sm text-on-surface-variant line-clamp-2 mt-0.5">High-resolution image captured via PashuSahay Citizen App. Geostamp verified inside 12m accuracy radius.</p><div className="flex items-center gap-2 mt-1"><span className="font-label-sm text-[10px] text-on-surface-variant bg-surface-bright px-1.5 py-0.5 rounded font-mono">11:42:18 AM</span><span className="font-label-sm text-[10px] text-on-surface-variant bg-surface-bright px-1.5 py-0.5 rounded font-mono">EXIF SHA-256</span></div></div>
        </div>
        <div className="flex flex-col gap-1.5 p-space-sm bg-surface-container-low rounded-xl">
          <div className="flex items-center justify-between"><div className="flex items-center gap-2 min-w-0"><div className="w-7 h-7 rounded-full bg-secondary-container text-secondary flex items-center justify-center flex-shrink-0"><Icon n="medical_services" c="text-[16px]" /></div><div className="flex flex-col min-w-0"><span className="font-label-sm text-[10px] text-on-surface-variant uppercase font-semibold">Field Responder Unit 04</span><span className="font-body-medium text-body-medium text-on-surface font-semibold truncate">Lead Paravet Arjun M.</span></div></div><div className="flex items-center gap-1 bg-surface-bright px-2 py-1 rounded shadow-sm flex-shrink-0"><Icon n="speed" c="text-secondary text-[15px]" /><span className="font-label-sm text-label-sm text-on-surface font-bold">38 km/h</span></div></div>
          <div className="flex items-center justify-between pt-1 font-label-sm text-label-sm text-on-surface-variant"><span className="truncate">Ambulance 02 • Trauma Kit Alpha & Splints Active</span><span className="font-semibold text-secondary whitespace-nowrap ml-1">APC Rd S-Bound</span></div>
        </div>
        <div className="flex items-start gap-2 bg-secondary-container/40 p-2.5 rounded-lg"><Icon n="speaker_notes" c="text-secondary text-[18px] flex-shrink-0 mt-0.5" /><p className="font-body text-body text-on-surface leading-snug"><strong className="font-semibold text-on-secondary-container">Telemetry Note:</strong> Citizen bystander applied compression bandage. Patient in hypovolemic shock. Route locked directly to <span className="font-semibold text-primary">Belgachia Apex OT</span>.</p></div>
        <div className="grid grid-cols-2 gap-space-xs mt-1">
          <button className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-secondary-container text-on-secondary-container hover:bg-secondary hover:text-on-secondary transition-colors font-body-medium text-body-medium font-semibold shadow-sm" type="button"><Icon n="turn_sharp_right" c="text-[18px]" /><span>Navigation</span></button>
          <button className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-surface-container-high text-on-surface hover:bg-surface-dim transition-colors font-body-medium text-body-medium font-semibold shadow-sm" type="button"><Icon n="call" c="text-[18px]" /><span>Radio Comms</span></button>
          <button onClick={open} className="col-span-2 flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-primary text-on-primary hover:bg-primary-container active:scale-[0.99] transition-all font-title-sm text-title-sm font-semibold shadow-sm" type="button"><Icon n="folder_open" c="text-[20px]" /><span>Open Full Case Dossier</span><Icon n="arrow_forward" c="text-[18px]" /></button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------- DOSSIER ------------------------------- */
function Dossier() {
  const [cur, setCur] = useState(4);
  const Card = ({ children, className = "p-space-md" }) => <section className="mb-space-md"><div className={`bg-surface-bright rounded-xl shadow-sm ${className}`}>{children}</div></section>;
  const dep = [["group", "bg-surface-container-high text-primary", "Field Unit 04", "Arjun Mukherjee & Tapan Ghosh", "call"], ["emergency", "bg-secondary-container text-secondary", "Ambulance 02 (AMB-02)", "Trauma Splint Kit • En Route", "eta"], ["local_hospital", "bg-surface-container-high text-on-surface-variant", "WBUAFS Belgachia Veterinary Hospital", "Apex Minor OT 1 Pre-Alerted", null, "text-primary"], ["home_work", "bg-surface-container-high text-on-surface-variant", "PashuSahay Central Shelter Bidhannagar", "Isolation Bay 04 Reserved"]];
  return (
    <div className="flex flex-col w-full pb-36">
      <section className="mt-space-md mb-space-md"><div className="bg-surface-bright rounded-xl p-space-md shadow-sm">
        <div className="flex items-center justify-between gap-space-sm mb-space-sm"><span className="bg-error-container text-on-error-container font-label-sm text-label-sm px-2.5 py-1 rounded-md tracking-wider font-semibold">🔴 CRITICAL TRIAGE • LEVEL 2 DISTRICT OVERSIGHT</span><span className="bg-surface-container-high text-on-surface-variant font-label-sm text-label-sm px-2 py-0.5 rounded">Sec. 38 PCA Act 1960</span></div>
        <h2 className="font-headline text-headline text-on-surface mb-space-xs leading-snug">Bilateral Tibial Fracture & Hemorrhagic Shock</h2>
        <div className="flex flex-wrap items-center gap-y-1 gap-x-2 text-on-surface-variant font-body text-body mb-space-md"><span className="font-body-medium text-primary">Canine</span><span>•</span><span>Community Indie Stray</span><span>•</span><span>Male, Adult</span><span>•</span><span>~18 kg</span><span>•</span><span className="text-tertiary font-body-medium">Unchipped / No Tag</span></div>
        <div className="bg-surface-container-low rounded-lg p-space-sm flex items-center justify-between"><div className="flex items-start gap-space-xs min-w-0 pr-space-xs"><Icon n="location_on" c="text-[20px] text-primary flex-shrink-0 mt-0.5" /><div className="min-w-0"><p className="font-body-medium text-on-surface truncate">Shyambazar 5-Point Metro Gate 3</p><p className="font-label-sm text-label-sm text-on-surface-variant font-mono">22.6028° N, 88.3719° E</p></div></div><button className="bg-secondary-container text-on-secondary-container px-3 py-1.5 rounded-md font-label text-label hover:bg-secondary hover:text-on-secondary transition-colors flex-shrink-0 flex items-center gap-1" type="button"><span>Map</span><Icon n="open_in_new" c="text-[16px]" /></button></div>
      </div></section>

      <section className="mb-space-md"><div className="bg-surface-bright rounded-xl overflow-hidden shadow-sm">
        <div className="relative w-full aspect-[4/3] bg-surface-container">
          <img className="w-full h-full object-cover" alt="Veterinary rescue workers bandaging an injured dog" src={IMG.det} />
          <div className="absolute top-2 left-2 right-2 flex items-center justify-between pointer-events-none"><div className="bg-primary/90 text-on-primary backdrop-blur-md px-2.5 py-1 rounded-md flex items-center gap-1.5 shadow-sm"><Icon n="verified" c="text-[16px] text-primary-fixed" /><span className="font-label-sm text-label-sm tracking-wider uppercase font-semibold">EXIF Verified</span></div><div className="bg-inverse-surface/80 text-inverse-on-surface backdrop-blur-md px-2 py-0.5 rounded font-mono font-label-sm text-label-sm">11:58 AM IST</div></div>
          <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-on-surface/90 via-on-surface/40 to-transparent p-space-sm pt-space-lg text-inverse-on-surface"><p className="font-label-sm text-label-sm font-mono opacity-90 truncate">Geo-tag locked • 22.6028° N, 88.3719° E • Camera Body PS-CAM-09</p></div>
        </div>
        <div className="p-space-md">
          <div className="flex items-center justify-between mb-space-sm"><span className="font-title-sm text-on-surface flex items-center gap-1.5"><Icon n="monitor_heart" c="text-[20px] text-error" />Real-Time Clinical Vitals</span><span className="font-label-sm text-label-sm bg-surface-container-high text-on-surface-variant px-2 py-0.5 rounded font-mono">STABILIZED</span></div>
          <div className="grid grid-cols-3 gap-space-xs mb-space-md">{vitals.map(([l, v, u, s, c]) => <div key={l} className="bg-surface-container-low p-space-sm rounded-lg flex flex-col"><span className="font-label-sm text-label-sm text-on-surface-variant uppercase">{l}</span><span className={`font-title text-title mt-0.5 font-bold ${c}`}>{v}<span className="font-label text-label font-normal text-on-surface-variant">{u}</span></span><span className={`font-label-sm text-label-sm mt-0.5 font-medium ${c}`}>{s}</span></div>)}</div>
          <div className="bg-secondary-container rounded-lg p-space-sm flex items-start gap-space-xs"><Icon n="clinical_notes" c="text-[20px] text-secondary flex-shrink-0 mt-0.5" /><div className="min-w-0 flex-1"><p className="font-label-sm text-label-sm uppercase font-semibold text-on-secondary-container">Attending Paravet Field Log</p><p className="font-body text-body text-on-secondary-container mt-0.5 leading-relaxed">Pressure bandage applied. Fluid resuscitation (500ml Ringer Lactate) initiated. Patient responsive to tactile stimuli.</p></div></div>
        </div>
      </div></section>

      <Card>
        <div className="flex items-center justify-between mb-space-sm"><div className="flex items-center gap-space-xs"><Icon n="gavel" c="text-tertiary text-[22px]" /><h3 className="font-title-sm text-on-surface">Statutory Authority Escalation</h3></div><span className="bg-surface-container-high text-on-surface font-label-sm text-label-sm px-2.5 py-1 rounded-md font-mono">L2 Active</span></div>
        <div className="bg-surface-container-low p-space-sm rounded-lg mb-space-md"><div className="flex items-center justify-between text-center">
          {[["check", "bg-primary text-on-primary", "Level 3", "Field Unit", "text-on-surface-variant", ""], ["verified_user", "bg-tertiary text-on-tertiary shadow-sm", "Level 2", "District Active", "text-tertiary font-semibold", ""], ["account_balance", "bg-surface-container-high text-on-surface-variant", "Level 1", "State Board", "text-on-surface-variant", "opacity-50"]].map(([ic, ib, a, b, bc, op], i) => (
            <div key={a} className="contents"><div className={`flex-1 flex flex-col items-center ${op}`}><div className={`w-7 h-7 rounded-full flex items-center justify-center mb-1 ${ib}`}><Icon n={ic} c="text-[16px]" /></div><span className={`font-label-sm text-label-sm text-on-surface ${i === 1 ? "font-bold" : "font-medium"}`}>{a}</span><span className={`font-label-sm text-label-sm scale-90 ${bc}`}>{b}</span></div>{i < 2 && <div className={`h-0.5 flex-1 ${i === 0 ? "bg-primary" : "bg-outline"}`} />}</div>
          ))}
        </div></div>
        <div className="space-y-space-xs text-on-surface-variant font-body text-body">
          <div className="flex items-start gap-space-xs"><Icon n="shield_lock" c="text-[18px] text-tertiary mt-0.5 flex-shrink-0" /><p className="leading-snug"><strong className="font-body-medium text-on-surface">Statutory Reason:</strong> Section 11 PCA Act Cruelty Enforcement & Cross-District Transit Clearance.</p></div>
          <div className="flex items-start gap-space-xs"><Icon n="task_alt" c="text-[18px] text-primary mt-0.5 flex-shrink-0" /><p className="leading-snug"><strong className="font-body-medium text-on-surface">Status:</strong> District Authority Authorized • Forwarded to State Animal Welfare Board.</p></div>
        </div>
      </Card>

      <Card>
        <h3 className="font-title-sm text-on-surface mb-space-sm flex items-center gap-1.5"><Icon n="hub" c="text-secondary text-[20px]" />Inter-Agency Deployment</h3>
        <div className="space-y-space-sm">
          {dep.map(([ic, ib, t, s, act, sc]) => (
            <div key={t} className="bg-surface-container-low p-space-sm rounded-lg flex items-center justify-between gap-space-sm">
              <div className="flex items-center gap-space-sm min-w-0"><div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${ib}`}><Icon n={ic} c="text-[20px]" /></div><div className="min-w-0"><p className="font-body-medium text-on-surface truncate">{t}</p><p className={`font-label-sm text-label-sm truncate ${sc || "text-on-surface-variant"} ${sc ? "font-medium" : ""}`}>{s}</p></div></div>
              {act === "call" && <button aria-label="Call Field Squad" className="bg-surface-bright text-primary p-2 rounded-lg hover:bg-surface-container-high transition-colors flex items-center gap-1 flex-shrink-0 shadow-sm" type="button"><Icon n="phone" c="text-[18px]" /><span className="font-label text-label">Call</span></button>}
              {act === "eta" && <span className="bg-error-container text-on-error-container px-2 py-0.5 rounded font-label-sm text-label-sm font-semibold flex-shrink-0">ETA 4m</span>}
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <div className="flex items-center justify-between mb-space-md"><h3 className="font-title-sm text-on-surface flex items-center gap-1.5"><Icon n="timeline" c="text-primary text-[20px]" />Statutory Action Timeline</h3><span className="font-label-sm text-label-sm text-primary font-semibold bg-surface-container-high px-2 py-0.5 rounded">Stage {cur + 1} of 9</span></div>
        <div className="relative pl-6 space-y-space-md before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-surface-dim">
          {stages.map(([t, sub, time, subc], i) => {
            const st = i < cur ? "done" : i === cur ? "now" : "todo";
            return (
              <div key={t} className={`relative flex items-start justify-between gap-space-sm ${st === "now" ? "bg-surface-container-low p-space-sm rounded-lg -ml-space-sm" : ""} ${st === "todo" ? (i > 7 ? "opacity-40" : "opacity-60") : ""}`}>
                <div className={`absolute w-4 h-4 rounded-full flex items-center justify-center ${st === "now" ? "-left-[11px] top-3 bg-primary ring-4 ring-primary/20 text-on-primary animate-pulse" : `-left-[19px] top-1 ${st === "done" ? "bg-primary text-on-primary" : "bg-surface-container-high text-on-surface-variant"}`}`}>
                  {st === "done" ? <Icon n="check" c="text-[11px]" /> : <span className={`w-1.5 h-1.5 rounded-full ${st === "now" ? "bg-on-primary" : "bg-on-surface-variant"}`} />}
                </div>
                <div className={`min-w-0 flex-1 ${st === "now" ? "pl-1" : ""}`}>
                  <div className="flex items-center gap-1.5"><p className={`font-body-medium ${st === "now" ? "text-primary font-bold" : "text-on-surface"}`}>{t}</p>{st === "now" && <span className="bg-primary text-on-primary font-label-sm text-label-sm px-1.5 rounded uppercase">Active</span>}</div>
                  <p className={`font-label-sm text-label-sm ${subc || "text-on-surface-variant"} ${st === "now" ? "mt-0.5" : ""}`}>{sub}</p>
                </div>
                <span className={`font-label-sm text-label-sm ${st === "now" ? "text-primary font-mono font-bold" : st === "done" ? "text-on-surface-variant font-mono" : "text-on-surface-variant"}`}>{st === "todo" ? (i === 8 ? "Pending" : "Queued") : time || "Done"}</span>
              </div>
            );
          })}
        </div>
      </Card>

      <div className={`${FIX} bottom-0 z-40 bg-surface-bright/95 backdrop-blur-md px-space-md py-space-sm shadow-[0_-4px_16px_rgba(0,0,0,0.06)] pb-safe`}>
        <div className="flex flex-col gap-space-xs">
          <div className="grid grid-cols-2 gap-space-xs">
            <button className="bg-surface-container-low text-on-surface hover:bg-surface-container-high py-2.5 px-3 rounded-lg font-label text-label flex items-center justify-center gap-1.5 transition-colors" type="button"><Icon n="group_add" c="text-[18px]" /><span>Assign Squad</span></button>
            <button className="bg-tertiary-fixed-dim text-on-tertiary-fixed py-2.5 px-3 rounded-lg font-label text-label font-semibold flex items-center justify-center gap-1.5 hover:bg-tertiary hover:text-on-tertiary transition-colors" type="button"><Icon n="arrow_upward" c="text-[18px]" /><span>Escalate to State</span></button>
          </div>
          <button onClick={() => setCur((c) => Math.min(8, c + 1))} disabled={cur === 8} className="w-full bg-primary text-on-primary hover:bg-on-primary-fixed-variant disabled:opacity-70 py-3 px-4 rounded-lg font-title-sm text-title-sm flex items-center justify-center gap-2 shadow-sm transition-colors" type="button">
            <span>{cur === 8 ? "Final Stage • Awaiting Sign-Off" : `Complete Stage 0${cur + 1} & ${cur === 4 ? "Transit" : "Advance"}`}</span><Icon n="arrow_forward" c="text-[20px]" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ OPERATIONS ------------------------------ */
const opsFleet = [
  { id: "AMB-02", type: "Ambulance 02", team: "Field Unit 04 • Arjun M.", status: "En route", eta: "4 min", caseId: "#01482", loc: "Shyambazar 5-Point, Ward 12", icon: "ambulance" },
  { id: "HV-01", type: "Hydraulic Van 01", team: "Heavy Bovine Squad", status: "On site", eta: "On location", caseId: "#01479", loc: "VIP Road Flyover Incline", icon: "rv_hookup" },
  { id: "BIKE-02", type: "Bike Squad 02", team: "Paravet Priya M.", status: "In transit", eta: "9 min", caseId: "#01488", loc: "Rajarhat Main Road", icon: "two_wheeler" },
  { id: "AMB-05", type: "Ambulance 05", team: "Field Unit 09 • Standby", status: "Available", eta: "Base • Ward 08", caseId: "—", loc: "Belgachia Depot", icon: "ambulance" },
];
const approvalSeed = [
  { title: "Priority transit warrant", sub: "CASE-2026-01479 • VIP Road", meta: "District sign-off required", tone: "text-error" },
  { title: "LSD buffer zone extension", sub: "Eastern Kolkata • Ward 12–18", meta: "State board review", tone: "text-tertiary" },
  { title: "Night shelter intake variance", sub: "Bidhannagar • 312/400 capacity", meta: "Capacity exception", tone: "text-secondary" },
];

function MobileSheet({ title, subtitle, onClose, children }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-[430px] rounded-t-2xl bg-surface-bright shadow-xl max-h-[86vh] overflow-y-auto pb-safe" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-start justify-between gap-2 bg-surface-bright px-space-md pt-space-sm pb-2 border-b border-surface-container-high">
          <div className="min-w-0">
            <h3 className="font-title text-title text-on-surface font-semibold">{title}</h3>
            {subtitle && <p className="font-label-sm text-label-sm text-on-surface-variant mt-0.5">{subtitle}</p>}
          </div>
          <button aria-label="Close panel" onClick={onClose} className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface flex-shrink-0" type="button"><Icon n="close" c="text-[18px]" /></button>
        </div>
        <div className="p-space-md">{children}</div>
      </div>
    </div>
  );
}

function StatusPill({ status }) {
  const cls = status === "Available"
    ? "bg-surface-container-high text-on-surface"
    : status === "On site"
      ? "bg-secondary-container text-on-secondary-container"
      : status === "Dispatched" || status === "En route"
        ? "bg-error-container text-on-error-container"
        : "bg-tertiary-fixed text-on-tertiary-fixed";
  return <span className={`px-2 py-0.5 rounded-full font-label-sm text-label-sm font-bold whitespace-nowrap ${cls}`}>{status}</span>;
}

function Operations({ notify }) {
  const [tab, setTab] = useState("fleet");
  const [units, setUnits] = useState(opsFleet);
  const [requests, setRequests] = useState(approvalSeed);
  const [sheet, setSheet] = useState(null);
  const [form, setForm] = useState({ unit: "AMB-05", caseId: "CASE-2026-01495", priority: "HIGH" });

  const deployed = units.filter((u) => u.status !== "Available").length;
  const available = units.length - deployed;

  const confirmDispatch = () => {
    setUnits((prev) => prev.map((u) => u.id === form.unit
      ? { ...u, status: "Dispatched", eta: `6 min • ${form.priority}`, caseId: `#${form.caseId.replace(/\D/g, "").slice(-5)}`, loc: "Baghbazar Circular Rail, Ward 07" }
      : u));
    setSheet(null);
    notify(`${form.unit} dispatched to ${form.caseId}`);
  };
  const decide = (index, approved) => {
    const item = requests[index];
    setRequests((prev) => prev.filter((_, i) => i !== index));
    notify(approved ? `Approved: ${item.title}` : `${item.title} moved to review`);
  };

  return (
    <div className="flex flex-col w-full gap-space-md">
      <section className="bg-surface-bright rounded-xl shadow-sm overflow-hidden">
        <div className="p-space-sm bg-primary text-on-primary flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center flex-shrink-0"><Icon n="local_shipping" c="text-[20px]" /></div>
            <div className="min-w-0"><h2 className="font-title-sm text-title-sm font-semibold leading-tight">Operations Control</h2><p className="font-label-sm text-label-sm text-primary-fixed truncate">District dispatch • live board</p></div>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-white/15 font-label-sm text-label-sm font-bold flex-shrink-0">L2 ACTIVE</span>
        </div>
        <div className="grid grid-cols-3 divide-x divide-surface-container-high">
          {[["Field Units", `${deployed}/${units.length}`, "Deployed"], ["Standby", String(available), "Ready to roll"], ["Approvals", String(requests.length), "Awaiting action"]].map(([l, v, s]) => (
            <div key={l} className="p-2.5 flex flex-col items-center text-center gap-0.5">
              <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wide">{l}</span>
              <span className="font-title text-title text-on-surface font-bold leading-none">{v}</span>
              <span className="font-label-sm text-[10px] text-on-surface-variant truncate w-full">{s}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-1 p-1 bg-surface-container-low rounded-lg" role="tablist" aria-label="Operations sections">
        {[["fleet", "Fleet & Dispatch", "local_shipping"], ["approvals", "Approvals", "fact_check"]].map(([k, l, ic]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} type="button" className={`py-2 rounded-md flex items-center justify-center gap-1.5 font-label text-label transition-all ${tab === k ? "bg-primary text-on-primary shadow-sm font-semibold" : "text-on-surface-variant hover:bg-surface-bright"}`}>
            <Icon n={ic} c="text-[16px]" /><span>{l}</span>
          </button>
        ))}
      </div>

      <button onClick={() => setSheet("dispatch")} type="button" className="w-full py-3 rounded-lg bg-primary text-on-primary shadow-sm flex items-center justify-center gap-2 font-title-sm text-title-sm font-semibold active:scale-[0.99] transition-all">
        <Icon n="add_circle" c="text-[19px]" /><span>New Dispatch Order</span>
      </button>

      {tab === "fleet" ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between px-1"><h3 className="font-title-sm text-on-surface font-bold uppercase tracking-wide text-xs">Live Unit Board</h3><span className="font-label-sm text-label-sm text-on-surface-variant">Local refresh 15s</span></div>
          {units.map((u) => (
            <article key={u.id} className="bg-surface-bright rounded-lg shadow-sm p-space-sm flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-surface-container-low text-primary flex items-center justify-center flex-shrink-0"><Icon n={u.icon} c="text-[19px]" /></div>
                  <div className="min-w-0"><p className="font-body-medium text-body-medium text-on-surface font-semibold truncate">{u.type}</p><p className="font-label-sm text-label-sm text-on-surface-variant truncate">{u.id} • {u.team}</p></div>
                </div>
                <StatusPill status={u.status} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-surface-container-low rounded p-2"><span className="font-label-sm text-[10px] text-on-surface-variant uppercase tracking-wide">Assigned case</span><p className="font-label text-label text-on-surface font-semibold truncate">{u.caseId}</p></div>
                <div className="bg-surface-container-low rounded p-2"><span className="font-label-sm text-[10px] text-on-surface-variant uppercase tracking-wide">ETA / status</span><p className="font-label text-label text-primary font-semibold truncate">{u.eta}</p></div>
              </div>
              <div className="flex items-center gap-1 text-on-surface-variant"><Icon n="location_on" c="text-[15px] text-error flex-shrink-0" /><span className="font-label-sm text-label-sm truncate">{u.loc}</span></div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button onClick={() => notify(`Tracking ${u.id} on the live grid`)} type="button" className="py-2 rounded-lg bg-secondary-container text-on-secondary-container font-label text-label font-semibold flex items-center justify-center gap-1.5"><Icon n="my_location" c="text-[16px]" /><span>Track unit</span></button>
                <button onClick={() => notify(`Radio channel opened for ${u.id}`)} type="button" className="py-2 rounded-lg bg-surface-container-high text-on-surface font-label text-label font-semibold flex items-center justify-center gap-1.5"><Icon n="call" c="text-[16px]" /><span>Radio</span></button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between px-1"><h3 className="font-title-sm text-on-surface font-bold uppercase tracking-wide text-xs">Pending Approvals</h3><span className="font-label-sm text-label-sm text-on-surface-variant">Sec. 11 / L2</span></div>
          {requests.map((r, i) => (
            <article key={r.title} className="bg-surface-bright rounded-lg shadow-sm p-space-sm flex flex-col gap-2">
              <div className="flex items-start gap-2"><div className="w-8 h-8 rounded-lg bg-surface-container-low flex items-center justify-center flex-shrink-0"><Icon n="gavel" c={`text-[18px] ${r.tone}`} /></div><div className="min-w-0"><p className="font-body-medium text-body-medium text-on-surface font-semibold leading-tight">{r.title}</p><p className="font-label-sm text-label-sm text-on-surface-variant truncate">{r.sub}</p></div></div>
              <p className="font-label-sm text-label-sm text-secondary font-medium">{r.meta}</p>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => decide(i, true)} type="button" className="py-2 rounded-lg bg-primary text-on-primary font-label text-label font-semibold flex items-center justify-center gap-1.5"><Icon n="check" c="text-[16px]" /><span>Approve</span></button>
                <button onClick={() => decide(i, false)} type="button" className="py-2 rounded-lg bg-surface-container-high text-on-surface font-label text-label font-semibold flex items-center justify-center gap-1.5"><Icon n="schedule" c="text-[16px]" /><span>Hold</span></button>
              </div>
            </article>
          ))}
          {!requests.length && <div className="bg-surface-bright rounded-lg p-8 text-center shadow-sm"><Icon n="task_alt" c="text-primary text-[32px]" /><p className="font-body text-body text-on-surface font-semibold mt-2">All caught up</p><p className="font-label-sm text-label-sm text-on-surface-variant mt-1">No approvals are waiting on this device.</p></div>}
        </div>
      )}

      {sheet === "dispatch" && (
        <MobileSheet title="New Dispatch Order" subtitle="Assign an available unit to an active case" onClose={() => setSheet(null)}>
          <div className="flex flex-col gap-3">
            <label className="block"><span className="font-label-sm text-label-sm text-on-surface-variant font-semibold uppercase tracking-wide">UNIT</span>
              <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="mt-1 w-full p-2.5 bg-surface-container-low rounded-lg font-body text-body text-on-surface">
                {units.map((u) => <option key={u.id} value={u.id}>{u.id} • {u.type}</option>)}
              </select>
            </label>
            <label className="block"><span className="font-label-sm text-label-sm text-on-surface-variant font-semibold uppercase tracking-wide">CASE ID</span>
              <input value={form.caseId} onChange={(e) => setForm({ ...form, caseId: e.target.value })} className="mt-1 w-full p-2.5 bg-surface-container-low rounded-lg font-body text-body text-on-surface" placeholder="CASE-2026-01495" />
            </label>
            <div><span className="font-label-sm text-label-sm text-on-surface-variant font-semibold uppercase tracking-wide">PRIORITY</span>
              <div className="grid grid-cols-3 gap-2 mt-1">{["HIGH", "CRITICAL", "ROUTINE"].map((p) => <button key={p} onClick={() => setForm({ ...form, priority: p })} type="button" className={`py-2 rounded-lg font-label-sm text-label-sm font-bold ${form.priority === p ? "bg-error-container text-on-error-container" : "bg-surface-container-high text-on-surface"}`}>{p}</button>)}</div>
            </div>
            <button onClick={confirmDispatch} type="button" className="w-full py-3 rounded-lg bg-primary text-on-primary font-title-sm text-title-sm font-semibold flex items-center justify-center gap-2 mt-1"><Icon n="send" c="text-[18px]" /><span>Confirm & Notify Unit</span></button>
          </div>
        </MobileSheet>
      )}
    </div>
  );
}

/* --------------------------------- MORE --------------------------------- */
function ToggleRow({ icon, title, sub, on, onClick }) {
  return (
    <button onClick={onClick} type="button" className="w-full flex items-center justify-between gap-2 py-2 text-left">
      <div className="flex items-center gap-2 min-w-0"><Icon n={icon} c="text-primary text-[19px] flex-shrink-0" /><div className="min-w-0"><p className="font-body-medium text-body-medium text-on-surface font-semibold truncate">{title}</p><p className="font-label-sm text-label-sm text-on-surface-variant truncate">{sub}</p></div></div>
      <span className={`relative w-10 h-6 rounded-full transition-colors flex-shrink-0 ${on ? "bg-primary" : "bg-surface-container-highest"}`}><span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-all ${on ? "left-[18px]" : "left-0.5"}`} /></span>
    </button>
  );
}

function More({ notify, focus }) {
  const [sheet, setSheet] = useState(focus || null);
  const [prefs, setPrefs] = useState(() => {
    const defaults = { live: true, sound: true, auto: true };
    try { return { ...defaults, ...JSON.parse(localStorage.getItem("gov.mobilePrefs") || "{}") }; } catch (e) { return defaults; }
  });
  useEffect(() => { if (focus) setSheet(focus); }, [focus]);
  useEffect(() => { try { localStorage.setItem("gov.mobilePrefs", JSON.stringify(prefs)); } catch (e) {} }, [prefs]);

  const flip = (k) => setPrefs((p) => ({ ...p, [k]: !p[k] }));
  const signOut = () => {
    void endSession(window.location.origin + window.location.pathname);
  };
  const desktopView = () => {
    const url = new URL(window.location.href);
    url.hash = "government?view=desktop";
    window.location.href = url.toString();
  };
  const links = [
    ["description", "Advisory Center", "Broadcasts & notices", "advisories"],
    ["summarize", "Audit & Reports", "Statutory exports", "reports"],
    ["gavel", "Gazette Register", "Handover records", "gazette"],
    ["settings", "Preferences", "Alerts, sync & display", "settings"],
    ["help", "Help & SOPs", "Field protocols", "help"],
    ["language", "Language", "22 official languages", "language"],
    ["desktop_windows", "Desktop View", "Full command console", "desktop"],
    ["logout", "Sign Out", "End this session", "signout"],
  ];
  const openLink = (key) => {
    if (key === "signout") return signOut();
    if (key === "desktop") return desktopView();
    setSheet(key);
  };

  const renderSheet = () => {
    if (sheet === "advisories") return (
      <div className="flex flex-col gap-2">
        {[["critical", "LSD movement advisory", "Eastern Kolkata • 3 km buffer active", "bg-error-container text-on-error-container"], ["secondary", "Rabies vaccination camp", "Ward 07 • 11:00 AM–3:00 AM", "bg-secondary-container text-on-secondary-container"], ["primary", "Monsoon trauma protocol", "All field units • updated today", "bg-surface-container-high text-on-surface"]].map(([ic, t, s, c]) => (
          <div key={t} className="bg-surface-bright rounded-lg p-space-sm flex items-center justify-between gap-2 border border-surface-container-high"><div className="flex items-center gap-2 min-w-0"><div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${c}`}><Icon n="campaign" c="text-[18px]" /></div><div className="min-w-0"><p className="font-body-medium text-body-medium text-on-surface font-semibold truncate">{t}</p><p className="font-label-sm text-label-sm text-on-surface-variant truncate">{s}</p></div></div><button onClick={() => notify(`${t} marked as read`)} type="button" className="px-2 py-1 rounded bg-primary text-on-primary font-label-sm text-label-sm font-semibold flex-shrink-0">Read</button></div>
        ))}
      </div>
    );
    if (sheet === "reports") return (
      <div className="flex flex-col gap-2">
        {[["Incident ledger", "incident-ledger.csv"], ["Dispatch audit", "dispatch-audit.csv"], ["Shelter occupancy", "shelter-occupancy.csv"]].map(([t, f]) => (
          <div key={f} className="bg-surface-bright rounded-lg p-space-sm flex items-center justify-between gap-2 border border-surface-container-high"><div className="flex items-center gap-2 min-w-0"><Icon n="description" c="text-primary text-[20px]" /><div className="min-w-0"><p className="font-body-medium text-body-medium text-on-surface font-semibold truncate">{t}</p><p className="font-label-sm text-label-sm text-on-surface-variant">CSV • generated on device</p></div></div><button onClick={() => { downloadGovFile(f, `${t}\nCase,Status,Zone\n01482,Dispatched,Ward 12\n01479,On site,VIP Road\n`, "text/csv;charset=utf-8;"); notify(`${t} downloaded`); }} type="button" className="px-2 py-1 rounded bg-primary text-on-primary font-label-sm text-label-sm font-semibold flex-shrink-0">Download</button></div>
        ))}
      </div>
    );
    if (sheet === "gazette") return (
      <div className="flex flex-col gap-3">
        <div className="bg-surface-container-low rounded-lg p-space-sm"><p className="font-body-medium text-body-medium text-on-surface font-semibold">Gazette Handover Register</p><p className="font-label-sm text-label-sm text-on-surface-variant mt-1">Statutory transfer record for CASE-2026-01482 → WBUAFS Belgachia.</p></div>
        <button onClick={() => { downloadGovPdf("gazette-handover.pdf", "PashuSahay Gazette Handover", ["CASE-2026-01482", "Canine (Indie Dog)", "Shyambazar 5-Point, Ward 12", "Received: WBUAFS Belgachia Apex OT", "District Authority • Kolkata"]); notify("Gazette handover PDF downloaded"); }} type="button" className="w-full py-3 rounded-lg bg-primary text-on-primary font-title-sm text-title-sm font-semibold flex items-center justify-center gap-2"><Icon n="picture_as_pdf" c="text-[18px]" /><span>Download Handover PDF</span></button>
      </div>
    );
    if (sheet === "settings") return (
      <div className="flex flex-col gap-1 divide-y divide-surface-container-high">
        <ToggleRow icon="my_location" title="Live location sharing" sub="Share field position with control room" on={prefs.live} onClick={() => flip("live")} />
        <ToggleRow icon="volume_up" title="Critical alert sounds" sub="Play tone for SOS and escalations" on={prefs.sound} onClick={() => flip("sound")} />
        <ToggleRow icon="sync" title="Auto-save local actions" sub="Save queued updates to local storage" on={prefs.auto} onClick={() => flip("auto")} />
        <button onClick={() => { setPrefs({ live: true, sound: true, auto: true }); notify("Preferences reset"); }} type="button" className="mt-3 w-full py-2.5 rounded-lg bg-surface-container-high text-on-surface font-label text-label font-semibold">Reset to defaults</button>
      </div>
    );
    if (sheet === "help") return (
      <div className="flex flex-col gap-2">
        {[["How do I dispatch a unit?", "Open Operations → New Dispatch Order, choose a standby unit and confirm."], ["Where are approvals handled?", "Operations → Approvals. Sec. 11 and transit warrants are listed there."], ["How do I export a statutory record?", "More → Audit & Reports or Gazette Register."]].map(([q, a]) => (
          <details key={q} className="bg-surface-bright rounded-lg p-space-sm border border-surface-container-high"><summary className="font-body-medium text-body-medium text-on-surface font-semibold cursor-pointer">{q}</summary><p className="font-label-sm text-label-sm text-on-surface-variant mt-2 leading-relaxed">{a}</p></details>
        ))}
      </div>
    );
    if (sheet === "language") return <LanguageSelector variant="full-grid" />;
    if (sheet === "profile") return (
      <div className="flex flex-col gap-2 text-left">
        {[["badge", "Designation", "District Authority • Level 2 Oversight"], ["location_on", "Jurisdiction", "Kolkata District, West Bengal"], ["verified_user", "Clearance", "Sec. 11 PCA Act • Active"], ["shield", "Session", "Control room device • Verified"]].map(([ic, l, v]) => <div key={l} className="flex items-center gap-2 bg-surface-container-low rounded-lg p-2.5"><Icon n={ic} c="text-primary text-[18px]" /><div><p className="font-label-sm text-label-sm text-on-surface-variant uppercase">{l}</p><p className="font-body-medium text-body-medium text-on-surface font-semibold">{v}</p></div></div>)}
      </div>
    );
    return null;
  };

  return (
    <div className="flex flex-col w-full gap-space-md">
      <section className="bg-surface-bright rounded-xl shadow-sm p-space-md flex items-center gap-3">
        <div className="w-12 h-12 rounded-full bg-primary text-on-primary flex items-center justify-center font-title text-title font-bold flex-shrink-0">DA</div>
        <div className="min-w-0 flex-1"><p className="font-title-sm text-title-sm text-on-surface font-semibold">District Authority</p><p className="font-label-sm text-label-sm text-on-surface-variant truncate">Kolkata District • Level 2 Oversight</p><span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm font-semibold"><span className="w-1.5 h-1.5 rounded-full bg-primary" />Verified session</span></div>
        <button onClick={() => setSheet("profile")} aria-label="View official profile" type="button" className="w-9 h-9 rounded-lg bg-surface-container-low text-primary flex items-center justify-center flex-shrink-0"><Icon n="chevron_right" c="text-[20px]" /></button>
      </section>

      <section className="bg-surface-bright rounded-xl shadow-sm overflow-hidden">
        <div className="px-space-sm py-2 bg-surface-container-high flex items-center justify-between"><h2 className="font-title-sm text-on-surface font-bold uppercase tracking-wide text-xs">Quick Access</h2><Icon n="apps" c="text-primary text-[18px]" /></div>
        <div className="grid grid-cols-2 gap-px bg-surface-container-high">
          {links.map(([ic, l, s, k]) => (
            <button key={k} onClick={() => openLink(k)} type="button" className="bg-surface-bright p-3 flex flex-col items-start gap-1 text-left hover:bg-surface-container-low active:scale-[0.99] transition-all min-h-[86px]">
              <Icon n={ic} c={`text-[21px] ${k === "signout" ? "text-error" : "text-primary"}`} />
              <span className="font-body-medium text-body-medium text-on-surface font-semibold leading-tight">{l}</span>
              <span className="font-label-sm text-label-sm text-on-surface-variant leading-tight truncate w-full">{s}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="bg-surface-bright rounded-xl shadow-sm p-space-sm">
        <div className="flex items-center justify-between mb-1"><h2 className="font-title-sm text-on-surface font-bold uppercase tracking-wide text-xs">Operational Preferences</h2><Icon n="tune" c="text-primary text-[18px]" /></div>
        <div className="divide-y divide-surface-container-high">
          <ToggleRow icon="my_location" title="Live location sharing" sub="Share field position with control room" on={prefs.live} onClick={() => flip("live")} />
          <ToggleRow icon="volume_up" title="Critical alert sounds" sub="Play tone for SOS and escalations" on={prefs.sound} onClick={() => flip("sound")} />
          <ToggleRow icon="sync" title="Auto-save local actions" sub="Save queued updates to local storage" on={prefs.auto} onClick={() => flip("auto")} />
        </div>
      </section>

      <p className="text-center font-label-sm text-label-sm text-on-surface-variant pb-2">PashuSahay Gov • District Console v2.4</p>

      {sheet && <MobileSheet title={{ advisories: "Advisory Center", reports: "Audit & Reports", gazette: "Gazette Register", settings: "Preferences", help: "Help & SOPs", language: "Interface Language", profile: "Official Profile" }[sheet] || "More"} onClose={() => setSheet(null)}>{renderSheet()}</MobileSheet>}
    </div>
  );
}

/* --------------------------------- app --------------------------------- */
function GovernmentMobileApp() {
  const [screen, setScreen] = useState("home");
  const [from, setFrom] = useState("home");
  const [focus, setFocus] = useState(null);
  const [toast, setToast] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  // Loads the fonts and Material Symbols used by this view.
  useEffect(() => {
    const add = (href) => { if (!document.querySelector(`link[href="${href}"]`)) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; document.head.appendChild(l); } };
    add("https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap");
    add("https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200");
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), 2400);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setMenuOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const go = useCallback((s, topic) => { setScreen(s); setFocus(topic || null); window.scrollTo(0, 0); }, []);
  const nav = (s, topic) => { setMenuOpen(false); go(s, topic); };
  const notify = useCallback((message) => setToast(message), []);
  const open = () => { setFrom(screen); go("dossier"); };
  const stack = screen === "dossier";
  const signOut = () => {
    void endSession(window.location.origin + window.location.pathname);
  };
  const desktopView = () => {
    const url = new URL(window.location.href);
    url.hash = "government?view=desktop";
    window.location.href = url.toString();
  };
  const menuLinks = [
    ["person", "Official Profile", "profile"],
    ["settings", "Preferences", "settings"],
    ["help", "Help & SOPs", "help"],
    ["language", "Language", "language"],
    ["description", "Advisory Center", "advisories"],
    ["summarize", "Audit & Reports", "reports"],
    ["gavel", "Gazette Register", "gazette"],
  ];

  return (
    <div className="gov-mobile min-h-screen bg-stone-300">
      <style>{CSS}</style>
      <div className="relative w-full max-w-[430px] mx-auto min-h-screen bg-surface font-body text-body text-on-surface antialiased flex flex-col">
        <Header stack={stack} onBack={() => go(from)} onMenu={() => setMenuOpen(true)} onNotifications={() => go("ops")} onProfile={() => go("more")} />
        <main className={`flex-1 flex flex-col relative w-full pt-28 px-space-md bg-surface ${stack ? "pb-0" : "pb-24"}`}>
          {screen === "home" && <Home open={open} go={go} />}
          {screen === "cases" && <Cases open={open} />}
          {screen === "map" && <MapView open={open} />}
          {screen === "dossier" && <Dossier />}
          {screen === "ops" && <Operations notify={notify} />}
          {screen === "more" && <More notify={notify} focus={focus} />}
        </main>
        {toast && <div role="status" className={`${FIX} bottom-20 z-[80] w-max max-w-[88%] rounded-lg bg-inverse-surface px-4 py-2 text-center font-label text-label text-inverse-on-surface shadow-lg`}>{toast}</div>}
        {!stack && <BottomNav screen={screen} go={go} />}
        {menuOpen && !stack && (
          <div className={`${FIX} inset-y-0 z-[90] flex`} role="dialog" aria-label="Navigation menu">
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setMenuOpen(false)} />
            <aside className="relative z-10 w-[86%] max-w-[340px] h-full bg-surface-bright shadow-2xl flex flex-col" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-2 px-space-md pt-space-md pb-space-sm border-b border-surface-container-high">
                <div className="min-w-0">
                  <p className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">PashuSahay</p>
                  <h2 className="font-title text-title text-on-surface font-semibold">Govt Operations</h2>
                </div>
                <button aria-label="Close navigation menu" onClick={() => setMenuOpen(false)} className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-on-surface flex-shrink-0" type="button"><Icon n="close" c="text-[18px]" /></button>
              </div>
              <nav className="flex-1 overflow-y-auto px-space-md py-space-sm">
                <p className="font-label-sm text-label-sm text-on-surface-variant uppercase font-semibold tracking-wider mb-1">Workspaces</p>
                {tabs.map(([k, l, ic]) => (
                  <button key={k} onClick={() => nav(k)} className={`w-full flex items-center gap-3 rounded-lg px-3 py-3 text-left transition-colors ${screen === k ? "bg-primary-container text-on-primary-container" : "text-on-surface hover:bg-surface-container-low"}`} type="button">
                    <Icon n={ic} c="text-[20px]" />
                    <span className="font-title-sm text-title-sm font-semibold">{l}</span>
                    {screen === k && <span className="ml-auto w-2 h-2 rounded-full bg-primary" />}
                  </button>
                ))}
                <p className="font-label-sm text-label-sm text-on-surface-variant uppercase font-semibold tracking-wider mt-3 mb-1">Quick access</p>
                {menuLinks.map(([ic, l, key]) => (
                  <button key={key} onClick={() => nav("more", key)} className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-on-surface hover:bg-surface-container-low transition-colors" type="button">
                    <Icon n={ic} c="text-[19px]" />
                    <span className="font-body-medium text-body-medium">{l}</span>
                    <Icon n="chevron_right" c="text-[18px] ml-auto text-on-surface-variant" />
                  </button>
                ))}
              </nav>
              <div className="border-t border-surface-container-high p-space-md space-y-2">
                <button onClick={desktopView} className="w-full h-10 rounded-lg flex items-center gap-3 px-3 text-on-surface-variant hover:bg-surface-container-low transition-colors" type="button"><Icon n="desktop_windows" c="text-[18px]" /><span className="font-body-medium text-body-medium font-semibold">Desktop View</span></button>
                <button onClick={signOut} className="w-full h-10 rounded-lg flex items-center gap-3 px-3 text-error hover:bg-error-container transition-colors" type="button"><Icon n="logout" c="text-[19px]" /><span className="font-body-medium text-body-medium font-semibold">Sign Out</span></button>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}

return GovernmentMobileApp;
})();

/* =============================== ENTRY ================================ */
export default function Government() {
  const isMobile = useIsMobile();
  return isMobile ? <MobileGovernment /> : <DesktopGovernment />;
}
