import AnikethAIAssistant from '../../components/PashuSahayaAIAssistant';
import { useEffect, useMemo, useRef, useState } from "react";
import "./veterinary.css";
import "./ngo.css";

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
const DesktopNgo = (() => {

/* ------------------------------- helpers ------------------------------- */
const Icon = ({ n, c = "" }) => <span className={`material-symbols-outlined select-none ${c}`}>{n}</span>;

// Minimal, dependency-free PDF writer so the ledger's Download PDF button really downloads a dossier.
function downloadReportPdf(rep) {
  const esc = (v) => String(v ?? "").replace(/[\\()]/g, "\\$&").replace(/[^\x20-\x7E]/g, "?");
  const lines = [
    "PashuSahay - Official Rescue Action Record",
    `Report Docket    : ${rep.id}`,
    `Operation ID     : ${rep.op}`,
    `Animal Subject   : ${rep.sp}`,
    `Rescue Location  : ${rep.loc}`,
    `Final Status     : ${rep.disp}`,
    "",
    "Clinical Outcome & Disposition:",
    rep.outcome,
    "",
    "Generated from the PashuSahay NGO Rescue Operations Command.",
  ];
  let stream = "BT\n/F1 11 Tf\n50 790 Td\n17 TL\n";
  lines.forEach((line) => { stream += `(${esc(line)}) Tj T*\n`; });
  stream += "ET\n";

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((obj, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((off) => { pdf += `${String(off).padStart(10, "0")} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;

  const url = URL.createObjectURL(new Blob([pdf], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${rep.id}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const PRI_COLORS = {
  EMERGENCY: "bg-red-50 text-red-800 border border-red-300 font-bold",
  URGENT: "bg-amber-50 text-amber-900 border border-amber-300 font-bold",
  NORMAL: "bg-[#E8EFEA] text-[#14452F] border border-[#14452F]/20 font-semibold",
};

/* -------------------------------- Initial Data -------------------------------- */
const PRI_TABS = [
  { id: "all", label: "All", pri: null },
  { id: "emergency", label: "Emergency", pri: "EMERGENCY" },
  { id: "urgent", label: "Urgent", pri: "URGENT" },
  { id: "normal", label: "Normal", pri: "NORMAL" },
];

const LEDGER_PERIODS = [
  { id: "today", label: "Today" },
  { id: "7d", label: "7 Days" },
  { id: "30d", label: "30 Days" },
];

const INITIAL_INCOMING = [
  { id: "PS-2026-01495", ago: "6m ago", sp: "Canine", sub: "Puppy Litter (4)", cond: "Neonatal exposure, severe hypothermia risk", loc: "Baghbazar Circular Rail Platform", dist: "1.2 km", pri: "URGENT", status: "New", hot: false },
  { id: "PS-2026-01494", ago: "14m ago", sp: "Bovine", sub: "Working Bullock", cond: "Traffic collision, heavy front leg arterial laceration", loc: "VIP Rd, Kestopur Bridge Incline", dist: "4.6 km", pri: "EMERGENCY", status: "Under Review", hot: true },
  { id: "PS-2026-01492", ago: "22m ago", sp: "Feline", sub: "Domestic Cat", cond: "Trapped in open municipal storm shaft", loc: "CIT Road, Beleghata Ward 33", dist: "2.9 km", pri: "URGENT", status: "Assigned", hot: false },
  { id: "PS-2026-01489", ago: "35m ago", sp: "Avian", sub: "Rock Pigeon", cond: "Glass-coated manja wing entrapment in cable", loc: "Ultadanga Crossing Footbridge", dist: "1.5 km", pri: "NORMAL", status: "Under Review", hot: false },
  { id: "PS-2026-01486", ago: "50m ago", sp: "Canine", sub: "Indie Dog", cond: "Deep maggot wound right ear, highly lethargic", loc: "Dum Dum Park Ward 12", dist: "5.2 km", pri: "URGENT", status: "En Route", hot: false },
  { id: "PS-2026-01482", ago: "1h ago", sp: "Canine", sub: "Indie Male (~18kg)", cond: "Fractured left forelimb after road traffic impact", loc: "Shyambazar Metro Gate 3", dist: "0.8 km", pri: "EMERGENCY", status: "En Route", hot: true },
  { id: "PS-2026-01479", ago: "1h 12m ago", sp: "Bovine", sub: "Cow Downer", cond: "Downer cow unable to rise, suspected spinal trauma", loc: "Howrah Foreshore", dist: "6.1 km", pri: "URGENT", status: "Assigned", hot: false },
];

const INITIAL_TEAMS = [
  { name: "Arjun Mukherjee", role: "Lead Para-Vet", area: "Shyambazar 5-Point", status: "En Route", stCls: "bg-amber-50 text-amber-900 border border-amber-300 font-bold", veh: "AMB-03 (Trauma Alpha)", upd: "2m ago", lat: "22.6028° N", lng: "88.3719° E" },
  { name: "Rajesh Karmakar", role: "Restraint Specialist", area: "Kestopur Bridge", status: "At Location", stCls: "bg-blue-50 text-blue-900 border border-blue-300 font-bold", veh: "Van 01 (Heavy Hydraulic)", upd: "4m ago", lat: "22.5851° N", lng: "88.4052° E" },
  { name: "Priya Mondal", role: "Avian Specialist", area: "Salt Lake Base Depot", status: "Available", stCls: "bg-[#E8EFEA] text-[#14452F] border border-[#14452F]/30 font-bold", veh: "Bike 02 (Rapid Net Kit)", upd: "12m ago", lat: "22.5726° N", lng: "88.3639° E" },
  { name: "Subhashish Roy", role: "Bovine Crane Operator", area: "Rajarhat Depot", status: "Available", stCls: "bg-[#E8EFEA] text-[#14452F] border border-[#14452F]/30 font-bold", veh: "Hydraulic 01 (3-Ton Hoist)", upd: "18m ago", lat: "22.6210° N", lng: "88.4610° E" },
];

const DEFAULT_TIMELINE = [
  { title: "Citizen Report Received", time: "09:42 AM", note: "Geo-verified photo + GPS logged", done: true },
  { title: "Triage Reviewed", time: "09:47 AM", note: "Severity assessment approved by duty vet", done: true },
  { title: "Response Squad Dispatched", time: "09:51 AM", note: "Unit assigned and route confirmed", done: true },
  { title: "Animal Secured & Stabilised", time: "10:25 AM", note: "On-site stabilization in progress", active: true },
  { title: "Hospital Admission", time: "ETA 8m", note: "Referral bay pre-alerted" },
];

const INITIAL_RESCUES = [
  {
    id: "RO-2026-00482", sp: "Canine", loc: "Shyambazar 5-Point", stage: "Animal Secured & Dressing",
    status: "In Progress", stCls: "bg-amber-50 text-amber-900 border border-amber-300", el: "34m", hot: true,
    linkedCase: "PS-2026-01482", subject: "Canine (Indie Male, ~18kg)", spot: "Shyambazar Metro Gate 3",
    squad: "Field Unit 04 (Arjun M.)", vehicle: "AMB-03 (Trauma Kit Alpha)",
    hospital: "Belgachia Apex Veterinary Polyclinic", timeline: DEFAULT_TIMELINE,
  },
  {
    id: "RO-2026-00481", sp: "Bovine", loc: "Howrah Foreshore", stage: "Hydraulic Hoist Loading",
    status: "Dispatched", stCls: "bg-blue-50 text-blue-900 border border-blue-300", el: "20m", hot: false,
    linkedCase: "PS-2026-01479", subject: "Bovine (Downer Cow)", spot: "Howrah Foreshore Gate 2",
    squad: "Heavy Hydraulic Unit (Rajesh K.)", vehicle: "Van 01 (3-Ton Hoist)",
    hospital: "Salt Lake State Veterinary Polyclinic", timeline: DEFAULT_TIMELINE,
  },
  {
    id: "RO-2026-00478", sp: "Feline", loc: "Park Circus", stage: "Vet Transfer to ICU",
    status: "In Transit", stCls: "bg-amber-50 text-amber-900 border border-amber-300", el: "65m", hot: false,
    linkedCase: "PS-2026-01470", subject: "Feline (Domestic Cat)", spot: "Park Circus Crossing",
    squad: "Rapid Response Unit (Priya M.)", vehicle: "Bike 02 (Rapid Net Kit)",
    hospital: "Beleghata Municipal Animal Ward", timeline: DEFAULT_TIMELINE,
  },
  {
    id: "RO-2026-00475", sp: "Caprine", loc: "Rajarhat Expressway", stage: "Reunited with Guardian",
    status: "Completed", stCls: "bg-[#E8EFEA] text-[#14452F] border border-[#14452F]/30", el: "2h 5m", hot: false,
    linkedCase: "PS-2026-01460", subject: "Caprine (Goat)", spot: "Rajarhat Expressway",
    squad: "Bovine Crane Unit (Subhashish R.)", vehicle: "Hydraulic 01 (3-Ton Hoist)",
    hospital: "WBUAFS Belgachia State Vet Hospital", timeline: DEFAULT_TIMELINE,
  },
];

const VETS_LIST = [
  { name: "WBUAFS Belgachia State Vet Hospital", dist: "1.8 km", beds: "ICU & Surgery Ready", doc: "Dr. Amitava Roy", phone: "033-2556-3450", status: "Apex Trauma Bay Open" },
  { name: "Salt Lake State Veterinary Polyclinic", dist: "3.2 km", beds: "6 Kennels & 2 Large Stalls", doc: "Dr. Suniti Sen", phone: "033-2337-4102", status: "24x7 Emergency Active" },
  { name: "Beleghata Municipal Animal Ward", dist: "2.5 km", beds: "Wound Dressing & ABC", doc: "Paravet T. Roy", phone: "033-2370-0012", status: "Open till 20:00" },
];

const SHELTERS_LIST = [
  { name: "PashuSahay Central Holding Shelter", cap: "94 / 120 (78%)", pct: 78, bar: "bg-[#14452F]", sub: "26 slots available • 8 medical isolation units", phone: "033-2574-8890" },
  { name: "North Suburban Foster Gaushala", cap: "52 / 60 (86%)", pct: 86, bar: "bg-amber-600", sub: "8 slots available • 4 bovine quarantine stalls", phone: "033-2590-7711" },
  { name: "Avian Wildlife Recovery Aviary", cap: "18 / 35 (51%)", pct: 51, bar: "bg-blue-600", sub: "17 slots available • 3 manja-care cages", phone: "033-2335-5201" },
];

const FLEET_LIST = [
  { id: "AMB-03", type: "Trauma Canine Ambulance", loc: "Sector 2 • En Route (#PS-01482)", driver: "Tapan Pal", kit: "Trauma Kit Alpha (O2, Splints)", status: "On Mission", stCls: "bg-amber-50 text-amber-900 border border-amber-300" },
  { id: "AMB-01", type: "Rapid Animal Ambulance", loc: "Central Base Depot", driver: "Bikas Ghosh", kit: "Standard Resuscitation", status: "Ready", stCls: "bg-[#E8EFEA] text-[#14452F] border border-[#14452F]/30" },
  { id: "Van 01", type: "Heavy Hydraulic Crane Van", loc: "Kestopur Bridge Incline", driver: "Subhashish Roy", kit: "3-Ton Hydraulic Hoist & Sling", status: "At Location", stCls: "bg-blue-50 text-blue-900 border border-blue-300" },
  { id: "Bike 02", type: "Rapid Para-Vet First Aid", loc: "Salt Lake Base Depot", driver: "Priya Mondal", kit: "Netting & Anti-Venom Pack", status: "Ready", stCls: "bg-[#E8EFEA] text-[#14452F] border border-[#14452F]/30" },
];

const LEDGER_LIST = [
  { id: "REP-2026-0941", op: "RO-00475", sp: "Caprine (Goat)", loc: "Rajarhat Main Rd", outcome: "Superficial laceration cleansed & dressed; returned to verified guardian", disp: "Closed", dispCls: "bg-[#E8EFEA] text-[#14452F] border border-[#14452F]/30", daysAgo: 0 },
  { id: "REP-2026-0940", op: "RO-00470", sp: "Canine (Stray Indie)", loc: "Maniktala Crossing", outcome: "Fractured right carpals set in fiberglass cast; admitted to ward 4", disp: "Hospitalized", dispCls: "bg-blue-50 text-blue-900 border border-blue-300", daysAgo: 0 },
  { id: "REP-2026-0938", op: "RO-00468", sp: "Avian (Black Kite)", loc: "Sector V Tech Zone", outcome: "Nylon manja thread disentangled; electrolytes administered; transferred to aviary", disp: "Sheltered", dispCls: "bg-amber-50 text-amber-900 border border-amber-300", daysAgo: 3 },
];

/* -------------------------------- Main Component -------------------------------- */
function RescueOperationsDashboard() {
  const [activeNav, setActiveNav] = useState("dashboard");
  const [incomingTab, setIncomingTab] = useState("all");
  const [ledgerPeriod, setLedgerPeriod] = useState("today");
  const [incomingList, setIncomingList] = useState(INITIAL_INCOMING);
  const [teams, setTeams] = useState(INITIAL_TEAMS);
  const [rescues, setRescues] = useState(INITIAL_RESCUES);
  const [shelters, setShelters] = useState(SHELTERS_LIST);
  const [referrals, setReferrals] = useState([]);
  const [ledger, setLedger] = useState(LEDGER_LIST);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRescueId, setSelectedRescueId] = useState(INITIAL_RESCUES[0].id);
  const [currentTime, setCurrentTime] = useState(new Date());

  // Interactive Modals State
  const [dispatchModalCase, setDispatchModalCase] = useState(null);
  const [radioModalTeam, setRadioModalTeam] = useState(null);
  const [referralModalFacility, setReferralModalFacility] = useState(null);
  const [shelterModal, setShelterModal] = useState(null);
  const [toast, setToast] = useState(null);

  // Dispatch Form
  const [assignedTeamName, setAssignedTeamName] = useState("Arjun Mukherjee (Lead Para-Vet)");
  const [assignedVehicle, setAssignedVehicle] = useState("AMB-03 (Trauma Alpha)");
  const [assignedKit, setAssignedKit] = useState("Trauma Alpha + O2 Resuscitator");
  const [assignedHospital, setAssignedHospital] = useState("WBUAFS Belgachia Apex Veterinary Hospital");

  // Live IST Clock
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // A dangling search must never silently filter the dashboard summary table.
  useEffect(() => {
    if (activeNav !== "incoming") setSearchQuery("");
  }, [activeNav]);

  const toastTimerRef = useRef(null);
  useEffect(() => () => clearTimeout(toastTimerRef.current), []);

  const showToast = (message, tone = "info") => {
    setToast({ message: String(message || ""), tone });
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 4500);
  };

  const anyModalOpen = !!(dispatchModalCase || radioModalTeam || referralModalFacility || shelterModal);
  const closeAllModals = () => {
    setDispatchModalCase(null);
    setRadioModalTeam(null);
    setReferralModalFacility(null);
    setShelterModal(null);
  };

  useEffect(() => {
    if (!anyModalOpen) return undefined;
    const onKeyDown = (e) => { if (e.key === "Escape") closeAllModals(); };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [anyModalOpen]);

  useEffect(() => {
    if (anyModalOpen) document.querySelector('[role="dialog"]')?.focus();
  }, [anyModalOpen]);

  const backdropProps = {
    onClick: (e) => { if (e.target === e.currentTarget) closeAllModals(); },
  };

  // Counts are always derived from live state, never hard-coded into labels.
  const incomingCounts = useMemo(() => ({
    all: incomingList.length,
    emergency: incomingList.filter((c) => c.pri === "EMERGENCY").length,
    urgent: incomingList.filter((c) => c.pri === "URGENT").length,
    normal: incomingList.filter((c) => c.pri === "NORMAL").length,
    unassigned: incomingList.filter((c) => c.status !== "Dispatched").length,
  }), [incomingList]);
  const incomingTabs = PRI_TABS.map((t) => ({ ...t, label: `${t.label} (${incomingCounts[t.id]})` }));

  const ledgerCounts = useMemo(() => ({
    today: ledger.filter((r) => r.daysAgo === 0).length,
    "7d": ledger.filter((r) => r.daysAgo <= 7).length,
    "30d": ledger.length,
  }), [ledger]);
  const ledgerTabs = LEDGER_PERIODS.map((p) => ({ ...p, label: `${p.label} (${ledgerCounts[p.id]})` }));
  const filteredLedger = useMemo(() => ledger.filter((r) => {
    if (ledgerPeriod === "today") return r.daysAgo === 0;
    if (ledgerPeriod === "7d") return r.daysAgo <= 7;
    return true;
  }), [ledger, ledgerPeriod]);

  const metrics = useMemo(() => {
    const critical = incomingList.filter((c) => c.pri === "EMERGENCY" && c.status !== "Dispatched").length;
    const activeRescues = rescues.filter((r) => r.status !== "Completed").length;
    const inTransit = rescues.filter((r) => r.status === "Dispatched" || r.status === "In Transit").length;
    const readyTeams = teams.filter((t) => t.status === "Available").length;
    const readyVehicles = FLEET_LIST.filter((v) => v.status === "Ready").length;
    return [
      { label: "Incoming Cases", val: String(incomingCounts.unassigned).padStart(2, "0"), sub: `${incomingList.length} tickets on grid`, tag: critical ? `${critical} Critical Triage` : "No Critical Triage", tagCls: critical ? "bg-red-50 text-red-800 border border-red-200" : "bg-[#E8EFEA] text-[#14452F] border border-[#14452F]/20" },
      { label: "Active Rescues", val: String(activeRescues).padStart(2, "0"), sub: `${inTransit} in transit`, tag: "Live Missions", tagCls: "bg-blue-50 text-blue-800 border border-blue-200" },
      { label: "Field Teams Ready", val: String(readyTeams).padStart(2, "0"), sub: `${teams.length} responders on roster`, tag: `${teams.length - readyTeams} on live mission`, tagCls: "bg-[#E8EFEA] text-[#14452F] border border-[#14452F]/30" },
      { label: "Rescue Vehicles", val: String(FLEET_LIST.length).padStart(2, "0"), sub: "Amb / Van / Bike units", tag: `${readyVehicles} Ready`, tagCls: "bg-[#E8EFEA] text-[#14452F] border border-[#14452F]/30" },
      { label: "Hospital Referrals", val: String(referrals.length).padStart(2, "0"), sub: "Pre-alerts confirmed this shift", tag: "ICU Handover Network", tagCls: "bg-indigo-50 text-indigo-800 border border-indigo-200" },
      { label: "Completed Today", val: String(ledgerCounts.today).padStart(2, "0"), sub: `${ledger.length} records in ledger`, tag: "Statutory Dossiers", tagCls: "bg-stone-100 text-stone-700 border border-stone-200" },
    ];
  }, [incomingList, incomingCounts.unassigned, ledgerCounts, referrals, rescues, teams]);

  const activeRescue = rescues.find((r) => r.id === selectedRescueId) || rescues[0];
  const rescueTeam = teams.find((t) => activeRescue?.squad?.includes(t.name)) || teams[0];
  const targetHospital = VETS_LIST.find((v) => activeRescue?.hospital?.includes(v.name)) || VETS_LIST[0];
  const priorityCase = incomingList.find((c) => c.pri === "EMERGENCY" && c.status !== "Dispatched") || incomingList[0];
  const mapPinCase = incomingList.find((c) => c.id === "PS-2026-01494") || priorityCase;

  const openPriorityDispatch = () => { if (priorityCase) setDispatchModalCase(priorityCase); };

  const handleConfirmDispatch = (e) => {
    e.preventDefault();
    const c = dispatchModalCase;
    if (!c) return;
    if (c.status === "Dispatched") {
      showToast(`Case #${c.id} is already dispatched.`, "info");
      setDispatchModalCase(null);
      return;
    }

    setIncomingList((prev) => prev.map((item) => item.id === c.id
      ? { ...item, status: "Dispatched", assignedTeamName, assignedVehicle, assignedKit, assignedHospital }
      : item));

    const newRescue = {
      id: `RO-${new Date().getFullYear()}-${String(500 + rescues.length).padStart(4, "0")}`,
      sp: c.sp, loc: c.loc, stage: "Dispatch Orders Transmitted", status: "Dispatched",
      stCls: "bg-blue-50 text-blue-900 border border-blue-300", el: "just now", hot: c.hot,
      linkedCase: c.id, subject: `${c.sp} (${c.sub})`, spot: c.loc,
      squad: assignedTeamName, vehicle: assignedVehicle, hospital: assignedHospital,
      timeline: [
        { title: "Citizen Report Received", time: c.ago, note: c.cond, done: true },
        { title: "Response Squad Dispatched", time: "just now", note: `${assignedTeamName} via ${assignedVehicle} • ${assignedKit}`, active: true },
        { title: "Hospital Pre-Alert", time: "pending", note: assignedHospital },
      ],
    };
    setRescues((prev) => [newRescue, ...prev]);
    setSelectedRescueId(newRescue.id);

    const teamFirstName = assignedTeamName.split(" (")[0];
    setTeams((prev) => prev.map((t) => (t.name === teamFirstName
      ? { ...t, status: "En Route", stCls: "bg-amber-50 text-amber-900 border border-amber-300 font-bold", upd: "just now", veh: assignedVehicle }
      : t)));

    showToast(`Dispatch confirmed for Case #${c.id} -> ${assignedTeamName} via ${assignedVehicle} (${assignedKit}); ${assignedHospital} pre-alerted.`, "success");
    setDispatchModalCase(null);
  };

  const handleConfirmReferral = () => {
    if (!referralModalFacility) return;
    setReferrals((prev) => [...prev, referralModalFacility]);
    showToast(`Admission booked at ${referralModalFacility.name}!`, "success");
    setReferralModalFacility(null);
  };

  const handleConfirmShelter = () => {
    if (!shelterModal) return;
    const match = String(shelterModal.cap).match(/(\d+)\s*\/\s*(\d+)/);
    if (match) {
      const used = Number(match[1]);
      const total = Number(match[2]);
      const nextUsed = Math.min(used + 1, total);
      const pct = Math.round((nextUsed / total) * 100);
      setShelters((prev) => prev.map((s) => (s.name === shelterModal.name
        ? {
            ...s,
            used: nextUsed,
            total,
            cap: `${nextUsed} / ${total} (${pct}%)`,
            pct,
            bar: pct >= 85 ? "bg-amber-600" : pct >= 65 ? "bg-[#14452F]" : "bg-blue-600",
            sub: `${total - nextUsed} slots available • isolation stall reserved`,
          }
        : s)));
    }
    showToast(`Holding stall reserved at ${shelterModal.name}!`, "success");
    setShelterModal(null);
  };

  const handlePingGps = (t) => {
    setTeams((prev) => prev.map((item) => (item.name === t.name ? { ...item, upd: "just now" } : item)));
    showToast(`GPS ping acknowledged by ${t.name} (Unit ${t.veh})`, "success");
  };

  // Filter incoming cases
  const filteredIncoming = useMemo(() => {
    const selectedPri = PRI_TABS.find((t) => t.id === incomingTab)?.pri;
    const q = searchQuery.trim().toLowerCase();
    return incomingList.filter((r) => {
      const matchTab = !selectedPri || r.pri === selectedPri;
      const matchSearch = !q ||
        r.id.toLowerCase().includes(q) ||
        r.sp.toLowerCase().includes(q) ||
        r.cond.toLowerCase().includes(q) ||
        r.loc.toLowerCase().includes(q);
      return matchTab && matchSearch;
    });
  }, [incomingList, incomingTab, searchQuery]);

  return (
    <div className="engions-desktop min-h-screen bg-[#FAF9F5] text-[#1B1C19] font-sans antialiased flex flex-col selection:bg-[#14452F] selection:text-white">
      
      {/* 1. NATIONAL SOVEREIGN TRICOLOR RIBBON */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#FF9933] via-white to-[#138808] sticky top-0 z-[60]" />

      {/* 2. OFFICIAL SOVEREIGN MASTHEAD (MATCHING LANDING PAGE) */}
      <header className="bg-[#08291F] text-[#E8EFEA] border-b border-[#14452F]/70 sticky top-1.5 z-50 shadow-sm">
        <div className="max-w-[1920px] mx-auto px-4 sm:px-8 h-12 flex items-center justify-between text-xs font-medium tracking-wide">
          
          {/* Left: Sovereign Identity & Node */}
          <div className="flex items-center space-x-3.5">
            <div className="w-8 h-8 rounded-lg bg-[#14452F] text-amber-300 flex items-center justify-center font-bold shadow-xs border border-white/10">
              <Icon n="pets" c="text-[18px]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold text-amber-300 uppercase tracking-widest">
                  MoFAHD Empaneled Node • #WB-NGO-0412
                </span>
                <span className="hidden md:inline text-white/30">|</span>
                <span className="hidden md:inline text-white/80 font-semibold">
                  ABC Animal Welfare Org
                </span>
              </div>
              <h1 className="text-sm font-bold text-white leading-tight">
                PashuSahay <span className="text-emerald-300/80 font-normal text-xs">• NGO Rescue Operations Command</span>
              </h1>
            </div>
          </div>

          {/* Center: Live Sync & Clock */}
          <div className="hidden xl:flex items-center gap-3 bg-[#14452F]/60 border border-white/10 rounded-full px-3.5 py-1 text-xs">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            <span className="font-semibold text-white">Network Live (10s Telemetry Sync)</span>
            <span className="text-white/30">•</span>
            <span className="text-emerald-200 font-mono text-[11px]">
              {currentTime.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })} • {currentTime.toLocaleTimeString("en-IN")} IST
            </span>
          </div>

          {/* Right: Actions, Return to Portal & Profile */}
          <div className="flex items-center gap-3">
            <a
              href="/"
              className="px-3 py-1.5 rounded-lg border border-white/15 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs"
            >
              <Icon n="arrow_back" c="text-[14px]" /> Return to Portal
            </a>

            <a
              href="tel:1962"
              onClick={() => showToast("Dialing National Animal Emergency Hotline (1962)...", "info")}
              className="px-3.5 py-1.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-black flex items-center gap-1.5 shadow-sm transition-all"
            >
              <Icon n="call" c="text-[14px]" /> SOS 1962
            </a>

            {/* Operator Pill */}
            <div className="flex items-center gap-2 pl-2 border-l border-white/15">
              <div className="w-7 h-7 rounded-full bg-amber-400 text-[#08291F] flex items-center justify-center font-black text-xs">
                AM
              </div>
              <div className="hidden lg:block text-left text-xs leading-tight">
                <b className="block text-white">Arjun Mukherjee</b>
                <span className="text-[10px] text-emerald-300">Lead Dispatcher</span>
              </div>
            </div>
          </div>

        </div>
      </header>

      {/* 3. MAIN WORKSPACE CONTAINER */}
      <div className="max-w-[1920px] w-full mx-auto px-4 sm:px-8 py-6 flex-1 grid grid-cols-1 lg:grid-cols-[250px_minmax(0,1fr)] gap-6 items-start">
        
        {/* SIDEBAR NAVIGATION */}
        <aside className="bg-white border border-[#E2E8E4] rounded-2xl p-3 shadow-xs sticky top-20 flex flex-col justify-between">
          <div className="space-y-1">
            <div className="px-3 py-2 text-[10px] font-bold text-stone-400 uppercase tracking-wider">
              Rescue Command Navigation
            </div>

            {[
              { id: "dashboard", label: "Operations Console", icon: "dashboard", badge: "Live Grid", badgeCls: "bg-[#E8EFEA] text-[#14452F] font-bold" },
              { id: "incoming", label: "Incoming Cases", icon: "inbox", badge: `${incomingCounts.unassigned} New`, badgeCls: "bg-red-50 text-red-800 border border-red-300 font-bold animate-pulse" },
              { id: "field", label: "Field Teams & Fleet", icon: "local_shipping", badge: `${teams.filter((t) => t.status === "Available").length} Ready` },
              { id: "network", label: "Hospitals & Shelters", icon: "local_hospital", badge: `${VETS_LIST.length + shelters.length} Hubs` },
              { id: "ledger", label: "Official Action Ledger", icon: "receipt_long", badge: `${ledger.length} Done` },
            ].map((nav) => {
              const isActive = activeNav === nav.id;
              return (
                <button
                  key={nav.id}
                  onClick={() => setActiveNav(nav.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    isActive
                      ? "bg-[#14452F] text-white font-bold shadow-xs"
                      : "text-stone-600 hover:bg-[#F1F5F9] hover:text-[#08291F]"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon n={nav.icon} c={`text-[16px] ${isActive ? "text-amber-300" : "text-stone-500"}`} />
                    <span>{nav.label}</span>
                  </div>
                  {nav.badge && (
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${nav.badgeCls || (isActive ? "bg-[#08291F] text-amber-300" : "bg-stone-100 text-stone-600")}`}>
                      {nav.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Quick Dispatch Box */}
          <div className="mt-6 pt-4 border-t border-[#E2E8E4]">
            <div className="bg-[#E8EFEA]/80 border border-[#14452F]/20 rounded-xl p-3 text-left">
              <div className="flex items-center gap-2 text-[#08291F] font-bold text-xs mb-1">
                <Icon n="emergency" c="text-[16px] text-[#14452F]" /> Rapid Response Unit
              </div>
              <p className="text-[11px] text-[#14452F]/90 leading-snug mb-2.5">
                Ambulance AMB-03 en route to Shyambazar.<br />
                Hydraulic Crane Van on standby.
              </p>
              <button
                onClick={openPriorityDispatch}
                disabled={!priorityCase || priorityCase.status === "Dispatched"}
                className="w-full py-2 bg-[#14452F] hover:bg-[#08291F] text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors disabled:opacity-50"
              >
                <Icon n="send" c="text-[14px]" /> Quick Dispatch Squad
              </button>
            </div>

            <div className="mt-4 px-2 text-[10px] text-stone-400 text-center leading-normal">
              Empaneled with Animal Welfare Board of India<br />
              Registration #WB-NGO-0412 © 2026
            </div>
          </div>
        </aside>

        {/* MAIN DISPLAY CONTENT */}
        <main className="space-y-6">

          {/* ===================== VIEW 1: OPERATIONS CONSOLE ===================== */}
          {activeNav === "dashboard" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              
              {/* TOP HERO BANNER (MATCHING LANDING PAGE AESTHETIC) */}
              <div className="bg-gradient-to-br from-[#08291F] via-[#103D2E] to-[#14452F] text-white rounded-2xl p-6 sm:p-8 shadow-md border border-[#14452F]/60 relative overflow-hidden">
                <div className="absolute right-0 top-0 bottom-0 w-1/3 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />
                
                <div className="relative z-10 max-w-3xl">
                  <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-white/10 text-emerald-300 border border-white/15 mb-3">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    State Animal Rescue & Ambulance Fleet Command
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white mb-2">
                    Unified NGO Rescue Grid & Real-Time Telemetry
                  </h2>
                  <p className="text-emerald-100/80 text-xs sm:text-sm leading-relaxed mb-6 max-w-2xl">
                    Coordinating rapid field animal rescue, hydraulic heavy transport, on-ground stabilization, and direct referral handovers to State Veterinary Polyclinics across West Bengal.
                  </p>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      onClick={openPriorityDispatch}
                      disabled={!priorityCase || priorityCase.status === "Dispatched"}
                      className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#08291F] font-black text-xs flex items-center gap-2 shadow-sm transition-all disabled:opacity-50"
                    >
                      <Icon n="send" c="text-[16px]" />
                      <span>Dispatch Response Squad</span>
                    </button>
                    <button
                      onClick={() => setRadioModalTeam(teams[0])}
                      className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs border border-white/20 flex items-center gap-2 transition-all"
                    >
                      <Icon n="radio" c="text-[16px]" />
                      <span>Live Comms Radio</span>
                    </button>
                    <button
                      onClick={() => setReferralModalFacility(VETS_LIST[0])}
                      className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs border border-white/20 flex items-center gap-2 transition-all"
                    >
                      <Icon n="local_hospital" c="text-[16px]" />
                      <span>Book Hospital ICU</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* METRICS ROW */}
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                {metrics.map((m) => (
                  <div key={m.label} className="bg-white border border-[#E2E8E4] rounded-2xl p-4 shadow-xs space-y-1 hover:border-[#14452F]/40 transition-colors">
                    <div className="text-[11px] text-stone-500 font-medium truncate">{m.label}</div>
                    <div className="text-2xl font-black text-[#08291F] leading-none">{m.val}</div>
                    <div className="text-[10px] text-stone-400 truncate">{m.sub}</div>
                    <span className={`inline-block text-[9px] font-bold px-2 py-0.5 rounded-full ${m.tagCls}`}>
                      {m.tag}
                    </span>
                  </div>
                ))}
              </div>

              {/* GRID: LIVE RESCUE MAP & PRIORITY DOSSIER */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                
                {/* TACTICAL MAP PANEL (7 Cols) */}
                <div className="xl:col-span-7 bg-white border border-[#E2E8E4] rounded-2xl overflow-hidden shadow-xs flex flex-col">
                  <div className="p-4 border-b border-[#E2E8E4] flex flex-wrap items-center justify-between gap-3 bg-[#FAF9F5]">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-black text-[#08291F]">GIS Tactical Operations Radar</h3>
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#E8EFEA] text-[#14452F] border border-[#14452F]/30">
                        {rescues.filter((r) => r.status !== "Completed").length} Active Missions
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs">
                      <button
                        onClick={() => showToast("Map layers toggled: Ambulance GPS / Polyclinics / Incident Hotspots", "success")}
                        className="px-3 py-1 bg-white border border-[#CBD5E1] rounded-lg font-bold text-[#08291F] shadow-xs hover:bg-[#F1F5F9]"
                      >
                        Layers
                      </button>
                      <button
                        onClick={() => showToast("Radar focused on North Kolkata sector", "success")}
                        className="px-3 py-1 bg-white border border-[#CBD5E1] rounded-lg font-bold text-[#08291F] shadow-xs hover:bg-[#F1F5F9]"
                      >
                        Center Grid
                      </button>
                    </div>
                  </div>

                  {/* MAP CANVAS WITH PINS */}
                  <div className="relative w-full h-[410px] bg-[#E8EFEA] overflow-hidden select-none">
                    <svg className="absolute inset-0 w-full h-full" xmlns="http://www.w3.org/2000/svg">
                      <defs>
                        <pattern id="roadGrid" width="60" height="60" patternUnits="userSpaceOnUse">
                          <path d="M 60 0 L 0 0 0 60" fill="none" stroke="#D1DCD5" strokeWidth="1" />
                        </pattern>
                      </defs>
                      <rect width="100%" height="100%" fill="url(#roadGrid)" />
                      <path d="M -10,0 C 80,120 40,240 70,420" fill="none" stroke="#BFD7ED" strokeWidth="48" strokeLinecap="round" />
                      <path d="M -10,0 C 80,120 40,240 70,420" fill="none" stroke="#90BFE0" strokeWidth="36" strokeLinecap="round" />
                      <path d="M 120,40 L 380,120 L 580,140 L 720,260" stroke="#FFFFFF" strokeWidth="8" fill="none" />
                      <path d="M 210,0 L 210,420" stroke="#FFFFFF" strokeWidth="7" fill="none" />
                      <path d="M 380,120 L 410,260 L 390,420" stroke="#CBD5E0" strokeWidth="5" fill="none" />
                      <path d="M 160,110 L 210,135" stroke="#14452F" strokeWidth="3" strokeDasharray="4,4" fill="none" />
                    </svg>

                    {/* Area labels */}
                    <span className="absolute top-4 left-10 text-[10px] font-bold text-stone-400">HOWRAH FORESHORE</span>
                    <span className="absolute top-16 left-52 text-[10px] font-bold text-stone-400">SHYAMBAZAR 5-POINT</span>
                    <span className="absolute top-28 right-24 text-[10px] font-bold text-stone-400">SALT LAKE SEC 1</span>
                    <span className="absolute bottom-12 left-52 text-[10px] font-bold text-stone-400">PARK CIRCUS</span>

                    {/* Interactive Pins — labels and click targets come from the same state object */}
                    {mapPinCase && (
                      <div
                        onClick={() => setDispatchModalCase(mapPinCase)}
                        className="absolute top-24 left-24 cursor-pointer transform -translate-x-1/2 -translate-y-1/2 hover:scale-105 transition-transform"
                        title={`Dispatch case ${mapPinCase.id}`}
                      >
                        <div className="bg-[#DC2626] text-white px-2.5 py-1 rounded-full shadow-md text-[10px] font-black flex items-center gap-1 animate-pulse">
                          <Icon n="warning" c="text-[12px]" />
                          <span>#{mapPinCase.id.slice(-4)} ({mapPinCase.sub})</span>
                        </div>
                      </div>
                    )}

                    {activeRescue && (
                      <div
                        onClick={() => setSelectedRescueId(activeRescue.id)}
                        className="absolute top-36 left-48 cursor-pointer transform -translate-x-1/2 -translate-y-1/2 hover:scale-105 transition-transform"
                        title={`Inspect operation ${activeRescue.id}`}
                      >
                        <div className="bg-amber-500 text-slate-950 px-3 py-1 rounded-full shadow-md text-[10px] font-black flex items-center gap-1.5 ring-2 ring-white">
                          <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                          <span>#{activeRescue.linkedCase.slice(-4)} ({activeRescue.sp})</span>
                        </div>
                      </div>
                    )}

                    {teams[0] && (
                      <div
                        onClick={() => setRadioModalTeam(teams[0])}
                        className="absolute top-32 left-36 cursor-pointer transform -translate-x-1/2 -translate-y-1/2"
                        title={`Open radio for ${teams[0].name}`}
                      >
                        <div className="bg-[#14452F] text-white px-2.5 py-1 rounded-full shadow-sm text-[9px] font-bold flex items-center gap-1">
                          <Icon n="local_shipping" c="text-[11px]" />
                          <span>{teams[0].veh.split(" (")[0]} ({teams[0].status})</span>
                        </div>
                      </div>
                    )}

                    <div className="absolute top-20 right-28">
                      <div className="bg-white text-[#14452F] border border-[#14452F] px-2.5 py-1 rounded-full shadow-xs text-[9px] font-bold flex items-center gap-1">
                        <Icon n="local_hospital" c="text-[11px] text-[#14452F]" />
                        <span>Salt Lake State Polyclinic</span>
                      </div>
                    </div>

                    <div className="absolute bottom-3 left-3 bg-white/95 backdrop-blur-xs px-3 py-1.5 rounded-lg text-[#08291F] font-mono text-[9px] font-bold shadow-xs border border-stone-200">
                      22.5726° N, 88.3639° E • Kolkata Metro Dispatch
                    </div>
                  </div>

                  <div className="p-3 bg-[#FAF9F5] border-t border-[#E2E8E4] flex flex-wrap items-center justify-between text-xs text-stone-500">
                    <div className="flex items-center gap-4 text-[11px]">
                      <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" /> Emergency Case</span>
                      <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#14452F]" /> Active Ambulance</span>
                      <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-600" /> Vet Polyclinic</span>
                    </div>
                    <span className="font-mono text-[10px] text-[#14452F] font-bold">Telemetry Refresh: 10s</span>
                  </div>
                </div>

                {/* PRIORITY CASE DOSSIER (5 Cols) — rendered entirely from rescues state */}
                {activeRescue && (
                <div className="xl:col-span-5 bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-[#E2E8E4]">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-black text-[#08291F]">Active Operation {activeRescue.id}</h3>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${activeRescue.stCls}`}>
                          {activeRescue.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500">
                        Linked Case: #{activeRescue.linkedCase} • {activeRescue.loc} • {activeRescue.el} elapsed
                      </p>
                      {rescues.length > 1 && (
                        <select
                          aria-label="Select active operation"
                          value={activeRescue.id}
                          onChange={(e) => setSelectedRescueId(e.target.value)}
                          className="mt-2 max-w-full p-1.5 bg-[#FAF9F5] border border-[#CBD5E1] rounded-lg text-[11px] font-semibold"
                        >
                          {rescues.map((r) => (
                            <option key={r.id} value={r.id}>{r.id} — {r.sp} ({r.status})</option>
                          ))}
                        </select>
                      )}
                    </div>

                    <button
                      onClick={() => setRadioModalTeam(rescueTeam)}
                      disabled={!rescueTeam}
                      className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs disabled:opacity-50"
                    >
                      <Icon n="radio" c="text-[13px]" /> Comms Radio
                    </button>
                  </div>

                  {/* Operation Specs Table */}
                  <div className="grid grid-cols-2 gap-2 text-xs bg-[#FAF9F5] p-3 rounded-xl border border-[#E2E8E4] text-stone-600">
                    <div><span className="text-[10px] text-stone-400 block font-bold">ANIMAL SUBJECT</span><b className="text-[#08291F]">{activeRescue.subject}</b></div>
                    <div><span className="text-[10px] text-stone-400 block font-bold">EXACT SPOT</span><b className="text-[#08291F]">{activeRescue.spot}</b></div>
                    <div><span className="text-[10px] text-stone-400 block font-bold">ASSIGNED SQUAD</span><b className="text-[#08291F]">{activeRescue.squad}</b></div>
                    <div><span className="text-[10px] text-stone-400 block font-bold">VEHICLE UNIT</span><b className="text-[#08291F]">{activeRescue.vehicle}</b></div>
                    <div className="col-span-2"><span className="text-[10px] text-stone-400 block font-bold">TARGET HOSPITAL</span><b className="text-[#14452F]">{activeRescue.hospital}</b></div>
                  </div>

                  {/* Quick Action Grid */}
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      onClick={() => showToast(`Calling driver of ${activeRescue.vehicle} on the tactical line...`, "info")}
                      className="py-2 bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#08291F] rounded-xl text-xs font-bold flex items-center justify-center gap-1 shadow-xs"
                    >
                      <Icon n="call" c="text-[14px]" /> Call Driver
                    </button>
                    <button
                      onClick={() => showToast(`Navigation started toward ${activeRescue.hospital}...`, "success")}
                      className="py-2 bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#08291F] rounded-xl text-xs font-bold flex items-center justify-center gap-1 shadow-xs"
                    >
                      <Icon n="navigation" c="text-[14px]" /> Route Nav
                    </button>
                    <button
                      onClick={() => setReferralModalFacility(targetHospital)}
                      className="py-2 bg-[#14452F] hover:bg-[#08291F] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1 shadow-xs"
                    >
                      <Icon n="local_hospital" c="text-[14px]" /> Book ICU
                    </button>
                  </div>

                  {/* Operational Timeline */}
                  <div className="pt-2">
                    <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block mb-2">
                      Tactical Milestones
                    </span>

                    <div className="space-y-2.5 relative before:content-[''] before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-[#E2E8E4]">
                      {(activeRescue.timeline || DEFAULT_TIMELINE).map((st, i) => (
                        <div key={`${activeRescue.id}-${i}`} className="pl-6 relative text-xs">
                          <span
                            className={`absolute left-0.5 top-0.5 w-3.5 h-3.5 rounded-full flex items-center justify-center text-[8px] font-bold ${
                              st.active
                                ? "bg-amber-500 text-white animate-pulse ring-2 ring-amber-200"
                                : st.done
                                ? "bg-[#14452F] text-white"
                                : "bg-stone-300 text-stone-600"
                            }`}
                          >
                            {st.done ? "✓" : i + 1}
                          </span>
                          <div className="flex items-center justify-between">
                            <b className={st.active ? "text-amber-900" : "text-[#08291F]"}>{st.title}</b>
                            <span className="font-mono text-[10px] text-stone-400">{st.time}</span>
                          </div>
                          <div className="text-[11px] text-stone-500">{st.note}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                </div>
                )}

              </div>

              {/* INCOMING CASES SUMMARY */}
              <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E8E4]">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-black text-[#08291F]">Incoming Citizen Distress Inquiries</h3>
                    <span className="px-2.5 py-0.5 bg-red-50 text-red-800 border border-red-300 rounded-full font-bold text-xs">
                      {incomingCounts.unassigned} Unassigned
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 bg-[#FAF9F5] p-1 rounded-xl border border-[#E2E8E4]">
                      {incomingTabs.map((tab) => (
                        <button
                          key={tab.id}
                          onClick={() => setIncomingTab(tab.id)}
                          className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                            incomingTab === tab.id
                              ? "bg-[#14452F] text-white shadow-xs"
                              : "text-stone-600 hover:text-[#08291F]"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <button
                      onClick={() => setActiveNav("incoming")}
                      className="text-xs font-bold text-[#14452F] hover:underline flex items-center gap-1 ml-2"
                    >
                      View All Queue <Icon n="arrow_forward" c="text-[13px]" />
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-[#FAF9F5] border-b border-[#E2E8E4] text-stone-400 font-semibold uppercase tracking-wider text-[10px]">
                        <th className="py-3 px-4">Case ID</th>
                        <th className="py-3 px-4">Reported</th>
                        <th className="py-3 px-4">Animal Subject</th>
                        <th className="py-3 px-4">Condition & Pathology</th>
                        <th className="py-3 px-4">Location</th>
                        <th className="py-3 px-4">Distance</th>
                        <th className="py-3 px-4">Priority</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8E4] text-stone-700">
                      {filteredIncoming.slice(0, 4).map((c) => (
                        <tr key={c.id} className="hover:bg-[#FAF9F5] transition-colors">
                          <td className="py-3 px-4 font-mono font-bold text-[#08291F]">{c.id}</td>
                          <td className="py-3 px-4 text-stone-500 font-mono text-[11px]">{c.ago}</td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-[#08291F]">{c.sp}</div>
                            <div className="text-[11px] text-stone-500">{c.sub}</div>
                          </td>
                          <td className={`py-3 px-4 ${c.hot ? "text-red-700 font-bold" : "text-stone-800"}`}>
                            {c.cond}
                          </td>
                          <td className="py-3 px-4 text-stone-600">{c.loc}</td>
                          <td className="py-3 px-4 font-mono text-stone-500 text-[11px]">{c.dist}</td>
                          <td className="py-3 px-4">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] ${PRI_COLORS[c.pri]}`}>
                              {c.pri}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-bold text-stone-800 text-[11px]">{c.status}</span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={() => setDispatchModalCase(c)} disabled={c.status === "Dispatched"}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-xs ${
                                c.hot
                                  ? "bg-[#DC2626] hover:bg-[#B91C1C] text-white"
                                  : "bg-[#14452F] hover:bg-[#08291F] text-white"
                              }`}
                            >
                              Dispatch Squad
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}

          {/* ===================== VIEW 2: INCOMING CASES QUEUE ===================== */}
          {activeNav === "incoming" && (
            <div className="bg-white border border-[#E2E8E4] rounded-2xl p-6 shadow-xs animate-in fade-in duration-200 space-y-5">
              
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E2E8E4]">
                <div>
                  <h2 className="text-xl font-black text-[#08291F]">Incoming Rescue Requests & Dispatch Queue</h2>
                  <p className="text-xs text-stone-500">
                    Live tickets lodged via citizen portal and Dial-1962. Assign mobile units with one-click dispatch.
                  </p>
                </div>

                <div className="flex items-center gap-1 bg-[#FAF9F5] p-1 rounded-xl border border-[#E2E8E4]">
                  {incomingTabs.map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setIncomingTab(tab.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                        incomingTab === tab.id
                          ? "bg-[#14452F] text-white shadow-xs"
                          : "text-stone-600 hover:text-[#08291F]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* SEARCH */}
              <div className="relative max-w-sm">
                <Icon n="search" c="absolute left-3 top-2.5 text-stone-400 text-[18px]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by ID, species, symptoms, or location..."
                  className="w-full pl-9 pr-3 py-2 bg-[#FAF9F5] border border-[#E2E8E4] rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#14452F]"
                />
              </div>

              {/* TABLE */}
              <div className="overflow-x-auto border border-[#E2E8E4] rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#FAF9F5] border-b border-[#E2E8E4] text-stone-400 font-semibold uppercase tracking-wider text-[10px]">
                      <th className="py-3 px-4">Case ID</th>
                      <th className="py-3 px-4">Reported</th>
                      <th className="py-3 px-4">Animal Subject</th>
                      <th className="py-3 px-4">Condition / Pathology</th>
                      <th className="py-3 px-4">Location</th>
                      <th className="py-3 px-4">Distance</th>
                      <th className="py-3 px-4">Priority</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8E4] text-stone-700">
                    {filteredIncoming.map((c) => (
                      <tr key={c.id} className="hover:bg-[#FAF9F5] transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-[#08291F]">{c.id}</td>
                        <td className="py-3 px-4 text-stone-500 font-mono text-[11px]">{c.ago}</td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-[#08291F]">{c.sp}</div>
                          <div className="text-[11px] text-stone-500">{c.sub}</div>
                        </td>
                        <td className={`py-3 px-4 ${c.hot ? "text-red-700 font-bold" : "text-stone-800"}`}>
                          {c.cond}
                        </td>
                        <td className="py-3 px-4 text-stone-600">{c.loc}</td>
                        <td className="py-3 px-4 font-mono text-stone-500 text-[11px]">{c.dist}</td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] ${PRI_COLORS[c.pri]}`}>
                            {c.pri}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold text-stone-800 text-[11px]">{c.status}</span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => setDispatchModalCase(c)} disabled={c.status === "Dispatched"}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-xs ${
                              c.hot
                                ? "bg-[#DC2626] hover:bg-[#B91C1C] text-white"
                                : "bg-[#14452F] hover:bg-[#08291F] text-white"
                            }`}
                          >
                            Dispatch Squad
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

            </div>
          )}

          {/* ===================== VIEW 3: FIELD TEAMS & FLEET ===================== */}
          {activeNav === "field" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              
              {/* FIELD TEAMS */}
              <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#E2E8E4]">
                  <h3 className="text-sm font-black text-[#08291F] flex items-center gap-1.5">
                    <Icon n="groups" c="text-[18px] text-[#14452F]" /> Field Response Responders ({teams.filter((t) => t.status !== "Available").length} of {teams.length} Active)
                  </h3>
                  <span className="text-xs text-stone-500">Live GPS Status</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {teams.map((t) => (
                    <div key={t.name} className="p-4 bg-[#FAF9F5] border border-[#E2E8E4] rounded-2xl space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-sm font-black text-[#08291F]">{t.name}</div>
                          <div className="text-xs text-[#14452F] font-bold">{t.role}</div>
                        </div>
                        <span className={`text-[10px] px-2.5 py-0.5 rounded-full ${t.stCls}`}>
                          {t.status}
                        </span>
                      </div>

                      <div className="bg-white p-3 rounded-xl border border-[#E2E8E4] text-xs text-stone-600 space-y-1">
                        <div><b>Assigned Sector:</b> {t.area}</div>
                        <div><b>Vehicle Unit:</b> {t.veh}</div>
                        <div className="font-mono text-[11px] text-stone-400">Coordinates: {t.lat}, {t.lng} • Updated {t.upd}</div>
                      </div>

                      <div className="pt-1 flex items-center justify-between">
                        <button
                          onClick={() => setRadioModalTeam(t)}
                          className="px-3.5 py-1.5 bg-[#14452F] hover:bg-[#08291F] text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-xs transition-colors"
                        >
                          <Icon n="radio" c="text-[13px]" /> Comms Radio
                        </button>
                        <button
                          onClick={() => handlePingGps(t)}
                          className="px-3.5 py-1.5 bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#08291F] rounded-xl text-xs font-bold"
                        >
                          Ping GPS
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* FLEET STATUS */}
              <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#E2E8E4]">
                  <h3 className="text-sm font-black text-[#08291F] flex items-center gap-1.5">
                    <Icon n="local_shipping" c="text-[18px] text-[#14452F]" /> Transport Fleet Telematics & Roster
                  </h3>
                  <span className="text-xs text-stone-500">4 Operational Units</span>
                </div>

                <div className="overflow-x-auto border border-[#E2E8E4] rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-[#FAF9F5] border-b border-[#E2E8E4] text-stone-400 font-semibold uppercase tracking-wider text-[10px]">
                        <th className="py-3 px-4">Unit Callsign</th>
                        <th className="py-3 px-4">Vehicle Classification</th>
                        <th className="py-3 px-4">Current Deployment / Location</th>
                        <th className="py-3 px-4">Assigned Driver</th>
                        <th className="py-3 px-4">On-Board Medical Equipment</th>
                        <th className="py-3 px-4">Fleet Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8E4] text-stone-700">
                      {FLEET_LIST.map((veh) => (
                        <tr key={veh.id} className="hover:bg-[#FAF9F5] transition-colors">
                          <td className="py-3 px-4 font-mono font-bold text-[#08291F]">{veh.id}</td>
                          <td className="py-3 px-4 font-bold text-[#08291F]">{veh.type}</td>
                          <td className="py-3 px-4 text-stone-600">{veh.loc}</td>
                          <td className="py-3 px-4 text-stone-700">{veh.driver}</td>
                          <td className="py-3 px-4 text-stone-500 text-[11px]">{veh.kit}</td>
                          <td className="py-3 px-4">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${veh.stCls}`}>
                              {veh.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}

          {/* ===================== VIEW 4: HOSPITALS & SHELTERS ===================== */}
          {activeNav === "network" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              
              {/* HOSPITALS */}
              <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#E2E8E4]">
                  <h3 className="text-sm font-black text-[#08291F] flex items-center gap-1.5">
                    <Icon n="local_hospital" c="text-[18px] text-[#14452F]" /> Veterinary Hospitals & Poly-Clinics
                  </h3>
                  <span className="text-xs text-stone-500">Emergency Handover Network</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {VETS_LIST.map((v) => (
                    <div key={v.name} className="p-4 bg-[#FAF9F5] border border-[#E2E8E4] rounded-2xl space-y-2.5 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-[#14452F] bg-[#E8EFEA] border border-[#14452F]/20 px-2 py-0.5 rounded-full">
                            {v.dist}
                          </span>
                          <span className="text-[10px] font-semibold text-stone-500">{v.status}</span>
                        </div>
                        <h4 className="text-sm font-black text-[#08291F] mt-1.5">{v.name}</h4>
                        <p className="text-xs text-stone-600 mt-0.5">Surgeon on Duty: {v.doc}</p>
                        <div className="text-[11px] text-stone-500 mt-1">{v.beds}</div>
                      </div>

                      <div className="pt-2 flex items-center justify-between border-t border-[#E2E8E4]">
                        <span className="font-mono text-xs text-[#08291F] font-bold">{v.phone}</span>
                        <button
                          onClick={() => setReferralModalFacility(v)}
                          className="px-3.5 py-1.5 bg-[#14452F] hover:bg-[#08291F] text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
                        >
                          Book Admission
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* SHELTERS */}
              <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#E2E8E4]">
                  <h3 className="text-sm font-black text-[#08291F] flex items-center gap-1.5">
                    <Icon n="roofing" c="text-[18px] text-[#14452F]" /> Registered Holding Shelters & Foster Kennels
                  </h3>
                  <span className="text-xs text-stone-500">Live Capacity Ledger</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {shelters.map((sh) => (
                    <div key={sh.name} className="p-4 bg-[#FAF9F5] border border-[#E2E8E4] rounded-2xl space-y-3 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between font-bold text-xs text-[#08291F]">
                          <span>{sh.name}</span>
                          <span>{sh.cap}</span>
                        </div>
                        <div className="w-full bg-stone-200 h-2 rounded-full overflow-hidden mt-1.5">
                          <div className={`${sh.bar} h-full rounded-full`} style={{ width: `${sh.pct}%` }} />
                        </div>
                        <p className="text-xs text-stone-500 mt-2">{sh.sub}</p>
                      </div>

                      <div className="pt-2 flex items-center justify-between border-t border-[#E2E8E4]">
                        <span className="font-mono text-xs text-[#08291F] font-bold">{sh.phone}</span>
                        <button
                          onClick={() => setShelterModal(sh)}
                          className="px-3 py-1.5 bg-white hover:bg-[#F1F5F9] text-[#08291F] border border-[#CBD5E1] rounded-xl text-xs font-bold transition-colors"
                        >
                          Reserve Stall
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </div>
          )}

          {/* ===================== VIEW 5: OFFICIAL ACTION LEDGER ===================== */}
          {activeNav === "ledger" && (
            <div className="bg-white border border-[#E2E8E4] rounded-2xl p-6 shadow-xs animate-in fade-in duration-200 space-y-5">
              
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E2E8E4]">
                <div>
                  <h2 className="text-xl font-black text-[#08291F]">Official Rescue Action Records & PDF Reports</h2>
                  <p className="text-xs text-stone-500">
                    Statutory completed rescue dossiers verified under the Animal Birth Control (ABC) and PCA Act.
                  </p>
                </div>

                <div className="flex items-center gap-1 bg-[#FAF9F5] p-1 rounded-xl border border-[#E2E8E4]">
                  {ledgerTabs.map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setLedgerPeriod(tab.id)}
                      aria-pressed={ledgerPeriod === tab.id}
                      className={`px-3 py-1 rounded-lg text-xs font-bold hover:text-[#08291F] ${
                        ledgerPeriod === tab.id
                          ? "bg-[#14452F] text-white shadow-xs"
                          : "text-stone-600"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto border border-[#E2E8E4] rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#FAF9F5] border-b border-[#E2E8E4] text-stone-400 font-semibold uppercase tracking-wider text-[10px]">
                      <th className="py-3 px-4">Report Docket</th>
                      <th className="py-3 px-4">Operation ID</th>
                      <th className="py-3 px-4">Animal Subject</th>
                      <th className="py-3 px-4">Rescue Location</th>
                      <th className="py-3 px-4">Clinical Outcome & Disposition</th>
                      <th className="py-3 px-4">Final Status</th>
                      <th className="py-3 px-4 text-right">Official PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8E4] text-stone-700">
                    {filteredLedger.map((rep) => (
                      <tr key={rep.id} className="hover:bg-[#FAF9F5] transition-colors">
                        <td className="py-3.5 px-4 font-mono font-bold text-[#08291F]">{rep.id}</td>
                        <td className="py-3.5 px-4 font-mono text-[#14452F] font-bold">{rep.op}</td>
                        <td className="py-3.5 px-4 font-bold text-[#08291F]">{rep.sp}</td>
                        <td className="py-3.5 px-4 text-stone-600">{rep.loc}</td>
                        <td className="py-3.5 px-4 text-stone-800">{rep.outcome}</td>
                        <td className="py-3.5 px-4">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${rep.dispCls}`}>
                            {rep.disp}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => downloadReportPdf(rep)}
                            className="px-3 py-1 bg-white hover:bg-[#F1F5F9] text-[#08291F] border border-[#CBD5E1] rounded-lg text-xs font-bold flex items-center gap-1 ml-auto shadow-xs"
                          >
                            <Icon n="picture_as_pdf" c="text-[13px]" /> Download PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

            </div>
          )}

        </main>

      </div>

      {/* ===================== MODAL: SQUAD DISPATCH ===================== */}
      {dispatchModalCase && (
        <div {...backdropProps} className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div role="dialog" aria-modal="true" aria-label="Squad dispatch" tabIndex={-1} className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-stone-300 outline-none">
            
            <div className="bg-[#08291F] text-white p-5 flex items-center justify-between border-b border-[#14452F]">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Emergency Dispatch Directive
                </span>
                <h3 className="text-base font-bold text-white mt-0.5">
                  Authorize Mobile Response Squad — {dispatchModalCase.id}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close dispatch dialog"
                onClick={() => setDispatchModalCase(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
              >
                <Icon n="close" c="text-[18px]" />
              </button>
            </div>

            <form onSubmit={handleConfirmDispatch} className="p-6 space-y-4 text-xs">
              <div className="bg-[#FAF9F5] p-3.5 rounded-xl border border-[#E2E8E4] space-y-1">
                <div><b>Incident Subject:</b> {dispatchModalCase.sp} ({dispatchModalCase.sub})</div>
                <div><b>Condition:</b> {dispatchModalCase.cond}</div>
                <div><b>Location:</b> {dispatchModalCase.loc} ({dispatchModalCase.dist} away)</div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#08291F] mb-1">Select Responding Paravet Squad</label>
                <select
                  value={assignedTeamName}
                  onChange={(e) => setAssignedTeamName(e.target.value)}
                  className="w-full p-2.5 bg-[#FAF9F5] border border-[#CBD5E1] rounded-xl text-xs font-medium"
                >
                  <option value="Arjun Mukherjee (Lead Para-Vet)">Arjun Mukherjee (Lead Para-Vet) • Unit 04</option>
                  <option value="Rajesh Karmakar (Restraint Specialist)">Rajesh Karmakar (Restraint Specialist) • Van 01</option>
                  <option value="Priya Mondal (Avian Specialist)">Priya Mondal (Avian Specialist) • Bike 02</option>
                  <option value="Subhashish Roy (Bovine Operator)">Subhashish Roy (Bovine Operator) • Hydraulic 01</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#08291F] mb-1">Select Dispatch Vehicle</label>
                <select
                  value={assignedVehicle}
                  onChange={(e) => setAssignedVehicle(e.target.value)}
                  className="w-full p-2.5 bg-[#FAF9F5] border border-[#CBD5E1] rounded-xl text-xs font-medium"
                >
                  <option value="AMB-03 (Trauma Alpha)">AMB-03 (Rapid Canine Trauma Ambulance)</option>
                  <option value="AMB-01 (Rapid General)">AMB-01 (Rapid Animal Ambulance)</option>
                  <option value="Van 01 (Heavy Hydraulic)">Van 01 (Heavy Hydraulic 3-Ton Crane)</option>
                  <option value="Bike 02 (Rapid Kit)">Bike 02 (Rapid Para-Vet First Aid Motorcycle)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#08291F] mb-1">On-Board Medical Kit</label>
                <select
                  value={assignedKit}
                  onChange={(e) => setAssignedKit(e.target.value)}
                  className="w-full p-2.5 bg-[#FAF9F5] border border-[#CBD5E1] rounded-xl text-xs font-medium"
                >
                  <option value="Trauma Alpha + O2 Resuscitator">Trauma Alpha + O2 Resuscitator</option>
                  <option value="Standard Resuscitation Kit">Standard Resuscitation Kit</option>
                  <option value="3-Ton Hoist & Sling">3-Ton Hoist & Sling</option>
                  <option value="Netting & Anti-Venom Pack">Netting & Anti-Venom Pack</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#08291F] mb-1">Pre-Alert Target Veterinary Facility</label>
                <select
                  value={assignedHospital}
                  onChange={(e) => setAssignedHospital(e.target.value)}
                  className="w-full p-2.5 bg-[#FAF9F5] border border-[#CBD5E1] rounded-xl text-xs font-medium"
                >
                  <option value="WBUAFS Belgachia Apex Veterinary Hospital">WBUAFS Belgachia Apex Veterinary Hospital (Surgery Bay)</option>
                  <option value="Salt Lake State Veterinary Polyclinic">Salt Lake State Veterinary Polyclinic (24x7 ICU)</option>
                  <option value="Beleghata Municipal Animal Ward">Beleghata Municipal Animal Ward</option>
                </select>
              </div>

              <div className="pt-3 border-t border-[#E2E8E4] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDispatchModalCase(null)}
                  className="px-4 py-2 border border-[#CBD5E1] rounded-xl text-stone-700 hover:bg-[#F1F5F9] font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#14452F] hover:bg-[#08291F] text-white rounded-xl font-bold shadow-xs flex items-center gap-1.5 transition-colors"
                >
                  <Icon n="send" c="text-[14px]" /> Transmit Dispatch Order
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

      {/* ===================== MODAL: COMMS RADIO ===================== */}
      {radioModalTeam && (
        <div {...backdropProps} className="fixed inset-0 bg-black/70 backdrop-blur-xs z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div role="dialog" aria-modal="true" aria-label="Comms radio" tabIndex={-1} className="bg-[#08291F] text-white rounded-2xl max-w-sm w-full p-6 text-center space-y-4 shadow-2xl border border-[#14452F] outline-none">
            <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center justify-center mx-auto text-2xl animate-pulse">
              <Icon n="radio" c="text-[28px]" />
            </div>

            <div>
              <span className="text-[10px] font-bold text-amber-300 uppercase tracking-widest block mb-1">
                Active Tactical Radio Channel
              </span>
              <h3 className="text-lg font-black text-white">{radioModalTeam.name}</h3>
              <p className="font-mono text-xs text-emerald-200 mt-1">{radioModalTeam.veh} • {radioModalTeam.area}</p>
            </div>

            <div className="p-3 bg-[#0c382a] rounded-xl border border-[#14452F] text-xs text-emerald-100 text-left font-mono space-y-1">
              <div className="text-[10px] text-amber-300">DISPATCH: Unit 04, proceed via Bidhan Sarani lane 2.</div>
              <div className="text-[10px] text-emerald-200">FIELD: Copy that, on-site in 4 minutes. Animal is secured.</div>
            </div>

            <button
              onClick={() => setRadioModalTeam(null)}
              className="w-full py-2.5 bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-xs rounded-xl shadow-lg transition-colors"
            >
              Close Radio Frequency
            </button>
          </div>
        </div>
      )}

      {/* ===================== MODAL: REFERRAL BOOKING ===================== */}
      {referralModalFacility && (
        <div {...backdropProps} className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div role="dialog" aria-modal="true" aria-label="Hospital referral handover" tabIndex={-1} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-stone-300 text-xs outline-none">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8E4]">
              <h3 className="text-base font-black text-[#08291F]">Hospital Referral Handover</h3>
              <button type="button" aria-label="Close referral dialog" onClick={() => setReferralModalFacility(null)}><Icon n="close" c="text-[18px]" /></button>
            </div>

            <div className="bg-[#FAF9F5] p-3.5 rounded-xl border border-[#E2E8E4] space-y-1">
              <div className="font-bold text-sm text-[#08291F]">{referralModalFacility.name}</div>
              <div>Attending Officer: {referralModalFacility.doc}</div>
              <div>Desk Phone: {referralModalFacility.phone}</div>
            </div>

            <p className="text-stone-600">
              Confirming admission pre-alerts the surgical team and locks an ICU kennel ahead of vehicle arrival.
            </p>

            <div className="pt-2 flex justify-end gap-2">
              <button onClick={() => setReferralModalFacility(null)} className="px-3.5 py-1.5 border border-[#CBD5E1] rounded-xl font-bold text-stone-700">Cancel</button>
              <button
                onClick={handleConfirmReferral}
                className="px-4 py-1.5 bg-[#14452F] text-white rounded-xl font-bold shadow-xs hover:bg-[#08291F]"
              >
                Confirm Admission Hold
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL: SHELTER STALL ===================== */}
      {shelterModal && (
        <div {...backdropProps} className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div role="dialog" aria-modal="true" aria-label="Reserve shelter stall" tabIndex={-1} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-stone-300 text-xs outline-none">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8E4]">
              <h3 className="text-base font-black text-[#08291F]">Reserve Shelter Isolation Stall</h3>
              <button type="button" aria-label="Close shelter dialog" onClick={() => setShelterModal(null)}><Icon n="close" c="text-[18px]" /></button>
            </div>

            <div className="bg-[#FAF9F5] p-3.5 rounded-xl border border-[#E2E8E4] space-y-1">
              <div className="font-bold text-sm text-[#08291F]">{shelterModal.name}</div>
              <div>Current Occupancy: {shelterModal.cap}</div>
              <div>Desk Phone: {shelterModal.phone}</div>
            </div>

            <p className="text-stone-600">
              Allocates a sanitized isolation kennel with clean water and post-op convalescence diet for up to 14 days.
            </p>

            <div className="pt-2 flex justify-end gap-2">
              <button onClick={() => setShelterModal(null)} className="px-3.5 py-1.5 border border-[#CBD5E1] rounded-xl font-bold text-stone-700">Cancel</button>
              <button
                onClick={handleConfirmShelter}
                className="px-4 py-1.5 bg-[#14452F] text-white rounded-xl font-bold shadow-xs hover:bg-[#08291F]"
              >
                Confirm Stall Reservation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== TOAST NOTIFICATIONS ===================== */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-[9999] flex max-w-sm items-start gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-2xl"
          style={{ backgroundColor: toast.tone === "success" ? "#14452F" : "#92400E" }}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="ml-auto text-lg leading-none opacity-80 hover:opacity-100"
          >
            ×
          </button>
        </div>
      )}

    </div>
  );
}

return RescueOperationsDashboard;
})();
/* ============================= MOBILE VIEW ============================= */
const MobileNgo = (() => {
const CSS = `.pb-safe{padding-bottom:env(safe-area-inset-bottom,0px)}.pt-safe{padding-top:env(safe-area-inset-top,0px)}.no-scrollbar::-webkit-scrollbar,::-webkit-scrollbar{display:none}body{margin:0;overscroll-behavior:none}`;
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

/* ------------------------------ chrome ------------------------------ */
function Header({ onBack }) {
  const [synced, setSynced] = useState(false);
  if (onBack)
    return (
      <header className={`${FIX} top-0 z-50 pt-safe bg-surface/90 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)]`}>
        <div className="h-16 px-margin flex items-center justify-between">
          <div className="flex items-center gap-space-sm"><button aria-label="Go Back" onClick={onBack} className="w-11 h-11 flex items-center justify-center text-on-surface hover:text-primary transition-colors"><Icon n="arrow_back" c="text-[24px]" /></button><h1 className="font-title text-title text-on-surface tracking-tight truncate">Case Details</h1></div>
          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center ring-2 ring-outline/30"><Icon n="person" c="text-on-primary text-[18px]" /></div>
        </div>
      </header>
    );
  return (
    <header className={`${FIX} top-0 z-50 pt-safe bg-surface/90 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)]`}>
      <div className="h-28 flex flex-col justify-between">
        <div className="flex items-center justify-between px-margin h-16">
          <button aria-label="Menu" className="w-11 h-11 flex items-center justify-center text-on-surface hover:text-primary transition-colors"><Icon n="menu" c="text-[24px]" /></button>
          <div className="flex flex-col items-center text-center">
            <div className="flex items-center gap-1"><span className="font-headline text-title-sm text-primary tracking-tight font-bold">PashuSahay</span><span className="font-label text-label-sm px-1.5 py-0.5 rounded bg-primary-container text-on-primary-container font-semibold uppercase tracking-wider">OPS</span></div>
            <span className="font-label text-label-sm text-on-surface-variant font-medium">NGO Rescue Operations</span>
          </div>
          <div className="flex items-center gap-space-xs">
            <button aria-label="Notifications" className="relative w-11 h-11 flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors"><Icon n="notifications" c="text-[22px]" /><span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-error ring-2 ring-surface" /></button>
            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center ring-2 ring-outline/30" title="ABC Animal Welfare Org"><Icon n="person" c="text-on-primary text-[18px]" /></div>
          </div>
        </div>
        <div className="h-12 bg-surface-dim/70 px-margin flex items-center justify-between gap-space-xs">
          <div className="flex items-center gap-1.5 min-w-0"><span className="w-2 h-2 rounded-full bg-primary animate-pulse shrink-0" /><span className="font-label text-label-sm text-on-surface-variant truncate font-medium">Ops Active • Kolkata • WB-NGO-0412</span></div>
          <div className="flex items-center gap-1 shrink-0"><span className="font-label text-label-sm text-tertiary font-medium">Local 11:48 AM ({synced ? 0 : 3})</span><button onClick={() => setSynced(true)} className="font-label text-label-sm text-secondary hover:text-on-secondary-container font-semibold uppercase ml-1 px-1 py-0.5 rounded hover:bg-secondary-container transition-colors">Refresh</button></div>
        </div>
      </div>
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
function Home({ open }) {
  const [sync, setSync] = useState("Refresh");
  const doSync = () => { setSync("Checking..."); setTimeout(() => { setSync("Local OK"); setTimeout(() => setSync("Refresh"), 2000); }, 1200); };
  return (
    <div className="flex flex-col w-full px-margin pb-space-xl space-y-space-md">
      <Card className="p-space-sm flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-full bg-primary-container flex items-center justify-center shrink-0"><Icon n="wifi" c="text-[16px] text-primary" /></div>
          <div className="flex flex-col min-w-0"><div className="flex items-center gap-1.5"><span className="font-label text-label text-on-surface font-semibold truncate">Local Mode: Ready</span><span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" /></div><span className="font-label-sm text-label-sm text-on-surface-variant truncate">3 reports queued locally</span></div>
        </div>
        <button onClick={doSync} className="shrink-0 px-2.5 py-1.5 rounded-lg bg-surface-dim hover:bg-outline text-primary font-label text-label-sm font-semibold flex items-center gap-1 transition-all active:scale-95"><Icon n="sync" c={`text-[14px] ${sync === "Checking..." ? "animate-spin" : ""}`} /><span>{sync}</span></button>
      </Card>

      <section className="grid grid-cols-4 gap-2">
        {quick.map(([l, ic, cls, circ, icc]) => (
          <button key={l} className={`flex flex-col items-center justify-center p-2.5 rounded-lg shadow-sm transition-all active:scale-95 text-center group ${cls}`}>
            <div className={`w-9 h-9 rounded-full flex items-center justify-center mb-1 ${circ}`}><Icon n={ic} c={`text-[20px] ${icc}`} /></div>
            <span className="font-label-sm text-label-sm font-semibold leading-tight">{l}</span>
          </button>
        ))}
      </section>

      <Card className="p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5"><Icon n="analytics" c="text-[18px] text-primary" /><span className="font-label text-label font-bold text-on-surface uppercase tracking-wider">Operational Census</span></div>
          <span className="font-label-sm text-label-sm text-on-surface-variant font-medium">Zone: Kolkata North</span>
        </div>
        <div className="grid grid-cols-4 gap-2 pt-1">
          {census.map(([l, v, x, bg, lc, vc, xc]) => (
            <div key={l} className={`flex flex-col p-2 rounded-lg ${bg}`}>
              <span className={`font-label-sm text-label-sm ${lc}`}>{l}</span>
              <div className="flex items-baseline gap-1 mt-0.5"><span className={`font-title text-title font-bold ${vc}`}>{v}</span>{x ? <span className={`font-label-sm text-label-sm ${xc}`}>{x}</span> : <Icon n="priority_high" c="text-[13px] text-error" />}</div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2 pt-0.5">
          {infra.map(([ic, c, a, b]) => (
            <div key={b} className="flex items-center gap-1.5 p-2 bg-surface-dim/70 rounded-lg"><Icon n={ic} c={`text-[16px] ${c}`} /><div className="flex flex-col min-w-0"><span className="font-label-sm text-label-sm text-on-surface font-bold leading-none">{a}</span><span className="font-label-sm text-label-sm text-on-surface-variant truncate mt-0.5">{b}</span></div></div>
          ))}
        </div>
      </Card>

      <section className="space-y-space-sm">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-1.5"><span className="relative flex h-2.5 w-2.5"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-error opacity-75" /><span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-error" /></span><h2 className="font-title-sm text-title-sm font-bold text-on-surface tracking-tight">Priority Incident Queue</h2></div>
          <span className="font-label-sm text-label-sm font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-error-container text-on-error-container">2 Urgent</span>
        </div>

        <article className="bg-surface-bright rounded-lg shadow-sm p-4 space-y-3 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-error" />
          <div className="flex items-start justify-between gap-2 pt-0.5">
            <div><div className="flex items-center gap-1.5"><span className="font-label text-label font-bold text-on-surface">#CASE-2026-01482</span><span className="font-label-sm text-label-sm px-1.5 py-0.5 rounded bg-error text-on-error font-bold uppercase">CRITICAL</span></div><p className="font-body-medium text-body-medium font-semibold text-on-surface mt-1">Canine (Adult Street Dog, Male)</p></div>
            <span className="font-label-sm text-label-sm px-2 py-1 rounded bg-error-container text-on-error-container font-bold flex items-center gap-1 shrink-0"><Icon n="progress_activity" c="text-[13px] animate-spin" />ETA 4m</span>
          </div>
          <div className="relative w-full h-36 rounded-lg overflow-hidden bg-surface-dim">
            <img className="w-full h-full object-cover" alt="Rescue worker bandaging an injured community dog" src={IMG.hero} />
            <div className="absolute bottom-2 left-2 bg-on-surface/85 backdrop-blur-sm text-white px-2 py-0.5 rounded font-label-sm text-label-sm font-medium flex items-center gap-1"><Icon n="warning" c="text-[14px] text-tertiary-fixed" />Compound Tibia Fracture • Arterial Laceration</div>
          </div>
          <div className="space-y-1.5 bg-surface p-2.5 rounded-lg">
            <div className="flex items-center justify-between text-on-surface text-label"><div className="flex items-center gap-1.5 min-w-0"><Icon n="near_me" c="text-[16px] text-primary shrink-0" /><span className="font-medium truncate">Shyambazar 5-Point, Ward 12</span></div><span className="font-label-sm text-label-sm font-bold text-primary shrink-0">0.8 km</span></div>
            <div className="flex items-center justify-between text-on-surface-variant font-label-sm text-label-sm"><div className="flex items-center gap-1 truncate"><Icon n="medical_services" c="text-[15px] text-secondary shrink-0" /><span className="truncate">Unit 04 (Para-Vet Arjun M.)</span></div><span className="font-semibold text-on-surface shrink-0">AMB-02 (Rapid)</span></div>
          </div>
          <div className="flex items-center gap-2 pt-0.5">
            <button onClick={open} className="flex-1 py-2 px-3 bg-primary text-on-primary rounded-lg font-label text-label font-semibold flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all"><span>Open Case File</span><Icon n="arrow_forward" c="text-[16px]" /></button>
            <button aria-label="Call Field Lead" className="w-10 h-10 rounded-lg bg-surface-dim hover:bg-outline text-on-surface flex items-center justify-center shrink-0"><Icon n="call" c="text-[18px]" /></button>
            <button aria-label="Radio Frequency Dispatch" className="w-10 h-10 rounded-lg bg-surface-dim hover:bg-outline text-secondary flex items-center justify-center shrink-0"><Icon n="radio" c="text-[18px]" /></button>
          </div>
        </article>

        <article className="bg-surface-bright rounded-lg shadow-sm p-4 space-y-3 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-tertiary" />
          <div className="flex items-start justify-between gap-2 pt-0.5">
            <div><div className="flex items-center gap-1.5"><span className="font-label text-label font-bold text-on-surface">#CASE-2026-01479</span><span className="font-label-sm text-label-sm px-1.5 py-0.5 rounded bg-tertiary-fixed text-on-tertiary-fixed font-bold uppercase">EMERGENCY</span></div><p className="font-body-medium text-body-medium font-semibold text-on-surface mt-1">Bovine (Indigenous Gir Cow)</p></div>
            <span className="font-label-sm text-label-sm px-2 py-1 rounded bg-surface-container text-on-surface font-semibold flex items-center gap-1 shrink-0"><span className="w-2 h-2 rounded-full bg-tertiary animate-pulse" />On Site</span>
          </div>
          <div className="bg-surface p-2.5 rounded-lg space-y-1.5 font-label text-label">
            <div className="flex items-start gap-1.5 text-on-surface"><Icon n="emergency_heat" c="text-[16px] text-tertiary shrink-0 mt-0.5" /><span className="text-body-medium font-body-medium">Downer cow syndrome, vehicular collision, recumbent stabilization ongoing.</span></div>
            <div className="flex items-center justify-between text-on-surface-variant font-label-sm text-label-sm pt-1"><div className="flex items-center gap-1 truncate"><Icon n="location_on" c="text-[15px] text-primary shrink-0" /><span className="truncate">Kestopur Bridge Incline (2.4 km away)</span></div><span className="font-semibold text-primary shrink-0">Heavy Van 01 (Hydraulic)</span></div>
          </div>
          <div className="flex items-center gap-2 pt-0.5">
            <button className="flex-1 py-2 px-3 bg-surface-dim hover:bg-outline text-primary rounded-lg font-label text-label font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-all"><span>Coordinate Van Lift</span><Icon n="engineering" c="text-[16px]" /></button>
            <button className="px-3 py-2 bg-surface-container hover:bg-surface-dim text-on-surface rounded-lg font-label text-label font-semibold flex items-center gap-1 shrink-0"><span>Details</span><Icon n="chevron_right" c="text-[16px]" /></button>
          </div>
        </article>
      </section>

      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between"><div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-full bg-secondary animate-ping" /><h3 className="font-title-sm text-title-sm font-bold text-on-surface">Live Sector Dispatch Radar</h3></div><span className="font-label-sm text-label-sm text-on-surface-variant font-medium">7 Active Missions</span></div>
        <div className="w-full h-44 rounded-lg bg-gradient-to-br from-[#e4e7e2] to-[#bfdbfe] relative overflow-hidden flex flex-col justify-between p-3">
          <div className="flex items-center justify-between">
            <span className="bg-surface/90 backdrop-blur-md px-2 py-1 rounded font-label-sm text-label-sm font-bold text-primary flex items-center gap-1 shadow-sm"><Icon n="my_location" c="text-[14px]" />Kolkata Metro Grid</span>
            <span className="bg-error/90 backdrop-blur-md text-white px-2 py-1 rounded font-label-sm text-label-sm font-bold flex items-center gap-1 shadow-sm"><Icon n="warning" c="text-[14px]" />2 High Priority</span>
          </div>
          <div className="bg-on-surface/85 backdrop-blur-md text-white p-2 rounded-lg flex items-center justify-between shadow-md">
            <div className="flex items-center gap-2 min-w-0"><div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center text-[12px] font-bold">4</div><div className="flex flex-col min-w-0"><span className="font-label-sm text-label-sm font-semibold truncate leading-none">Nearest: Field Unit 04</span><span className="font-label-sm text-label-sm text-primary-fixed truncate mt-0.5">0.8 km • Shyambazar</span></div></div>
            <span className="font-label-sm text-label-sm font-bold bg-primary text-on-primary px-2 py-0.5 rounded">Active</span>
          </div>
        </div>
        <button className="w-full py-2 px-3 bg-secondary-container text-on-secondary-container hover:bg-secondary-fixed rounded-lg font-label text-label font-bold flex items-center justify-center gap-1.5 transition-colors"><Icon n="map" c="text-[18px]" /><span>Open Full GIS Ops Tactical Map</span><Icon n="open_in_new" c="text-[16px]" /></button>
      </Card>

      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between"><div className="flex items-center gap-1.5"><Icon n="badge" c="text-[18px] text-primary" /><h3 className="font-title-sm text-title-sm font-bold text-on-surface">Daily Field & Duty Roster</h3></div><span className="font-label-sm text-label-sm text-secondary font-semibold">Shift B (08:00 - 18:00)</span></div>
        <div className="space-y-2">
          {roster.map(([ini, ic, name, tag, tc, role, act, actc]) => (
            <div key={name} className="flex items-center justify-between p-2.5 rounded-lg bg-surface">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold font-title-sm text-title-sm shrink-0 ${ic}`}>{ini}</div>
                <div className="flex flex-col min-w-0"><div className="flex items-center gap-1.5"><span className="font-body-medium text-body-medium font-bold text-on-surface truncate">{name}</span><span className={`font-label-sm text-label-sm px-1.5 rounded font-semibold uppercase ${tc}`}>{tag}</span></div><span className="font-label-sm text-label-sm text-on-surface-variant truncate">{role}</span></div>
              </div>
              <button aria-label={`Contact ${name}`} className={`w-8 h-8 rounded-full bg-surface-dim hover:bg-outline flex items-center justify-center shrink-0 ${actc}`}><Icon n={act} c="text-[16px]" /></button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* -------------------------------- CASES -------------------------------- */
function Cases({ open }) {
  const [q, setQ] = useState("");
  const [chip, setChip] = useState("all");
  const [sheet, setSheet] = useState(false);
  const [tx, setTx] = useState("idle");
  const rows = cases.filter((c) => (chip === "all" || c.tags.includes(chip)) && JSON.stringify(c).toLowerCase().includes(q.toLowerCase().trim()));
  const send = () => { setTx("sending"); setTimeout(() => { setTx("done"); setTimeout(() => { setSheet(false); setTx("idle"); }, 600); }, 700); };
  return (
    <div className="flex flex-col w-full pb-16">
      <div className="px-margin pt-space-sm pb-space-xs flex flex-col gap-space-xs">
        <div className="flex items-center justify-between">
          <div><h2 className="font-headline text-title-sm text-on-surface font-bold tracking-tight">Incoming Cases & Triage</h2><p className="font-label text-label-sm text-on-surface-variant">Live Incident Ledger • Shift Alpha</p></div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-error-container text-on-error-container"><span className="w-1.5 h-1.5 rounded-full bg-error animate-ping" /><span className="font-label text-label-sm font-bold uppercase tracking-wider">4 Critical</span></div>
        </div>
        <div className="flex items-center gap-space-sm p-space-sm rounded-xl bg-surface-bright shadow-sm mt-1">
          <div className="relative w-12 h-12 rounded-lg bg-primary-container text-primary grid place-items-center shrink-0"><Icon n="person" c="text-[24px]" /><span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-primary ring-1 ring-surface-bright" /></div>
          <div className="flex flex-col min-w-0 flex-1"><div className="flex items-center justify-between"><span className="font-body-medium text-body-medium text-on-surface font-semibold truncate">Lead Rescuer Arjun M.</span><span className="font-label text-label-sm text-secondary font-medium">AMB-02 Active</span></div><span className="font-label text-label-sm text-on-surface-variant truncate">En route to Shyambazar 5-Point • ETA 4m</span></div>
          <button aria-label="Direct Radio Call" className="w-8 h-8 rounded-full bg-secondary-container text-secondary flex items-center justify-center shrink-0 hover:bg-secondary hover:text-on-secondary transition-colors"><Icon n="phone_in_talk" c="text-[18px]" /></button>
        </div>
        <div className="relative w-full mt-1 flex items-center">
          <Icon n="search" c="absolute left-3 text-[20px] text-on-surface-variant" />
          <input value={q} onChange={(e) => setQ(e.target.value)} className="w-full bg-surface-bright text-on-surface font-body pl-9 pr-20 py-2.5 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-primary placeholder:text-on-surface-variant/70 text-xs" placeholder="Search Case ID, Ward, Species (e.g. #01482)..." type="text" />
          <div className="absolute right-2 flex items-center gap-1">
            {q && <button aria-label="Clear Search" onClick={() => setQ("")} className="text-on-surface-variant hover:text-on-surface p-1"><Icon n="close" c="text-[18px]" /></button>}
            <button aria-label="Filter Options" className="flex items-center justify-center w-7 h-7 rounded bg-surface-dim text-on-surface hover:bg-primary-container hover:text-primary transition-colors"><Icon n="tune" c="text-[16px]" /></button>
          </div>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto py-1.5 no-scrollbar -mx-margin px-margin">
          {chips.map(([k, l, n, nc, dot, ic]) => (
            <button key={k} onClick={() => setChip(k)} className={`flex items-center gap-1 px-3 py-1.5 rounded-full font-label text-label-sm shrink-0 transition-transform active:scale-95 ${chip === k ? "bg-primary text-on-primary font-semibold" : `${k === "unassigned" ? "bg-error-container/60 text-on-error-container font-semibold" : "bg-surface-bright text-on-surface font-medium"} shadow-sm`}`}>
              {dot && <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />}{ic && <Icon n={ic} c="text-[14px]" />}<span>{l}</span>
              <span className={`px-1.5 rounded-full text-[10px] ${chip === k ? "bg-surface-bright/20 text-on-primary" : nc}`}>{n}</span>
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
                  <h3 className="font-title text-title text-on-surface flex items-center gap-1.5"><Icon n={c.icon[0]} c={`${c.icon[1]} text-[20px]`} />{c.animal} <span className="font-body text-body text-on-surface-variant">{c.sub}</span></h3>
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
                <div className="flex items-center justify-between pt-1 text-xs font-label text-on-surface-variant"><span className="flex items-center gap-1"><Icon n="pin_drop" c="text-[14px] text-primary" /> Salt Lake Sector 1</span><button className="text-secondary font-semibold hover:underline">Audit Dossier</button></div>
              )}
              {c.acts && (
                <div className="flex items-center gap-2 pt-2">
                  {c.acts.map(([l, ic, cl, dos]) => (
                    <button key={l + ic} onClick={dos ? open : undefined} aria-label={l || "Quick GPS Dispatch"} className={`rounded-lg font-label text-label-sm flex items-center justify-center gap-1 transition-colors ${cl}`}>{ic && <Icon n={ic} c={l ? "text-[16px]" : "text-[18px]"} />}{l}</button>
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
            <div className="flex items-center justify-between"><div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-error animate-pulse" /><h4 className="font-title text-title text-on-surface font-bold">Quick Field Dispatch</h4></div><button aria-label="Close" onClick={() => setSheet(false)} className="w-8 h-8 rounded-full bg-surface-dim text-on-surface flex items-center justify-center"><Icon n="close" c="text-[18px]" /></button></div>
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
function MapView({ open }) {
  const [chip, setChip] = useState(0);
  const [big, setBig] = useState(false);
  const [cam, setCam] = useState(true);
  const [nav, setNav] = useState("idle");
  const [pulse, setPulse] = useState(false);
  const bump = () => { setPulse(true); setTimeout(() => setPulse(false), 450); };
  const startNav = () => { setNav("routing"); setTimeout(() => setNav("on"), 800); };
  const share = () => { const d = { title: "Rescue Dispatch #01482", text: "Critical Canine Rescue at Shyambazar 5-Point Tram Depot.", url: window.location.href }; navigator.share ? navigator.share(d).catch(() => {}) : alert("Dispatch link copied: #CASE-2026-01482 (Shyambazar Sector)"); };
  const mchips = [[null, "Active Rescues (7)"], ["ambulance", "Ambulances (5)", "text-secondary"], ["pets", "Urgent Cases (4)", "text-error"], ["local_hospital", "Vets (6)", "text-primary"], ["home", "Shelters (3)", "text-tertiary"]];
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
          <div className="flex-1 flex items-center bg-surface-bright/95 backdrop-blur-md rounded-lg shadow-sm px-3 h-11"><Icon n="search" c="text-[20px] text-on-surface-variant mr-2" /><input className="w-full bg-transparent font-body text-body text-on-surface placeholder:text-on-surface-variant focus:outline-none" placeholder="Search sector, street, or active unit..." type="text" /><button aria-label="Voice Search" className="text-on-surface-variant hover:text-primary flex items-center"><Icon n="mic" c="text-[18px]" /></button></div>
          <button onClick={bump} title="Re-center GPS" className="w-11 h-11 rounded-lg bg-surface-bright/95 backdrop-blur-md shadow-sm text-primary flex items-center justify-center hover:bg-primary hover:text-on-primary transition-colors active:scale-95"><Icon n="my_location" c="text-[22px]" /></button>
          <button title="Map Layers" className="w-11 h-11 rounded-lg bg-surface-bright/95 backdrop-blur-md shadow-sm text-on-surface flex items-center justify-center hover:bg-surface-dim transition-colors active:scale-95"><Icon n="layers" c="text-[22px]" /></button>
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
            <div className="absolute -top-7 left-1/2 -translate-x-1/2 bg-surface-bright text-on-error-container px-2 py-0.5 rounded shadow-md whitespace-nowrap flex items-center gap-1 font-label text-label-sm font-bold"><span className="w-1.5 h-1.5 rounded-full bg-error" />#01482</div>
          </div>
        </div>
        <div className="absolute z-10 -translate-x-1/2 -translate-y-1/2" style={{ top: 280, left: 195 }} title="Ambulance Unit 04">
          <div className="relative flex items-center justify-center"><div className="w-7 h-7 rounded-full bg-secondary text-on-secondary flex items-center justify-center shadow-md ring-2 ring-surface-bright"><Icon n="ambulance" c="text-[16px]" /></div><div className="absolute -bottom-6 left-1/2 -translate-x-1/2 bg-secondary-container text-on-secondary-container px-1.5 py-0.5 rounded shadow font-label text-label-sm font-semibold whitespace-nowrap">Unit 04 (38 km/h)</div></div>
        </div>
        {pin(245, 315, "bg-tertiary text-on-tertiary", "warning", "w-6 h-6", "Bovine Distress #01479")}
        {pin(115, 345, "bg-primary text-on-primary", "local_hospital", "w-6 h-6", "Belgachia Apex Veterinary Hospital")}
        {pin(335, 375, "bg-surface-dim text-primary", "night_shelter", "w-6 h-6", "Salt Lake Central Shelter")}

        <div className="absolute right-3 top-28 flex flex-col gap-1.5 z-10">
          {[["explore", "Compass north", "text-error"], ["add", "Zoom in", "text-on-surface"], ["remove", "Zoom out", "text-on-surface"]].map(([ic, a, c]) => <button key={ic} aria-label={a} className="w-8 h-8 rounded-lg bg-surface-bright/95 shadow flex items-center justify-center hover:bg-surface-dim transition-colors active:scale-95"><Icon n={ic} c={`text-[18px] ${c}`} /></button>)}
        </div>
        <div className="absolute left-3 bottom-12 z-10"><button onClick={() => setCam(!cam)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-bright/95 shadow text-on-surface hover:text-primary transition-colors backdrop-blur-md active:scale-95"><Icon n="photo_camera" c="text-[18px] text-tertiary" /><span className="font-label text-label-sm font-semibold">Triage Cam</span><span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" /></button></div>
      </div>

      <div id="bottomSheet" className={`relative z-30 bg-surface-bright rounded-t-2xl shadow-xl transition-all duration-300 ease-out flex flex-col ${big ? "-mt-44" : "-mt-10"}`}>
        <div className="w-full flex items-center justify-center pt-3 pb-2 cursor-grab" onClick={() => setBig(!big)}><div className="w-12 h-1.5 bg-outline-variant/60 rounded-full" /></div>
        <div className="px-margin pb-6 space-y-space-md">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between"><span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-error-container text-on-error-container font-label text-label-sm font-bold uppercase tracking-wider"><Icon n="timer" c="text-[14px]" />CRITICAL RESCUE MISSION • ETA 4 MINS</span><span className="font-label text-label-sm font-medium text-on-surface-variant">Priority 1 (Red)</span></div>
            <div className="flex items-start justify-between gap-2 pt-0.5">
              <div><h1 className="font-headline text-headline text-on-surface font-bold leading-tight">Canine Fracture & Trauma</h1><p className="font-label text-label text-on-surface-variant flex items-center gap-1 mt-0.5"><span className="font-semibold text-primary">#CASE-2026-01482</span><span>•</span><Icon n="pin_drop" c="text-[14px]" /><span>Shyambazar 5-Point Tram Depot (0.8 km away)</span></p></div>
              <button aria-label="Share case" onClick={share} className="w-9 h-9 rounded-full bg-surface-dim flex items-center justify-center text-on-surface-variant hover:text-primary transition-colors shrink-0"><Icon n="share" c="text-[18px]" /></button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-space-xs pt-1">
            {[["phone_in_talk", "text-primary", "Call Unit 04"], ["radio", "text-secondary", "Radio Comm"], ["notification_important", "text-error", "Pre-Alert Vet"]].map(([ic, c, l]) => <button key={l} className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-surface-dim hover:bg-surface-container-high text-on-surface font-label text-label-sm font-semibold transition-colors"><Icon n={ic} c={`text-[18px] ${c}`} /><span>{l}</span></button>)}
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
              <div className="space-y-0.5"><span className="font-label text-label-sm text-on-surface-variant font-medium uppercase tracking-wider">Assigned Team</span><div className="flex items-center gap-1.5"><div className="w-6 h-6 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-bold text-[11px]">AM</div><span className="font-body-medium text-body-medium text-on-surface font-semibold truncate">Dr. Arjun M. (Para-Vet)</span></div></div>
              <div className="space-y-0.5"><span className="font-label text-label-sm text-on-surface-variant font-medium uppercase tracking-wider">Rescue Unit</span><div className="flex items-center gap-1.5"><Icon n="airport_shuttle" c="text-[18px] text-secondary" /><span className="font-body-medium text-body-medium text-on-surface font-semibold truncate">Ambulance 02 (Alpha)</span></div></div>
            </div>
            <div className="space-y-1"><span className="font-label text-label-sm text-on-surface-variant font-medium uppercase tracking-wider">First Responder Observation</span><div className="p-2.5 rounded-lg bg-surface-bright text-on-surface text-body font-body leading-relaxed flex items-start gap-2 shadow-sm"><Icon n="clinical_notes" c="text-[18px] text-tertiary shrink-0 mt-0.5" /><p>"Arterial bleeding temporarily compressed with sterile bandage by local feeder. Canine is recumbent under tram depot shed. Left hind tibia open fracture."</p></div></div>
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
function Details() {
  const [done, setDone] = useState(false);
  const advance = () => { if (window.confirm("Confirm animal secured in Ambulance 02? This advances the dossier to Stage 07 (En Route to Hospital).")) setDone(true); };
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
            <div className="flex flex-col"><span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">Case Reference</span><span className="font-title text-title text-primary tracking-tight">#CASE-2026-01482</span></div>
            <div className="flex items-center gap-space-xs">
              <button title="Share Dossier" className="w-9 h-9 rounded-lg bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-primary"><Icon n="share" c="text-[18px]" /></button>
              <button title="Alert SPCA" className="h-9 rounded-lg bg-error-container text-on-error-container flex items-center justify-center px-2 gap-1 hover:opacity-90"><Icon n="emergency_home" c="text-[16px]" /><span className="font-label-sm text-label-sm">SPCA</span></button>
            </div>
          </div>
          <h2 className="font-headline text-headline text-on-surface leading-tight">Bilateral Tibial Fracture & Hemorrhagic Shock</h2>
          <div className="flex flex-wrap items-center gap-space-xs">
            <span className="inline-flex items-center gap-1 font-label-sm text-label-sm bg-primary-container text-on-primary-container px-2 py-1 rounded-lg"><Icon n="pets" c="text-[14px]" />Canine (Community Indie Stray)</span>
            {["Male", "Adult", "~18 kg"].map((t) => <span key={t} className="font-label-sm text-label-sm bg-surface-container text-on-surface-variant px-2 py-1 rounded-lg">{t}</span>)}
          </div>
          <div className="bg-surface-dim/50 rounded-lg p-space-sm flex items-center justify-between mt-1">
            <div className="flex items-start gap-space-xs"><Icon n="location_on" c="text-secondary text-[20px] mt-0.5" /><div className="flex flex-col"><span className="font-body-medium text-body-medium text-on-surface font-semibold">Shyambazar 5-Point Metro Gate 3</span><span className="font-label-sm text-label-sm text-on-surface-variant">22.6028° N, 88.3719° E</span></div></div>
            <a href="#map-view" onClick={(e) => e.preventDefault()} className="font-label text-label text-secondary bg-secondary-container px-2.5 py-1.5 rounded-lg flex items-center gap-1 hover:bg-secondary hover:text-on-secondary transition-colors"><span>Map</span><Icon n="open_in_new" c="text-[14px]" /></a>
          </div>
        </Card>

        <Card className="!rounded-xl p-space-md flex flex-col gap-space-sm">
          <div className="flex items-center justify-between pb-1"><div className="flex items-center gap-space-xs"><Icon n="badge" c="text-primary text-[20px]" /><h3 className="font-title-sm text-title-sm text-on-surface">Operational Deployment</h3></div><span className="font-label-sm text-label-sm bg-primary-container text-on-primary-container px-2 py-0.5 rounded-full font-semibold">Unit 04 Deployed</span></div>
          <div className="grid grid-cols-1 gap-2.5">
            {deploy.map(([ic, icc, t, s, act]) => (
              <div key={t} className="bg-surface-container rounded-lg p-space-sm flex items-center justify-between gap-space-sm">
                <div className="flex items-center gap-space-sm"><div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${icc}`}><Icon n={ic} c="text-[20px]" /></div><div className="flex flex-col"><span className="font-body-medium text-body-medium text-on-surface font-semibold">{t}</span><span className="font-label-sm text-label-sm text-on-surface-variant">{s}</span></div></div>
                {act && <button className={`w-9 h-9 rounded-full flex items-center justify-center shadow-sm hover:opacity-90 shrink-0 ${act[1]}`}><Icon n={act[0]} c="text-[18px]" /></button>}
              </div>
            ))}
          </div>
        </Card>

        <Card className="!rounded-xl p-space-md flex flex-col gap-space-sm">
          <div className="flex items-center justify-between"><div className="flex items-center gap-space-xs"><Icon n="photo_camera" c="text-primary text-[20px]" /><h3 className="font-title-sm text-title-sm text-on-surface">Field Verification & Stabilization</h3></div><span className="font-label-sm text-label-sm text-on-surface-variant">EXIF Locked</span></div>
          <div className="relative w-full rounded-xl overflow-hidden shadow-sm">
            <img className="w-full h-56 object-cover" alt="Rescue workers bandaging a wounded stray dog" src={IMG.det} />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
            <div className="absolute bottom-3 left-3 right-3 text-white flex items-end justify-between"><div className="flex flex-col"><span className="font-label-sm text-label-sm font-semibold tracking-wide">Field Resuscitation & Splinting</span><span className="font-label-sm text-label-sm opacity-80">11:58 AM • Shyambazar 5-Point Crossing</span></div><span className="font-label-sm text-label-sm bg-white/20 backdrop-blur-md px-2 py-0.5 rounded font-mono">22.6028N, 88.3719E</span></div>
          </div>
          <div className="bg-surface-container rounded-lg p-space-sm flex flex-col gap-1"><span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider font-semibold">Attending Vet Field Log</span><p className="font-body text-body text-on-surface">Pressure bandage applied to proximal tibial wound. Fluid resuscitation (500ml Ringer's Lactate) initiated. Patient responsive but in severe shock. Sedative withheld until hospital vitals confirmed.</p></div>
          <div className="grid grid-cols-3 gap-space-xs pt-1">
            {vitals.map(([l, v, s, c]) => <div key={l} className="bg-surface-container rounded-lg p-space-xs flex flex-col items-center text-center"><span className="font-label-sm text-label-sm text-on-surface-variant">{l}</span><span className={`font-title-sm text-title-sm font-bold ${c}`}>{v}</span><span className={`font-label-sm text-label-sm ${c}`}>{s}</span></div>)}
          </div>
        </Card>

        <Card className="!rounded-xl p-space-md flex flex-col gap-space-md">
          <div className="flex items-center justify-between"><div className="flex items-center gap-space-xs"><Icon n="timeline" c="text-primary text-[20px]" /><h3 className="font-title-sm text-title-sm text-on-surface">Rescue Lifecycle Protocol</h3></div><span className="font-label-sm text-label-sm bg-primary-container text-on-primary-container px-2 py-0.5 rounded-full font-semibold">Stage 0{cur + 1 > 9 ? 9 : cur + 1} of 10</span></div>
          <div className="relative flex flex-col gap-4 pl-6">
            <div className="absolute left-2.5 top-2 bottom-4 w-0.5 bg-outline" />
            <div className="absolute left-2.5 top-2 w-0.5 bg-primary transition-all" style={{ height: `${cur * 10 + 5}%` }} />
            {stages.map(([t, time, sub, subc], i) => {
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
          <div id="map-view" className="flex items-center justify-between"><div className="flex items-center gap-space-xs"><Icon n="map" c="text-primary text-[20px]" /><h3 className="font-title-sm text-title-sm text-on-surface">Live Transit Corridor</h3></div><span className="font-label-sm text-label-sm text-secondary font-semibold">2.4 km to Belgachia Apex OT</span></div>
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
          <button className="bg-surface-container hover:bg-surface-dim text-on-surface py-2.5 px-3 rounded-lg font-label text-label flex items-center justify-center gap-1.5"><Icon n="add_a_photo" c="text-[18px]" /><span>Upload Photo</span></button>
          <button className="bg-secondary-container hover:bg-secondary hover:text-on-secondary text-on-secondary-container py-2.5 px-3 rounded-lg font-label text-label flex items-center justify-center gap-1.5"><Icon n="notification_important" c="text-[18px]" /><span>Alert Belgachia OT</span></button>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------- app --------------------------------- */
function RescueMobileApp() {
  const [screen, setScreen] = useState("home");
  const [from, setFrom] = useState("home");

  // Loads the fonts and Material Symbols used by this view.
  useEffect(() => {
    const add = (href) => { if (!document.querySelector(`link[href="${href}"]`)) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; document.head.appendChild(l); } };
    add("https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap");
    add("https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200");
  }, []);

  const go = (s) => { setScreen(s); window.scrollTo(0, 0); };
  const open = () => { setFrom(screen); go("details"); };
  const stack = screen === "details";
  const soon = (l) => <div className="p-10 text-center text-on-surface-variant font-body">{l} is not available in this view yet. Use Home, Cases or Map.</div>;

  return (
    <div className="engions-mobile min-h-screen bg-stone-300">
      <style>{CSS}</style>
      <div className="relative w-full max-w-[430px] mx-auto min-h-screen bg-surface font-body text-on-surface antialiased">
        <Header onBack={stack ? () => go(from) : null} />
        <main className={`flex flex-col relative w-full bg-surface min-h-screen ${stack ? "pt-16" : "pt-28 pb-20"}`}>
          {screen === "home" && <Home open={open} />}
          {screen === "cases" && <Cases open={open} />}
          {screen === "map" && <MapView open={open} />}
          {screen === "details" && <Details />}
          {screen === "teams" && soon("Teams")}
          {screen === "more" && soon("More")}
        </main>
        {!stack && <BottomNav screen={screen} go={go} />}
      </div>
    </div>
  );
}

return RescueMobileApp;
})();

/* =============================== ENTRY ================================ */
export default function Ngo() {
  const isMobile = useIsMobile();
  return (
    <>
      {isMobile ? <MobileNgo /> : <DesktopNgo />}
      <AnikethAIAssistant />
    </>
  );
}
