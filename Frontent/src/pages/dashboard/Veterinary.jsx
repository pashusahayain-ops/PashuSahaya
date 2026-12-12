import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import LanguageSelector from "../../components/LanguageSelector.jsx";
import { downloadDesignedRegistryPdf } from "../../lib/reportPdf.js";
import { endSession } from "../../utils/endSession.js";
import { getSession } from "../../lib/session.js";
import {
  LayoutDashboard, ClipboardList, PawPrint, Stethoscope, Syringe, FileText, Pill, FlaskConical, Microscope, Siren, Megaphone, Activity, IdCard, Settings, LogOut, Globe2, Search, Download, Plus, AlertTriangle, MapPin, Building2, User, CheckCircle2, Clock, CircleDot, ChevronLeft, ChevronRight, ArrowRight, Printer, Snowflake, Bell, Droplets, Truck, CalendarDays, ShieldPlus, Menu, ShieldCheck, ClipboardCheck, ChevronDown, Home, FolderOpen, LayoutGrid, ArrowLeft, Phone, Navigation, X, Radio, Satellite, UserPlus, ShieldAlert, RefreshCw, Mic, Map as MapIcon, List, Hospital, Pencil, Wind, Scan, Users
} from "lucide-react";
import "./veterinary.css";

/* =========================================================================
 * Veterinary Dashboard — ONE file containing both views
 * -------------------------------------------------------------------------
 * Desktop -> full clinical portal (sidebar, tables, patient registry)
 * Mobile  -> phone UI (top bar, bottom tab nav, patients + emergency cases)
 *
 * The viewport is detected at runtime and switches live on resize.
 * ======================================================================= */

function downloadTextFile(filename, content, type = "text/plain;charset=utf-8;") {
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

/* ============================ SHARED UI KIT ============================ */
/* In-page feedback only — no native alert()/confirm() anywhere in this portal. */
function useVetToast() {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);
  const timers = useRef(new Map());

  const push = useCallback((title, message = "", tone = "info") => {
    const id = ++nextId.current;
    const entry = { id, title: String(title || ""), message: String(message || ""), tone: VET_TONES[tone] ? tone : "info" };
    setToasts((prev) => [...prev.slice(-2), entry]);
    const timer = setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
      timers.current.delete(id);
    }, 3800);
    timers.current.set(id, timer);
  }, []);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((t) => clearTimeout(t));
      pending.clear();
    };
  }, []);

  return { toasts, push };
}

const VET_TONES = {
  success: { bar: "#164430", icon: CheckCircle2 },
  error: { bar: "#b91c1c", icon: AlertTriangle },
  warn: { bar: "#b45309", icon: AlertTriangle },
  info: { bar: "#1d4ed8", icon: Bell },
};

function VetToasts({ toasts = [], mobile = false }) {
  if (!toasts.length) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed z-[90] flex flex-col gap-2 pointer-events-none ${mobile ? "bottom-24 inset-x-3 items-stretch" : "bottom-5 right-5 w-[340px] items-stretch"}`}
    >
      {toasts.map((t) => {
        const tone = VET_TONES[t.tone] || VET_TONES.info;
        const ToneIcon = tone.icon;
        return (
          <div key={t.id} className="pointer-events-auto flex items-start gap-2.5 rounded-xl bg-white px-3.5 py-3 shadow-2xl border border-stone-200" style={{ borderLeft: `4px solid ${tone.bar}` }}>
            <ToneIcon size={16} className="mt-0.5 shrink-0" style={{ color: tone.bar }} />
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-semibold leading-snug text-stone-900">{t.title}</p>
              {t.message && <p className="mt-0.5 text-[11px] leading-snug text-stone-500">{t.message}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function VetModal({ open, onClose, title, subtitle, children, footer, wide = false }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const previouslyFocused = document.activeElement;
    const t = setTimeout(() => closeRef.current?.focus(), 0);
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
      if (e.key === "Tab" && dialogRef.current) {
        const els = dialogRef.current.querySelectorAll('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])');
        if (!els.length) return;
        const first = els[0], last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
      if (previouslyFocused && typeof previouslyFocused.focus === "function") previouslyFocused.focus();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <button className="absolute inset-0 cursor-default bg-stone-950/45 backdrop-blur-[2px]" onClick={onClose} aria-label="Close dialog" tabIndex={-1} />
      <div ref={dialogRef} className={`relative flex max-h-[90vh] w-full ${wide ? "max-w-3xl" : "max-w-lg"} flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl`}>
        <div className="flex items-start justify-between gap-4 border-b border-stone-200 px-5 py-4">
          <div>
            <h2 className="text-[16px] font-semibold leading-snug text-stone-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[11px] leading-snug text-stone-500">{subtitle}</p>}
          </div>
          <button ref={closeRef} onClick={onClose} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-stone-200 text-stone-500 hover:bg-stone-50" aria-label="Close">
            <X size={15} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 text-[12px] text-stone-700">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-stone-200 bg-stone-50 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

function VetSheet({ open, onClose, title, subtitle, children, footer }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button className="absolute inset-0 cursor-default bg-stone-950/45 backdrop-blur-[2px]" onClick={onClose} aria-label="Close sheet" />
      <div className="relative flex max-h-[88vh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-3xl border border-stone-200 bg-[#faf9f6] shadow-2xl">
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded bg-stone-300" />
        <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-2">
          <div>
            <h2 className="text-[17px] font-semibold leading-snug text-stone-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[11px] leading-snug text-stone-500">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-stone-200 bg-white text-stone-500" aria-label="Close">
            <X size={15} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">{children}</div>
        {footer && <div className="border-t border-stone-200 bg-white px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
}

function ActionFormSheet({ open, onClose, title, subtitle, fields, submitLabel = "Submit", onSubmit }) {
  const initial = () => Object.fromEntries(fields.map((f) => [f.name, f.defaultValue ?? (f.type === "select" ? f.options[0] : "")]));
  const [values, setValues] = useState(initial);
  const [error, setError] = useState("");
  useEffect(() => {
    if (open) { setValues(initial()); setError(""); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const submit = () => {
    const missing = fields.find((f) => f.required && !String(values[f.name] || "").trim());
    if (missing) { setError(`${missing.label} is required.`); return; }
    setError("");
    onSubmit(values);
  };
  return (
    <VetSheet
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      footer={
        <button onClick={submit} className="w-full rounded-xl px-4 py-3 text-[13px] font-semibold text-white active:scale-[.99]" style={{ background: "#164430" }}>
          {submitLabel}
        </button>
      }
    >
      <div className="space-y-3 pt-1">
        {fields.map((f) => (
          <label key={f.name} className="block">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">
              {f.label}{f.required ? " *" : ""}
            </span>
            {f.type === "select" ? (
              <select
                value={values[f.name]}
                onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-[13px] outline-none focus:border-emerald-600"
              >
                {f.options.map((o) => <option key={o}>{o}</option>)}
              </select>
            ) : f.type === "textarea" ? (
              <textarea
                rows={3}
                value={values[f.name]}
                onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                placeholder={f.placeholder}
                className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-[13px] outline-none focus:border-emerald-600"
              />
            ) : (
              <input
                type={f.type || "text"}
                value={values[f.name]}
                onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                placeholder={f.placeholder}
                className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-[13px] outline-none focus:border-emerald-600"
              />
            )}
          </label>
        ))}
        {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-700">{error}</div>}
      </div>
    </VetSheet>
  );
}

/* ============================ DESKTOP VIEW ============================ */
const DesktopVeterinary = (() => {

const G = "#164430"; // clinic green
const GD = "#0f3323";

/* ----------------------------- data ----------------------------- */
const nav = [
  { group: "Clinical Operations", items: [
    { label: "Dashboard", icon: LayoutDashboard, active: true },
    { label: "Assigned Cases", icon: ClipboardList, badge: 5, badgeColor: "#2f6fd6" },
    { label: "Animal Records", icon: PawPrint },
    { label: "Veterinary Visits", icon: Stethoscope },
    { label: "Treatment Records", icon: FileText },
    { label: "Prescriptions", icon: Pill },
    { label: "Vaccination Registry", icon: Syringe },
  ]},
  { group: "Diagnostics & Lab", items: [
    { label: "Diagnostic Reports", icon: FlaskConical, badge: 2, badgeColor: "#d9822b" },
    { label: "Samples & Pathology", icon: Microscope },
  ]},
  { group: "Field & Network", items: [
    { label: "Rescue Coordination", icon: Siren },
    { label: "Public Health Advisories", icon: Megaphone },
  ]},
];
const utility = [
  { label: "Telemetry Alerts", icon: Activity },
  { label: "Dr. Profile (VCI Reg)", icon: IdCard },
  { label: "System Settings", icon: Settings },
  { label: "Sign Out", icon: LogOut },
];

const stats = [
  { label: "Assigned Cases", tag: "+3 today", tagStyle: "bg-emerald-50 text-emerald-700", value: "14", note: "Active in Ward Queue", target: "Assigned Cases" },
  { label: "Urgent Cases", tag: "Immediate Review", tagStyle: "bg-red-100 text-red-700", value: "03", note: "Critical Triage Alerts", red: true, target: "Rescue Coordination" },
  { label: "Today's Visits & Rounds", tag: "4 of 8 Done", tagStyle: "bg-stone-100 text-stone-600", value: "08", note: "4 completed • 4 pending", target: "Veterinary Visits" },
  { label: "Pending Reports & Labs", tag: "Awaiting Sign-off", tagStyle: "bg-amber-50 text-amber-700", value: "05", note: "2 pathology • 3 radiology", target: "Diagnostic Reports" },
];

const critical = [
  {
    id: "PS-2026-01482", species: "Canine (Indie Stray)", badge: "CODE RED", badgeStyle: "bg-red-600 text-white",
    icon: AlertTriangle, iconBox: "bg-red-50 text-red-600",
    condition: "Compound tibia-fibula fracture with severe active arterial hemorrhage. Secondary hypovolemic shock.",
    meta: [[MapPin, "Shyambazar 5-Point Crossing, Ward 12"], [Building2, "Unit: Belgharia Triage Unit 04"]],
    status: "Status: In Transit (ETA 8 mins)", statusStyle: "text-stone-700", StatusIcon: Clock,
    action: { label: "Open Urgent Dossier & Prep OT", icon: ShieldPlus, style: "bg-red-600 text-white border-red-600", target: "Rescue Coordination" },
  },
  {
    id: "PS-2026-01509", species: "Bovine (Indigenous Gir Cow)", badge: "URGENT FIELD ALERT", badgeStyle: "bg-amber-50 text-amber-700 border border-amber-300",
    icon: Bell, iconBox: "bg-amber-50 text-amber-600",
    condition: "Deep basal horn avulsion laceration, active myiasis (Maggot Wound Grade 2), mild pyrexia.",
    meta: [[MapPin, "VIP Road, Kestopur Bridge"], [User, "Assigned: Dr. Suniti Sen (Lead)"]],
    status: "Status: Field Stabilization Complete", statusStyle: "text-blue-700", StatusIcon: CheckCircle2,
    action: { label: "Review Telemetry & Prescribe", icon: FileText, style: "bg-white text-stone-800 border-stone-300", target: "Treatment Records" },
  },
  {
    id: "PS-2026-01514", species: "Feline (Domestic Cat)", badge: "TOXICOSIS", badgeStyle: "bg-red-600 text-white",
    icon: Droplets, iconBox: "bg-red-50 text-red-600",
    condition: "Suspected ethylene glycol ingestion; hypothermic (96.4°F), anuric, metabolic acidosis.",
    meta: [[MapPin, "CIT Road Scheme IV-M"], [Building2, "Salt Lake Poly OPD Desk"]],
    status: "Status: In ICU Cage 02", statusStyle: "text-amber-600", StatusIcon: Activity,
    action: { label: "View Stat Blood Gas Lab", icon: FlaskConical, style: "bg-[#164430] text-white border-[#164430]", target: "Diagnostic Reports" },
  },
];

const cases = [
  { id: "PS-2026-01482", species: "Canine", breed: "Street Dog", loc: "Shyambazar, W-12", cond: "Paw trauma & o...", pri: "Critical", status: "In Transit" },
  { id: "PS-2026-01509", species: "Bovine", breed: "Gir Cow", loc: "VIP Road N-bound", cond: "Deep horn lacer...", pri: "Urgent", status: "Stabilized" },
  { id: "PS-2026-01465", species: "Canine", breed: "Indie Stray", loc: "Baghbazar Circular Rail", cond: "Sarcoptic mang...", pri: "Routine", status: "OPD Follow-up" },
  { id: "PS-2026-01422", species: "Caprine", breed: "Bengal Goat", loc: "Rajarhat Main Rd", cond: "Ruminal tympan...", pri: "Urgent", status: "Observation" },
  { id: "PS-2026-01398", species: "Avian", breed: "Black Kite", loc: "Salt Lake Sector 1", cond: "Manja laceratio...", pri: "Normal", status: "Rehabilitation" },
];
const priStyle = {
  Critical: "bg-red-50 text-red-600 border-red-200",
  Urgent: "bg-amber-50 text-amber-700 border-amber-200",
  Routine: "bg-stone-50 text-stone-600 border-stone-200",
  Normal: "bg-stone-50 text-stone-600 border-stone-200",
};
const statusStyle = { Stabilized: "text-blue-700", Observation: "text-amber-600" };
const statusPill = {
  Stabilized: "bg-blue-50 text-blue-700 border-blue-200",
  Observation: "bg-amber-50 text-amber-700 border-amber-200",
  "In Transit": "bg-red-50 text-red-700 border-red-200",
  "OPD Follow-up": "bg-emerald-50 text-emerald-700 border-emerald-200",
  Rehabilitation: "bg-stone-50 text-stone-700 border-stone-200",
};

const schedule = [
  { time: "08:30 AM", state: "Done", title: "Veterinary Inpatient Rounds", desc: "Salt Lake Polyclinic Ward 3: 6 canines examined, post-op dressings changed.", icon: CheckCircle2 },
  { time: "10:15 AM", state: "Done", title: "Case Review & Tele-Triage", desc: "KMC Ward 12 rapid response telephone briefing with Dr. A. Roy.", icon: CheckCircle2 },
  { time: "12:00 PM", state: "ACTIVE", title: "Diagnostic Report Sign-off", desc: "3 hemograms & 1 fungal culture swab from Belgharia Ward.", icon: CircleDot, active: true },
  { time: "02:30 PM", state: "Upcoming", title: "Scheduled Minor Surgery", desc: "Wound debridement & pin fixation for Case #PS-2026-01482.", icon: Clock },
  { time: "04:00 PM", state: "Scheduled", title: "Anti-Rabies Outreach Review", desc: "Quarterly ward coverage review with Animal Husbandry Inspector.", icon: CalendarDays },
  { time: "05:30 PM", state: "Scheduled", title: "Mobile Vet Dispatch", desc: "Gaushala field inspection along Nadia rural fringe corridor.", icon: Truck },
];

const records = [
  { tag: "IN-WB-2026-8812", species: "Bovine", breed: "Gir Cow", owner: "Nadia Rural Dairy Co-op", dx: "Bovine Mastitis (Subclinical)", visit: "22 Oct 2026", by: "Dr. Sen", next: "5-day Ceftiofur course ..." },
  { tag: "IN-WB-2026-7490", species: "Canine", breed: "Indie Stray", owner: "Arjun Mukherjee (Civic Feeder)", dx: "Post-Rabies Prophylaxis & Castration", visit: "19 Oct 2026", by: "OPD-2", next: "Suture removal & notch..." },
  { tag: "IN-WB-2026-6104", species: "Caprine", breed: "Bengal Goat", owner: "Bikash Mondal (Livestock)", dx: "Enterotoxaemia prophylaxis", visit: "15 Oct 2026", by: "Field Camp", next: "Booster dose due in 14 ..." },
  { tag: "IN-WB-2026-9031", species: "Equine", breed: "Carriage Horse", owner: "Mohammed Salim (Hastings)", dx: "Tendon strain & hoof thrush", visit: "24 Oct 2026", by: "ER Desk", next: "CuSO4 bath & immobili..." },
];

/* --------------------------- components --------------------------- */
function Sidebar({ active, onSelect, collapsed = false, onToggle = () => {} }) {
  const Item = ({ it, onClick }) => (
    <button
      onClick={onClick}
      className={`vet-nav-item w-full flex items-center gap-3 px-3 py-2 rounded-md text-[13px] text-left transition-colors ${
        active === it.label ? "is-active bg-white/15 text-white font-medium shadow-sm" : "text-emerald-50/75 hover:bg-white/10 hover:text-white"
      }`}
    >
      <it.icon size={15} strokeWidth={1.75} />
      <span className="flex-1">{it.label}</span>
      {it.badge && (
        <span className="text-[10px] font-semibold text-white rounded-full w-5 h-5 grid place-items-center" style={{ background: it.badgeColor }}>
          {it.badge}
        </span>
      )}
    </button>
  );
  const Label = ({ children }) => (
    <div className="px-3 pt-5 pb-2 text-[10px] tracking-widest uppercase text-emerald-100/50">{children}</div>
  );
  return (
    <aside className={`vet-sidebar hidden md:flex shrink-0 flex-col justify-between text-white h-screen overflow-y-auto vet-scroll transition-all duration-300 ease-in-out ${collapsed ? "!w-0 !min-w-0 !p-0 !border-0 overflow-hidden -translate-x-full" : "w-[220px] lg:w-[260px]"}`}>
      <div className="p-4">
        <div className="flex items-center gap-2 pb-4 border-b border-white/10">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-300/30 to-emerald-600/30 ring-1 ring-white/15 grid place-items-center shadow-inner shrink-0"><PawPrint size={19} /></div>
          <div className="leading-tight min-w-0">
            <div className="text-[17px] font-semibold tracking-tight truncate">PashuSahay</div>
            <div className="text-[9px] tracking-[0.14em] text-emerald-100/55 uppercase truncate">Clinical Portal • VCI / DAHD</div>
          </div>
          <span className="ml-auto hidden xl:flex items-center gap-1 text-[9px] font-semibold text-emerald-200 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" /> LIVE
          </span>
          <button
            type="button"
            onClick={() => onToggle(true)}
            className="p-1 rounded-lg text-emerald-200/80 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            title="Collapse Sidebar (Ctrl+B)"
            aria-label="Collapse Navigation Sidebar"
          >
            <ChevronLeft size={16} />
          </button>
        </div>
        {nav.map((g) => (
          <div key={g.group}>
            <Label>{g.group}</Label>
            <div className="space-y-0.5">{g.items.map((it) => <Item key={it.label} it={it} onClick={() => onSelect(it.label)} />)}</div>
          </div>
        ))}
      </div>
      <div className="p-4 border-t border-white/10">
        <div className="mb-3 rounded-xl bg-white/5 border border-white/10 p-3">
          <div className="flex items-center gap-2 text-[10px] font-semibold text-emerald-200/80 uppercase tracking-wide">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" /> 24×7 Triage Active
          </div>
          <div className="text-[12px] text-white mt-1">1962 Control Room</div>
          <div className="text-[10px] text-emerald-100/50">Avg response 18 mins</div>
        </div>
        <Label>Utility &amp; System</Label>
        <div className="space-y-0.5">{utility.map((it) => <Item key={it.label} it={it} onClick={() => onSelect(it.label)} />)}</div>
      </div>
    </aside>
  );
}

function TopBar({ active = "Dashboard", query = "", onQuery, onSearch, onNotifications, onProfile, alertCount = 4, sidebarCollapsed = false, onToggleSidebar = () => {} }) {
  const user = getSession()?.user || null;

  const docName = user?.fullName || user?.name || "Dr. Suniti Sen, B.V.Sc & A.H., M.V.Sc";
  const docRole = user?.role === "VET" || user?.role === "BVSc Vet" ? "Sr. Veterinary Officer" : "Sr. Veterinary Officer";
  const docReg = "Reg #VCI-WB-2018-0941";
  const searchRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (mod && e.key.toLowerCase() === "b") {
        e.preventDefault();
        onToggleSidebar?.();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onToggleSidebar]);

  return (
    <header className="sticky top-0 z-30 shrink-0 h-16 bg-white/95 backdrop-blur-md border-b border-stone-200/90 px-4 lg:px-6 flex items-center justify-between gap-2 xl:gap-4 shadow-[0_2px_10px_rgba(0,0,0,0.03)] select-none">
      {/* Left: Clinical Gateway Breadcrumbs & Live Status Indicators */}
      <div className="flex items-center gap-3 lg:gap-4 min-w-0">
        {/* Sidebar Toggle Button */}
        <button
          type="button"
          onClick={onToggleSidebar}
          className="w-9 h-9 rounded-xl hover:bg-stone-100 border border-stone-200 text-stone-600 hover:text-emerald-800 flex items-center justify-center transition-all shadow-xs shrink-0"
          title={sidebarCollapsed ? "Show Sidebar (Ctrl+B)" : "Hide Sidebar (Ctrl+B)"}
          aria-label="Toggle Navigation Sidebar"
        >
          <Menu size={18} />
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-800 to-teal-950 text-white flex items-center justify-center shadow-xs">
            <Stethoscope size={16} className="text-emerald-300" />
          </div>
          <div className="flex items-center gap-1.5 leading-tight">
            <span className="hidden lg:inline text-xs font-bold text-stone-500 uppercase tracking-wider">
              Clinical Gateway
            </span>
            <span className="hidden lg:inline text-stone-300 text-sm">/</span>
            <span className="text-[14px] font-extrabold text-stone-900 tracking-tight">
              {active}
            </span>
          </div>
        </div>

      </div>

      {/* Right: Search, Language, Alerts, Doctor Profile */}
      <div className="flex items-center gap-2 xl:gap-3 shrink-0 min-w-0">
        {/* Command Search */}
        <label className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-stone-50 hover:bg-stone-100/80 focus-within:bg-white border border-stone-200 hover:border-stone-300 focus-within:border-emerald-600 focus-within:ring-4 focus-within:ring-emerald-500/10 text-stone-500 w-40 xl:w-64 2xl:w-72 shadow-xs transition-all">
          <Search size={14} className="text-stone-400 shrink-0" />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => onQuery && onQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && onSearch) onSearch(query); }}
            placeholder="Search animal records, tags, owners..."
            aria-label="Search animal records"
            className="bg-transparent outline-none text-xs w-full text-stone-800 placeholder:text-stone-400 font-medium"
          />
          <kbd className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-white border border-stone-200 text-stone-500 shadow-xs shrink-0 select-none">
            ⌘K
          </kbd>
        </label>

        {/* Multilingual Selector */}
        <LanguageSelector variant="desktop" theme="light" quickPillsClassName="hidden xl:flex" />

        {/* Notifications Alert Bell */}
        <button
          onClick={onNotifications}
          className="relative w-9 h-9 rounded-xl border border-stone-200 bg-stone-50/80 hover:bg-stone-100 grid place-items-center text-stone-600 hover:text-stone-900 transition-all shadow-xs"
          aria-label="Notifications"
          title="Clinical Alerts & Notifications"
        >
          <Bell size={16} />
          {alertCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-rose-600 text-white text-[9.5px] font-extrabold grid place-items-center ring-2 ring-white shadow-xs">
              {alertCount}
            </span>
          )}
        </button>

        {/* Divider */}
        <div className="hidden xl:block h-7 w-px bg-stone-200 mx-0.5" />

        {/* Clinician Profile Card */}
        <div
          onClick={onProfile}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onProfile?.(); } }}
          className="flex items-center gap-3 pl-1 pr-1.5 py-1 rounded-xl hover:bg-stone-50 border border-transparent hover:border-stone-200 transition-all cursor-pointer select-none group focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          role="button"
          tabIndex={0}
          aria-label="Open clinician credentials and profile"
          title="Open Clinician Credentials & Profile (VCI Reg)"
        >
          <div className="text-right leading-tight hidden xl:block">
            <div className="flex items-center justify-end gap-1.5">
              <span className="font-bold text-[13px] text-stone-900 group-hover:text-emerald-800 transition-colors">
                {docName}
              </span>
              <span className="px-1.5 py-0.5 text-[8.5px] font-extrabold rounded bg-emerald-100 text-emerald-800 border border-emerald-300 uppercase tracking-wider">
                VCI Verified
              </span>
            </div>
            <div className="flex items-center justify-end gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
              <span className="text-[10.5px] font-semibold text-stone-500 font-mono">
                {docRole} • {docReg}
              </span>
            </div>
          </div>
          <div className="relative flex items-center justify-center shrink-0">
            <div
              className="w-9 h-9 rounded-xl grid place-items-center text-white shadow-xs border border-emerald-700/30 group-hover:scale-105 transition-transform"
              style={{ background: "linear-gradient(135deg, #0f3323 0%, #164430 100%)" }}
            >
              <User size={16} className="text-emerald-200" />
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white shadow-xs" />
          </div>
        </div>

      </div>
    </header>
  );
}

function Stats({ onSelect }) {
  const icons = [ClipboardList, AlertTriangle, Stethoscope, FlaskConical];
  const theme = [
    { accent: "#2f8f5b", soft: "#eaf6ee", fill: "72%" },
    { accent: "#dc2626", soft: "#fef0f0", fill: "88%" },
    { accent: "#2563eb", soft: "#eef4ff", fill: "50%" },
    { accent: "#d97706", soft: "#fff6e8", fill: "62%" },
  ];
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {stats.map((s, i) => {
        const Icon = icons[i];
        const t = theme[i];
        return (
          <button
            key={s.label}
            type="button"
            onClick={() => onSelect(s.target)}
            className="vet-pro-stat"
            style={{ "--vet-stat-accent": t.accent, "--vet-stat-soft": t.soft }}
            aria-label={`Open ${s.target}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="vet-pro-stat-icon"><Icon size={16} strokeWidth={2} /></span>
                <span className="text-[10px] font-semibold tracking-[0.12em] uppercase text-stone-500 leading-tight">{s.label}</span>
              </div>
              <span className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${s.tagStyle}`}>{s.tag}</span>
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className={`vet-pro-stat-value ${s.red ? "is-alert" : ""}`}>{s.value}</span>
            </div>
            <div className="vet-pro-stat-foot">
              <span className="truncate">{s.note}</span>
              <span className="vet-pro-stat-track"><span style={{ width: t.fill }} /></span>
            </div>
          </button>
        );
      })}
    </div>
  );
}

function CriticalPanel({ notify, onNavigate }) {
  const [openCase, setOpenCase] = useState(null);
  return (
    <section className="vet-card rounded-xl border-red-200 overflow-hidden">
      <div className="vet-pro-critical-head flex items-center justify-between px-5 py-3">
        <div className="flex items-center gap-2.5 text-[14px] font-semibold text-white">
          <span className="w-7 h-7 rounded-lg bg-white/15 grid place-items-center"><AlertTriangle size={15} /></span>
          Critical Priority Triage &amp; Emergency Cases
          <span className="ml-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-red-700">{critical.length} Active</span>
        </div>
        <div className="hidden sm:flex items-center gap-1.5 text-[10px] font-bold tracking-wide text-red-100 uppercase">
          <span className="w-1.5 h-1.5 rounded-full bg-red-300 animate-pulse" /> High latency protocol active
        </div>
      </div>
      <div className="divide-y divide-stone-200">
        {critical.map((c, idx) => (
          <div key={c.id} className="vet-pro-critical-row flex flex-col md:flex-row md:items-center gap-4 px-5 py-4 hover:bg-red-50/25 border-l-red-400/70 transition-colors">
            <div className={`w-9 h-9 shrink-0 rounded-md grid place-items-center ${c.iconBox}`}><c.icon size={16} /></div>
            <div className="flex-1 min-w-0">
              <div className="vet-pro-case-index">Priority {String(idx + 1).padStart(2, "0")}</div>
              <div className="flex flex-wrap items-center gap-2 text-[13px] mt-0.5">
                <span className="font-semibold text-stone-900">Case #{c.id}</span>
                <span className="text-[10px] px-2 py-0.5 rounded border border-stone-300 text-stone-600">{c.species}</span>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded ${c.badgeStyle}`}>{c.badge}</span>
              </div>
              <p className="mt-1 text-[13px] text-stone-700"><span className="text-red-600 font-medium">Condition:</span> {c.condition}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-[11px] text-stone-600">
                {c.meta.map(([Icon, t]) => (
                  <span key={t} className="flex items-center gap-1.5"><Icon size={12} />{t}</span>
                ))}
              </div>
              <div className={`flex items-center gap-1.5 mt-1.5 text-[11px] ${c.statusStyle}`}><c.StatusIcon size={12} />{c.status}</div>
            </div>
            <button
              onClick={() => setOpenCase(c)}
              className={`shrink-0 flex items-center gap-2 px-4 py-2 rounded-md border text-[13px] font-medium hover:opacity-90 ${c.action.style}`}
            >
              <c.action.icon size={14} /> {c.action.label}
            </button>
          </div>
        ))}
      </div>
      <VetModal
        open={!!openCase}
        onClose={() => setOpenCase(null)}
        title={openCase ? `Critical Case #${openCase.id}` : ""}
        subtitle={openCase ? `${openCase.species} • ${openCase.badge}` : ""}
        footer={<>
          <button onClick={() => setOpenCase(null)} className="px-4 py-2 rounded-md border border-stone-300 text-[12px] font-medium text-stone-700 hover:bg-stone-100">Close</button>
          <button
            onClick={() => {
              notify(`${openCase.action.label} — case #${openCase.id}`, `Routed to ${openCase.action.target || "Assigned Cases"}.`, "success");
              setOpenCase(null);
              if (openCase.action.target && onNavigate) onNavigate(openCase.action.target);
            }}
            className="px-4 py-2 rounded-md text-[12px] font-semibold text-white"
            style={{ background: G }}
          >
            {openCase ? openCase.action.label : "Confirm"}
          </button>
        </>}
      >
        {openCase && (
          <div className="space-y-3">
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-[12px] text-red-900">{openCase.condition}</div>
            <div className="grid gap-2 sm:grid-cols-2">
              {openCase.meta.map(([Icon, t]) => (
                <div key={t} className="flex items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-[11px] text-stone-700"><Icon size={13} />{t}</div>
              ))}
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-stone-200 px-3 py-2 text-[11px] text-stone-700"><openCase.StatusIcon size={13} />{openCase.status}</div>
          </div>
        )}
      </VetModal>
    </section>
  );
}

function CasesTable({ notify }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("All Statuses");
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState(null);
  const pageSize = 3;
  const statuses = ["All Statuses", ...new Set(cases.map((c) => c.status))];
  const rows = useMemo(
    () =>
      cases.filter(
        (c) =>
          (filter === "All Statuses" || c.status === filter) &&
          `${c.id} ${c.species} ${c.breed} ${c.cond} ${c.loc}`.toLowerCase().includes(q.toLowerCase())
      ),
    [q, filter]
  );
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pagedRows = rows.slice((safePage - 1) * pageSize, safePage * pageSize);
  useEffect(() => { setPage(1); }, [q, filter]);
  const downloadCsv = () => {
    const header = ["Case ID", "Species", "Breed", "Location", "Condition", "Priority", "Status"];
    const body = rows.map((c) => [c.id, c.species, c.breed, c.loc, c.cond, c.pri, c.status]);
    const csv = [header, ...body].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "veterinary-assigned-cases.csv";
    a.click();
    URL.revokeObjectURL(url);
    notify("Ledger exported", `${rows.length} assigned cases written to veterinary-assigned-cases.csv`);
  };
  return (
    <section className="vet-card rounded-xl overflow-hidden">
      <div className="vet-pro-panel-head flex flex-wrap items-start justify-between gap-3 p-5">
        <div>
          <div className="vet-pro-eyebrow">Case Management</div>
          <h2 className="vet-pro-panel-title mt-1 leading-snug">Assigned Cases —<br />Clinical Ledger</h2>
          <p className="text-[11px] text-stone-500 mt-1 max-w-[220px]">Active caseload under supervisory watch of Dr. Suniti Sen</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2 px-3 py-2 border border-stone-200 rounded-md text-[12px] bg-stone-50 w-52">
            <Search size={13} className="text-stone-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter ID, species, symptom..." className="bg-transparent outline-none w-full" />
          </label>
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className="px-3 py-2 border border-stone-200 rounded-md text-[12px] bg-stone-50">
            {statuses.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="vet-table vet-pro-table w-full text-[12px] text-left">
          <thead>
            <tr className="border-y border-stone-200 text-[10px] uppercase">
              {["Case ID", "Animal Species", "Location", "Condition", "Priority", "Status", "Dossier"].map((h) => (
                <th key={h} className="px-4 py-2.5 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {pagedRows.map((c) => (
              <tr key={c.id} className="hover:bg-stone-50">
                <td className="px-4 py-3 font-medium text-stone-900 whitespace-nowrap">{c.id}</td>
                <td className="px-4 py-3">{c.species}<div className="text-[10px] text-stone-500">({c.breed})</div></td>
                <td className="px-4 py-3 text-stone-700">{c.loc}</td>
                <td className="px-4 py-3 text-stone-800">{c.cond}</td>
                <td className="px-4 py-3">
                  <span className={`text-[10px] font-medium px-2 py-1 rounded border ${priStyle[c.pri]}`}>{c.pri}</span>
                </td>
                <td className="px-4 py-3">
                  <span className={`text-[10px] font-medium px-2 py-1 rounded-full border ${statusPill[c.status] || "bg-stone-50 text-stone-700 border-stone-200"}`}>{c.status}</span>
                </td>
                <td className="px-4 py-3">
                  <button onClick={() => setDetail(c)} className="px-3 py-1.5 border border-stone-300 rounded text-[11px] text-stone-700 hover:bg-stone-100 whitespace-nowrap">Open</button>
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-stone-500">No cases match this filter. Clear the search or choose All Statuses.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-stone-200 text-[11px] text-stone-500">
        <span>Showing {pagedRows.length} of {rows.length} matching assigned cases</span>
        <button onClick={downloadCsv} className="flex items-center gap-2 text-stone-800 hover:underline"><Download size={13} /> Download Ledger Gazette (CSV)</button>
        <div className="flex items-center gap-2">
          <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={safePage <= 1} className="p-1.5 border border-stone-200 rounded disabled:opacity-40" aria-label="Previous page"><ChevronLeft size={12} /></button>
          <span>Page {safePage} of {pageCount}</span>
          <button onClick={() => setPage((p) => Math.min(pageCount, p + 1))} disabled={safePage >= pageCount} className="p-1.5 border border-stone-200 rounded disabled:opacity-40" aria-label="Next page"><ChevronRight size={12} /></button>
        </div>
      </div>
      <VetModal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? `Case Dossier • ${detail.id}` : ""}
        subtitle={detail ? `${detail.species} (${detail.breed}) • ${detail.loc}` : ""}
        footer={<>
          <button onClick={() => setDetail(null)} className="px-4 py-2 rounded-md border border-stone-300 text-[12px] font-medium text-stone-700 hover:bg-stone-100">Close</button>
          <button
            onClick={() => { notify("Case file opened", `${detail.id} • clinical timeline loaded`, "info"); setDetail(null); }}
            className="px-4 py-2 rounded-md text-[12px] font-semibold text-white"
            style={{ background: G }}
          >
            Open full case file
          </button>
        </>}
      >
        {detail && (
          <div className="space-y-3">
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3"><b>Condition:</b> {detail.cond}</div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-stone-200 px-3 py-2"><span className="text-stone-500">Priority:</span> <b>{detail.pri}</b></div>
              <div className="rounded-lg border border-stone-200 px-3 py-2"><span className="text-stone-500">Status:</span> <b>{detail.status}</b></div>
              <div className="rounded-lg border border-stone-200 px-3 py-2"><span className="text-stone-500">Location:</span> <b>{detail.loc}</b></div>
              <div className="rounded-lg border border-stone-200 px-3 py-2"><span className="text-stone-500">Species:</span> <b>{detail.species} ({detail.breed})</b></div>
            </div>
          </div>
        )}
      </VetModal>
    </section>
  );
}

function Schedule() {
  return (
    <aside className="vet-card rounded-xl">
      <div className="vet-pro-panel-head flex items-center justify-between p-5 border-b border-stone-200">
        <div>
          <div className="vet-pro-eyebrow">Duty Roster</div>
          <h2 className="vet-pro-panel-title mt-1">Today's Clinical Schedule</h2>
          <p className="text-[11px] text-stone-500 mt-0.5">Friday, 24 October 2026</p>
        </div>
        <span className="text-[10px] font-semibold px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">On Duty</span>
      </div>
      <ol className="vet-timeline p-5 space-y-4">
        {schedule.map((s) => (
          <li key={s.time} className="flex gap-3">
            <div className={`w-6 h-6 shrink-0 rounded-full grid place-items-center ${
              s.active ? "text-white" : s.state === "Done" ? "bg-emerald-50 text-emerald-600" : "bg-stone-50 text-stone-400 border border-stone-200"
            }`} style={s.active ? { background: G } : undefined}>
              <s.icon size={13} />
            </div>
            <div className={`flex-1 ${s.active ? "vet-pro-schedule-active p-3 -mt-1" : ""}`}>
              <div className="flex items-center justify-between text-[11px] text-stone-500">
                <span className={`font-semibold ${s.active ? "text-emerald-800" : "text-stone-700"}`}>{s.time}</span>
                <span className={s.active ? "vet-pro-active-chip text-[9px] font-bold px-1.5 py-0.5 rounded" : ""}>{s.state}</span>
              </div>
              <div className="text-[13px] font-medium text-stone-900 mt-0.5">{s.title}</div>
              <p className="text-[11px] text-stone-500 mt-0.5 leading-snug">{s.desc}</p>
            </div>
          </li>
        ))}
      </ol>
    </aside>
  );
}

function Registry({ query = "", notify }) {
  const [q, setQ] = useState(query);
  const [species, setSpecies] = useState("All Species");
  const [record, setRecord] = useState(null);
  const [masterOpen, setMasterOpen] = useState(false);
  useEffect(() => { setQ(query); }, [query]);
  const filtered = records.filter((r) => {
    const matchQ = `${r.tag} ${r.species} ${r.breed} ${r.owner} ${r.dx} ${r.next}`.toLowerCase().includes(q.toLowerCase());
    const matchSpecies = species === "All Species" || r.species === species;
    return matchQ && matchSpecies;
  });
  return (
    <section className="vet-card rounded-xl overflow-hidden">
      <div className="vet-pro-panel-head flex flex-wrap items-start justify-between gap-3 p-5">
        <div>
          <div className="vet-pro-eyebrow">Patient Registry</div>
          <h2 className="vet-pro-panel-title mt-1">Recent Animal Health Records &amp; Patient Registry</h2>
          <p className="text-[11px] text-stone-500 mt-1">Validated clinical histories, microchip IDs, and ongoing pharmacological regimens</p>
        </div>
        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-2 px-3 py-2 border border-stone-200 rounded-md text-[12px] bg-stone-50 w-60">
            <Search size={13} className="text-stone-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Microchip #, Tag ID, or Owner..." className="bg-transparent outline-none w-full" />
          </label>
          <select value={species} onChange={(e) => setSpecies(e.target.value)} className="px-3 py-2 border border-stone-200 rounded-md text-[12px] bg-stone-50 w-40">
            <option>All Species</option><option>Bovine</option><option>Canine</option><option>Caprine</option><option>Equine</option>
          </select>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="vet-table vet-pro-table w-full text-[12px] text-left">
          <thead>
            <tr className="border-y border-stone-200 text-[10px] uppercase">
              {["Animal ID / Tag #", "Species & Breed", "Caretaker / Reporter", "Primary Diagnosis", "Last Clinical Visit", "Next Action / Regimen", "Dossier"].map((h) => (
                <th key={h} className="px-4 py-2.5 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {filtered.map((r) => (
              <tr key={r.tag} className="hover:bg-stone-50">
                <td className="px-4 py-4 font-medium text-stone-900 whitespace-nowrap">{r.tag}</td>
                <td className="px-4 py-4">{r.species}<div className="text-[10px] text-stone-500">({r.breed})</div></td>
                <td className="px-4 py-4 text-stone-700">{r.owner}</td>
                <td className="px-4 py-4 text-stone-800">{r.dx}</td>
                <td className="px-4 py-4 whitespace-nowrap">{r.visit}<div className="text-[10px] text-stone-500">({r.by})</div></td>
                <td className="px-4 py-4 text-stone-700">{r.next}</td>
                <td className="px-4 py-4">
                  <button onClick={() => setRecord(r)} className="px-3 py-1.5 border border-stone-300 rounded text-[11px] text-stone-700 hover:bg-stone-100">Medical Record</button>
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-stone-500">No animal records match this filter.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-stone-200 bg-stone-50 text-[11px] text-stone-500">
        <span className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          Total active registered animals in jurisdiction: <b className="text-stone-700">3,428</b> • Stored in the local animal registry
        </span>
        <span>Displaying {filtered.length} of {records.length} admissions</span>
        <button onClick={() => setMasterOpen(true)} className="flex items-center gap-1.5 text-stone-800 font-medium hover:underline">View Complete Master Registry <ArrowRight size={12} /></button>
      </div>
      <VetModal
        open={!!record}
        onClose={() => setRecord(null)}
        title={record ? `Medical Record • ${record.tag}` : ""}
        subtitle={record ? `${record.species} (${record.breed}) • ${record.owner}` : ""}
        footer={<>
          <button onClick={() => setRecord(null)} className="px-4 py-2 rounded-md border border-stone-300 text-[12px] font-medium text-stone-700 hover:bg-stone-100">Close</button>
          <button onClick={() => {
            const lines = [
              "PashuSahay — Signed Clinical History",
              "",
              `Animal ID / Tag: ${record.tag}`,
              `Species & Breed: ${record.species} (${record.breed})`,
              `Caretaker / Reporter: ${record.owner}`,
              `Primary Diagnosis: ${record.dx}`,
              `Last Clinical Visit: ${record.visit}`,
              `Clinician: ${record.by}`,
              `Next Action / Regimen: ${record.next}`,
            ];
            downloadTextFile(`${record.tag}-clinical-history.txt`, lines.join("\r\n"));
            notify("Record exported", `${record.tag} • clinical history saved as a file`, "success");
            setRecord(null);
          }} className="px-4 py-2 rounded-md border border-stone-300 text-[12px] font-medium text-stone-700 hover:bg-stone-100"><Download size={13} className="inline mr-1" />Export</button>
          <button onClick={() => { notify("Follow-up scheduled", `${record.tag} added to tomorrow's clinical rounds`); setRecord(null); }} className="px-4 py-2 rounded-md text-[12px] font-semibold text-white" style={{ background: G }}>Schedule follow-up</button>
        </>}
      >
        {record && (
          <div className="space-y-3">
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3"><b>Primary diagnosis:</b> {record.dx}</div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-stone-200 px-3 py-2"><span className="text-stone-500">Last visit:</span> <b>{record.visit}</b></div>
              <div className="rounded-lg border border-stone-200 px-3 py-2"><span className="text-stone-500">Clinician:</span> <b>{record.by}</b></div>
              <div className="rounded-lg border border-stone-200 px-3 py-2"><span className="text-stone-500">Next action:</span> <b>{record.next}</b></div>
              <div className="rounded-lg border border-stone-200 px-3 py-2"><span className="text-stone-500">Caretaker:</span> <b>{record.owner}</b></div>
            </div>
          </div>
        )}
      </VetModal>
      <VetModal
        open={masterOpen}
        onClose={() => setMasterOpen(false)}
        title="Complete Master Registry"
        subtitle="National INAPH-linked animal registry • Kolkata district scope"
        wide
        footer={<button onClick={() => setMasterOpen(false)} className="px-4 py-2 rounded-md text-[12px] font-semibold text-white" style={{ background: G }}>Close registry</button>}
      >
        <div className="grid gap-3 sm:grid-cols-3">
          {[["Registered animals", "3,428"], ["Active clinical records", "126"], ["Vaccination coverage", "91%"]].map(([l, v]) => (
            <div key={l} className="rounded-xl border border-stone-200 bg-stone-50 p-4"><div className="text-[10px] uppercase tracking-wide text-stone-500">{l}</div><div className="mt-1 text-[24px] font-semibold text-stone-900">{v}</div></div>
          ))}
        </div>
        <div className="mt-4 overflow-hidden rounded-lg border border-stone-200">
          <table className="vet-table w-full text-left text-[12px]">
            <thead><tr className="bg-stone-50 text-[10px] uppercase text-stone-500"><th className="px-3 py-2">Animal ID</th><th className="px-3 py-2">Species</th><th className="px-3 py-2">Caretaker</th><th className="px-3 py-2">Diagnosis</th></tr></thead>
            <tbody className="divide-y divide-stone-100">
              {records.map((r) => <tr key={r.tag}><td className="px-3 py-2 font-medium text-stone-900">{r.tag}</td><td className="px-3 py-2">{r.species}</td><td className="px-3 py-2">{r.owner}</td><td className="px-3 py-2">{r.dx}</td></tr>)}
            </tbody>
          </table>
        </div>
      </VetModal>
    </section>
  );
}

/* --------------------------- section pages --------------------------- */
const treatmentRows = [
  ["PS-2026-01482", "Canine (Indie Stray)", "Tibia-fibula fracture + arterial bleed", "Debridement, pin fixation, IV fluids", "Dr. Suniti Sen", "OT Scheduled"],
  ["PS-2026-01509", "Bovine (Gir Cow)", "Horn avulsion + myiasis Grade 2", "Wound lavage, Ceftiofur, fly strike dressing", "Dr. Suniti Sen", "Field Stabilized"],
  ["PS-2026-01422", "Caprine (Bengal Goat)", "Ruminal tympany", "Trocarization, anti-bloat therapy", "Dr. A. Roy", "Observation"],
  ["PS-2026-01398", "Avian (Black Kite)", "Manja wing laceration", "Surgical repair, antibiotic cover", "Dr. S. Roy", "Rehabilitation"],
];
const prescriptionRows = [
  ["RX-2026-8841", "Bovine (Gir Cow)", "Ceftiofur 1g IM", "1g once daily × 5 days", "Dr. Suniti Sen", "Active"],
  ["RX-2026-8838", "Canine (Indie Stray)", "Meloxicam 0.2mg/kg", "SID × 3 days", "Dr. Suniti Sen", "Active"],
  ["RX-2026-8832", "Feline (Domestic Cat)", "IV Fluid Therapy (Normosol)", "20ml/kg bolus", "Dr. A. Roy", "Completed"],
  ["RX-2026-8829", "Caprine (Bengal Goat)", "Oxytetracycline LA", "20mg/kg IM once", "Dr. S. Roy", "Completed"],
];
const vaccinationRows = [
  ["IN-WB-2026-8812", "Bovine (Gir Cow)", "FMD Trivalent", "22 Oct 2026", "22 Apr 2027", "Completed"],
  ["IN-WB-2026-7490", "Canine (Indie Stray)", "Anti-Rabies", "19 Oct 2026", "19 Oct 2027", "Completed"],
  ["IN-WB-2026-6104", "Caprine (Bengal Goat)", "PPR (Peste des Petits Ruminants)", "15 Oct 2026", "15 Oct 2027", "Due in 14 days"],
  ["IN-WB-2026-9031", "Equine (Carriage Horse)", "Tetanus Toxoid", "24 Oct 2026", "24 Oct 2027", "Completed"],
];
const diagnosticRows = [
  ["LAB-2026-441", "Canine (Indie Stray)", "CBC + Biochemistry", "Blood", "Urgent", "Pending"],
  ["LAB-2026-438", "Bovine (Gir Cow)", "Fungal culture swab", "Skin scraping", "Routine", "Processing"],
  ["LAB-2026-435", "Feline (Domestic Cat)", "Blood gas + electrolytes", "Arterial blood", "Stat", "Reported"],
  ["LAB-2026-431", "Avian (Black Kite)", "Radiograph — wing", "X-Ray", "Routine", "Reported"],
];
const sampleRows = [
  ["SMP-2026-218", "Feline (Domestic Cat)", "Urine", "24 Oct 2026", "Pathology", "Processing"],
  ["SMP-2026-216", "Bovine (Gir Cow)", "Skin scraping", "24 Oct 2026", "Microbiology", "Culture growth"],
  ["SMP-2026-211", "Canine (Indie Stray)", "EDTA whole blood", "23 Oct 2026", "Hematology", "Completed"],
  ["SMP-2026-208", "Caprine (Bengal Goat)", "Faecal swab", "23 Oct 2026", "Parasitology", "Completed"],
];
const advisoryRows = [
  ["Rabies Prevention Protocol", "Wash bite wounds with soap for 15 minutes and report to the nearest ARDD unit immediately.", "Public Health", "High"],
  ["Lumpy Skin Disease Alert", "Ring vaccination active in Ward 12–28. Report suspected nodules to the district control room.", "Epidemic", "Critical"],
  ["Avian Influenza Biosecurity", "Avoid handling dead wild birds; use PPE and notify the animal husbandry inspector.", "Biosecurity", "Medium"],
  ["Heat Stress Advisory", "Provide shade and electrolyte water for livestock during peak afternoon temperatures.", "Seasonal", "Low"],
];
const alertRows = [
  ["TEL-2026-091", "Critical triage case in transit", "PS-2026-01482 • ETA 8 mins", "Critical", "2m ago"],
  ["TEL-2026-090", "Lab result ready for sign-off", "LAB-2026-435 • Blood gas", "High", "14m ago"],
  ["TEL-2026-088", "Vaccination stock below threshold", "FMD Trivalent • 42 doses left", "Medium", "32m ago"],
  ["TEL-2026-085", "Field team check-in overdue", "Belgharia Triage Unit 04", "Medium", "1h ago"],
];

function SimpleTable({ columns, rows }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
      <table className="vet-table vet-pro-table w-full text-[12px] text-left">
        <thead>
          <tr className="border-b border-stone-200 text-[10px] uppercase">
            {columns.map((h) => <th key={h} className="px-4 py-2.5 font-medium whitespace-nowrap">{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {rows.map((r, i) => (
            <tr key={i} className="hover:bg-stone-50">
              {r.map((c, j) => <td key={j} className="px-4 py-3 text-stone-700">{c}</td>)}
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={columns.length} className="px-4 py-8 text-center text-stone-500">No records found.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

const moduleKicker = {
  "Assigned Cases": "Case Management",
  "Animal Records": "Patient Registry",
  "Veterinary Visits": "Scheduling & Rounds",
  "Treatment Records": "Clinical Records",
  Prescriptions: "Pharmacy & Medication",
  "Vaccination Registry": "Immunization",
  "Diagnostic Reports": "Laboratory",
  "Samples & Pathology": "Pathology",
  "Rescue Coordination": "Field Operations",
  "Public Health Advisories": "Public Health",
  "Telemetry Alerts": "Live Telemetry",
  "Dr. Profile (VCI Reg)": "Credentials",
  "System Settings": "Workstation",
};

function SectionHeader({ title, subtitle }) {
  return (
    <div className="vet-pro-section">
      <div className="vet-pro-eyebrow">{moduleKicker[title] || "Clinical Module"} • Kolkata District</div>
      <h1>{title}</h1>
      <p className="max-w-2xl">{subtitle}</p>
    </div>
  );
}

function SectionView({ active, query = "", notify, acked = {}, onAck, onAckAll }) {
  if (active === "Assigned Cases") {
    return <div className="space-y-5"><SectionHeader title="Assigned Cases" subtitle="Active caseload under supervisory watch of Dr. Suniti Sen." /><CasesTable notify={notify} /></div>;
  }
  if (active === "Animal Records") {
    return <div className="space-y-5"><SectionHeader title="Animal Records" subtitle="Validated clinical histories, microchip IDs and ongoing pharmacological regimens." /><Registry query={query} notify={notify} /></div>;
  }
  if (active === "Veterinary Visits") {
    return <div className="space-y-5"><SectionHeader title="Veterinary Visits" subtitle="Today's inpatient rounds, tele-triage reviews and field visit schedule." /><Schedule /></div>;
  }
  if (active === "Treatment Records") {
    return <div className="space-y-5"><SectionHeader title="Treatment Records" subtitle="Active and completed treatment protocols across the current duty rotation." /><SimpleTable columns={["Case ID", "Animal", "Diagnosis", "Protocol", "Veterinarian", "Status"]} rows={treatmentRows} /></div>;
  }
  if (active === "Prescriptions") {
    return <div className="space-y-5"><SectionHeader title="Prescriptions" subtitle="Digital prescriptions issued with VCI registration and dosage regimens." /><SimpleTable columns={["Rx ID", "Animal", "Drug", "Dosage", "Prescriber", "Status"]} rows={prescriptionRows} /></div>;
  }
  if (active === "Vaccination Registry") {
    return <div className="space-y-5"><SectionHeader title="Vaccination Registry" subtitle="INAPH-linked vaccination history and upcoming booster schedule." /><SimpleTable columns={["Animal Tag", "Animal", "Vaccine", "Last Dose", "Next Due", "Status"]} rows={vaccinationRows} /></div>;
  }
  if (active === "Diagnostic Reports") {
    return <div className="space-y-5"><SectionHeader title="Diagnostic Reports" subtitle="Radiology, hematology and pathology reports awaiting clinical sign-off." /><SimpleTable columns={["Lab ID", "Animal", "Test", "Sample", "Priority", "Status"]} rows={diagnosticRows} /></div>;
  }
  if (active === "Samples & Pathology") {
    return <div className="space-y-5"><SectionHeader title="Samples & Pathology" subtitle="Sample collection, processing and laboratory result pipeline." /><SimpleTable columns={["Sample ID", "Animal", "Sample Type", "Collected", "Lab", "Status"]} rows={sampleRows} /></div>;
  }
  if (active === "Rescue Coordination") {
    return <div className="space-y-5"><SectionHeader title="Rescue Coordination" subtitle="Critical field emergencies requiring veterinary triage and dispatch." /><CriticalPanel notify={notify} /><CasesTable notify={notify} /></div>;
  }
  if (active === "Public Health Advisories") {
    return (
      <div className="space-y-5">
        <SectionHeader title="Public Health Advisories" subtitle="Statutory advisories and biosecurity directives issued to field units." />
        <SimpleTable columns={["Advisory", "Directive", "Category", "Priority"]} rows={advisoryRows} />
      </div>
    );
  }
  if (active === "Telemetry Alerts") {
    return <div className="space-y-5"><SectionHeader title="Telemetry Alerts" subtitle="Live clinical, laboratory and field telemetry alerts." /><TelemetryAlerts notify={notify} acked={acked} onAck={onAck} onAckAll={onAckAll} /></div>;
  }
  if (active === "Dr. Profile (VCI Reg)") {
    return (
      <div className="space-y-5">
        <SectionHeader title="Dr. Profile (VCI Reg)" subtitle="Veterinary Council of India registration and clinical credentials." />
        <div className="rounded-lg border border-stone-200 bg-white p-6 flex flex-col sm:flex-row gap-5 items-start">
          <div className="w-16 h-16 rounded-full grid place-items-center text-white text-[22px] font-semibold" style={{ background: G }}>SS</div>
          <div className="space-y-2 text-[13px]">
            <div className="text-[18px] font-semibold text-stone-900">Dr. Suniti Sen, B.V.Sc &amp; A.H., M.V.Sc</div>
            <div className="text-stone-600">Senior Veterinary Officer • Kolkata District Animal Health Node</div>
            <div className="grid sm:grid-cols-2 gap-x-10 gap-y-1 text-stone-700">
              <div><span className="text-stone-500">VCI Registration:</span> VCI-WB-2018-0941</div>
              <div><span className="text-stone-500">Specialization:</span> Large Animal Surgery</div>
              <div><span className="text-stone-500">Duty Station:</span> Salt Lake State Veterinary Polyclinic</div>
              <div><span className="text-stone-500">Contact:</span> 033-2337-4102</div>
            </div>
          </div>
        </div>
      </div>
    );
  }
  if (active === "System Settings") {
    return <SettingsPanel notify={notify} />;
  }
  return <div className="space-y-5"><SectionHeader title={active} subtitle="This clinical module is connected to the district animal health node." /><div className="rounded-lg border border-stone-200 bg-white p-8 text-center text-stone-500 text-[13px]">Module ready. Select another item from the left menu.</div></div>;
}

function TelemetryAlerts({ notify, acked = {}, onAck, onAckAll }) {
  const ack = (row) => {
    if (onAck) onAck(row);
    else notify("Alert acknowledged", `${row[0]} • ${row[1]}`);
  };
  const ackAll = () => {
    if (onAckAll) onAckAll();
    else notify("All telemetry alerts acknowledged", `${alertRows.length} alerts cleared from the clinical queue.`);
  };
  const remaining = alertRows.filter((r) => !acked[r[0]]).length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[12px] text-stone-500">{remaining} unacknowledged alert{remaining === 1 ? "" : "s"} in the clinical queue.</p>
        <button onClick={ackAll} disabled={!remaining} className="flex items-center gap-2 rounded-md border border-stone-300 bg-white px-4 py-2 text-[12px] font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-50">
          <CheckCircle2 size={14} /> Acknowledge all
        </button>
      </div>
      <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
        <table className="vet-table vet-pro-table w-full text-left text-[12px]">
          <thead>
            <tr className="border-b border-stone-200 text-[10px] uppercase">
              {["Alert ID", "Alert", "Reference", "Severity", "Time", "Action"].map((h) => <th key={h} className="whitespace-nowrap px-4 py-2.5 font-medium">{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {alertRows.map((r) => (
              <tr key={r[0]} className={acked[r[0]] ? "bg-emerald-50/40" : "hover:bg-stone-50"}>
                <td className="px-4 py-3 font-medium text-stone-900">{r[0]}</td>
                <td className="px-4 py-3 text-stone-800">{r[1]}</td>
                <td className="px-4 py-3 text-stone-600">{r[2]}</td>
                <td className="px-4 py-3"><span className={`rounded border px-2 py-0.5 text-[10px] font-medium ${r[3] === "Critical" ? "border-red-200 bg-red-50 text-red-700" : r[3] === "High" ? "border-amber-200 bg-amber-50 text-amber-700" : "border-stone-200 bg-stone-50 text-stone-600"}`}>{r[3]}</span></td>
                <td className="px-4 py-3 text-stone-600">{r[4]}</td>
                <td className="px-4 py-3">
                  {acked[r[0]] ? (
                    <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-700"><CheckCircle2 size={13} /> Acknowledged</span>
                  ) : (
                    <button onClick={() => ack(r)} className="rounded border border-stone-300 px-3 py-1.5 text-[11px] text-stone-700 hover:bg-stone-100">Acknowledge</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const VET_DEFAULT_PREFS = { telemetry: true, sms: true, autoSync: false, compact: false };
function SettingsPanel({ notify }) {
  const [prefs, setPrefs] = useState(() => {
    try { return { ...VET_DEFAULT_PREFS, ...JSON.parse(localStorage.getItem("vet_prefs") || "{}") }; }
    catch { return VET_DEFAULT_PREFS; }
  });
  const toggle = (k) => {
    const next = !prefs[k];
    const updated = { ...prefs, [k]: next };
    setPrefs(updated);
    try { localStorage.setItem("vet_prefs", JSON.stringify(updated)); } catch (e) { /* storage unavailable */ }
    const item = [
      ["telemetry", "Live telemetry alerts"],
      ["sms", "SMS escalation"],
      ["autoSync", "Local INAPH registry refresh"],
      ["compact", "Compact table density"],
    ].find(([key]) => key === k);
    notify(`${item[1]} ${next ? "enabled" : "disabled"}`, "Clinical workstation preferences saved.");
  };
  const items = [
    ["telemetry", "Live telemetry alerts", "Show critical case and lab alerts in the top bar."],
    ["sms", "SMS escalation", "Send SMS to the district control room for critical cases."],
    ["autoSync", "Local INAPH registry refresh", "Refresh animal records from local storage every 15 minutes."],
    ["compact", "Compact table density", "Show more rows in clinical tables."],
  ];
  return (
    <div className="space-y-5">
      <SectionHeader title="System Settings" subtitle="Clinical portal preferences for this workstation." />
      <div className="rounded-lg border border-stone-200 bg-white divide-y divide-stone-100">
        {items.map(([key, label, desc]) => (
          <div key={key} className="flex items-center justify-between gap-4 p-4">
            <div>
              <div className="text-[13px] font-medium text-stone-900">{label}</div>
              <div className="text-[11px] text-stone-500">{desc}</div>
            </div>
            <button
              onClick={() => toggle(key)}
              className={`w-11 h-6 rounded-full transition-colors relative ${prefs[key] ? "bg-emerald-700" : "bg-stone-300"}`}
              aria-pressed={prefs[key]}
              aria-label={`${label}: ${prefs[key] ? "on" : "off"}`}
              title={label}
            >
              <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${prefs[key] ? "left-[22px]" : "left-0.5"}`} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------- desktop action dialogs ------------------------- */
function DesktopIntakeModal({ open, onClose, notify }) {
  const blank = { animal: "", species: "Bovine", owner: "", location: "", priority: "Urgent", notes: "" };
  const [form, setForm] = useState(blank);
  const [error, setError] = useState("");
  useEffect(() => { if (open) { setForm(blank); setError(""); } }, [open]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = () => {
    if (!form.animal.trim() || !form.location.trim()) {
      setError("Animal ID / tag and incident location are required.");
      return;
    }
    notify("Clinical intake created", `${form.animal.trim()} • ${form.priority} priority queued for ${form.location.trim()}.`);
    onClose();
  };
  const input = "mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-[12px] outline-none focus:border-emerald-700";
  return (
    <VetModal
      open={open}
      onClose={onClose}
      title="New Clinical Intake / Tele-Triage"
      subtitle="Register a field or OPD case directly into the district triage queue."
      footer={<>
        <button onClick={onClose} className="px-4 py-2 rounded-md border border-stone-300 text-[12px] font-medium text-stone-700 hover:bg-stone-100">Cancel</button>
        <button onClick={submit} className="px-4 py-2 rounded-md text-[12px] font-semibold text-white" style={{ background: G }}>Create intake</button>
      </>}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block sm:col-span-2"><span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">Animal ID / Tag *</span><input value={form.animal} onChange={set("animal")} placeholder="e.g. ANM-008421 or IN-WB-2026-8812" className={input} /></label>
        <label className="block"><span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">Species</span><select value={form.species} onChange={set("species")} className={input}><option>Bovine</option><option>Canine</option><option>Caprine</option><option>Equine</option><option>Avian</option><option>Feline</option></select></label>
        <label className="block"><span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">Priority</span><select value={form.priority} onChange={set("priority")} className={input}><option>Critical</option><option>Urgent</option><option>Routine</option></select></label>
        <label className="block sm:col-span-2"><span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">Caretaker / Reporter</span><input value={form.owner} onChange={set("owner")} placeholder="Owner, feeder or field unit" className={input} /></label>
        <label className="block sm:col-span-2"><span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">Incident Location *</span><input value={form.location} onChange={set("location")} placeholder="Ward, landmark or GPS description" className={input} /></label>
        <label className="block sm:col-span-2"><span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">Clinical notes</span><textarea rows={3} value={form.notes} onChange={set("notes")} placeholder="Presenting signs, triage observations, field stabilization already given…" className={input} /></label>
      </div>
      {error && <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-700">{error}</div>}
    </VetModal>
  );
}

function NotificationsModal({ open, onClose, notify, onOpenAlerts, acked = {}, onAck }) {
  return (
    <VetModal
      open={open}
      onClose={onClose}
      title="Clinical Notifications"
      subtitle="Triage, laboratory and field telemetry alerts."
      footer={<>
        <button onClick={onClose} className="px-4 py-2 rounded-md border border-stone-300 text-[12px] font-medium text-stone-700 hover:bg-stone-100">Close</button>
        <button onClick={() => { onClose(); onOpenAlerts(); }} className="px-4 py-2 rounded-md text-[12px] font-semibold text-white" style={{ background: G }}>Open Telemetry Alerts</button>
      </>}
    >
      <div className="space-y-2">
        {alertRows.map((r) => (
          <div key={r[0]} className="flex items-start gap-3 rounded-xl border border-stone-200 p-3">
            <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ${r[3] === "Critical" ? "bg-red-50 text-red-600" : r[3] === "High" ? "bg-amber-50 text-amber-600" : "bg-stone-100 text-stone-600"}`}>
              {r[3] === "Critical" ? <Siren size={15} /> : <Bell size={15} />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-medium text-stone-900">{r[1]}</div>
              <div className="text-[11px] text-stone-500">{r[2]} • {r[4]}</div>
            </div>
            {acked[r[0]] ? (
              <span className="text-[10px] font-medium text-emerald-700">Acknowledged</span>
            ) : (
              <button onClick={() => (onAck ? onAck(r) : notify("Alert acknowledged", `${r[0]} • ${r[1]}`))} className="shrink-0 rounded border border-stone-300 px-2.5 py-1 text-[10px] font-medium text-stone-700 hover:bg-stone-100">Ack</button>
            )}
          </div>
        ))}
      </div>
    </VetModal>
  );
}

/* ----------------------------- page ----------------------------- */
function VeterinaryDashboard() {
  const [active, setActive] = useState("Dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [query, setQuery] = useState("");
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [acked, setAcked] = useState({});
  const { toasts, push } = useVetToast();
  const ackAlert = (row) => {
    setAcked((a) => ({ ...a, [row[0]]: true }));
    push("Alert acknowledged", `${row[0]} • ${row[1]}`);
  };
  const ackAllAlerts = () => {
    const next = {};
    alertRows.forEach((r) => { next[r[0]] = true; });
    setAcked(next);
    push("All telemetry alerts acknowledged", `${alertRows.length} alerts cleared from the clinical queue.`);
  };
  const handleSelect = (label) => {
    if (label === "Sign Out") {
      void endSession(window.location.origin + window.location.pathname);
      return;
    }
    setActive(label);
  };
  const runSearch = (term) => {
    const value = term.trim();
    if (!value) {
      setQuery("");
      push("Search cleared", "Type an animal ID, tag, case or owner to search the registry.", "info");
      return;
    }
    setQuery(value);
    setActive("Animal Records");
    push("Registry search applied", `Showing animal records matching “${value}”.`, "info");
  };
  return (
    <div className="vet-shell vet-desktop flex h-screen overflow-hidden text-stone-800" style={{ fontFamily: "'Inter', system-ui, sans-serif" }}>
      <Sidebar active={active} onSelect={handleSelect} collapsed={sidebarCollapsed} onToggle={setSidebarCollapsed} />
      <div className="flex-1 min-w-0 flex flex-col h-screen overflow-hidden">
        <TopBar
          active={active}
          query={query}
          onQuery={setQuery}
          onSearch={runSearch}
          onNotifications={() => setNotifOpen(true)}
          onProfile={() => setActive("Dr. Profile (VCI Reg)")}
          alertCount={alertRows.filter((r) => !acked[r[0]]).length}
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={() => setSidebarCollapsed(!sidebarCollapsed)}
        />
        <div className="flex-1 overflow-y-auto vet-scroll">
        <main className="p-4 lg:p-6 space-y-5 mx-auto max-w-[1400px] w-full">
          {active !== "Dashboard" ? <SectionView active={active} query={query} notify={push} acked={acked} onAck={ackAlert} onAckAll={ackAllAlerts} /> : (<>
          <div className="vet-pro-hero p-5 lg:p-6">
            <div className="relative flex flex-wrap items-start justify-between gap-5">
              <div className="min-w-0">
                <div className="flex items-center gap-2 vet-pro-kicker text-emerald-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Clinical Operations • Kolkata District
                </div>
                <div className="flex items-start gap-3 mt-2">
                  <span className="w-10 h-10 shrink-0 rounded-xl grid place-items-center text-emerald-200 shadow-sm" style={{ background: "linear-gradient(135deg, #1b5a3e 0%, #0f3323 100%)" }}>
                    <Stethoscope size={19} />
                  </span>
                  <div className="min-w-0">
                    <h1 className="vet-pro-title">Veterinary Clinical Dashboard</h1>
                    <p className="vet-pro-sub mt-1.5 max-w-2xl">
                      Inpatient triage, surgical schedule, diagnostic reviews, and assigned field emergency cases across Kolkata &amp; North 24 Parganas.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-4">
                  <span className="vet-pro-chip"><MapPin size={12} className="text-emerald-700" /> Ward 1–28 Grid</span>
                  <span className="vet-pro-chip vet-pro-chip-live"><span className="w-1.5 h-1.5 rounded-full bg-emerald-600" /> Shift A • On Duty</span>
                  <span className="vet-pro-chip"><CalendarDays size={12} className="text-emerald-700" /> Friday, 24 Oct 2026</span>
                  <span className="vet-pro-chip"><Activity size={12} className="text-emerald-700" /> District Node Synced</span>
                </div>
              </div>
              <div className="flex flex-col items-start sm:items-end gap-3 shrink-0">
                <div className="hidden sm:flex items-center gap-2 text-[10px] font-semibold text-emerald-800/80">
                  <ShieldCheck size={13} /> Secure clinical workspace
                </div>
                <div className="flex flex-wrap gap-2">
              <button onClick={() => {
                const d = new Date();
                const pad = (value) => String(value).padStart(2, "0");
                const fileStamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
                const downloaded = downloadDesignedRegistryPdf({
                  title: "DAILY CLINICAL REGISTRY",
                  subtitle: "Veterinary triage and clinical case snapshot - Kolkata District",
                  badge: "CLINICAL EXPORT",
                  identityLabel: "CLINICAL UNIT",
                  identity: {
                    name: "Veterinary Clinical Unit",
                    id: "Ward 1-28 / North 24 Parganas Grid",
                    jurisdiction: "Kolkata District Veterinary Services",
                    helpline: "1962 / 033-2286-1000",
                  },
                  cases: records.map((record) => ({ ...record, src: "Clinical registry", status: "Clinical follow-up" })),
                  advisories: [
                    ["Triage priority", "Critical trauma and suspected rabies cases are escalated to the district control room before routine OPD intake."],
                    ["Cold-chain protocol", "Maintain anti-rabies vaccine storage between 2 and 8 degrees C and log every temperature excursion."],
                    ["Dispatch note", "Ambulance units must confirm GPS lock and receiving polyclinic bed before transit handover."],
                  ],
                  filename: `PashuSahay_Veterinary_Daily_Registry_${fileStamp}.pdf`,
                  footerLeft: "PashuSahay - Clinical Operations | Generated from today's triage registry",
                });
                push(
                  downloaded ? "Daily registry PDF downloaded" : "PDF download unavailable",
                  downloaded ? "A designed PDF copy of the current clinical registry was saved." : "This browser blocked the file download.",
                  downloaded ? "success" : "error"
                );
              }} className="vet-pro-btn-ghost">
                <Printer size={15} /> Export Daily Registry (PDF)
              </button>
              <button onClick={() => setIntakeOpen(true)} className="vet-pro-btn-primary">
                <Plus size={15} /> New Clinical Intake / Tele-Triage
              </button>
                </div>
              </div>
            </div>
          </div>

          <Stats onSelect={setActive} />
          <CriticalPanel notify={push} onNavigate={setActive} />

          <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-5 items-start">
            <CasesTable notify={push} />
            <Schedule />
          </div>

          <Registry notify={push} />
          </>)}
        </main>
        </div>
      </div>
      <DesktopIntakeModal open={intakeOpen} onClose={() => setIntakeOpen(false)} notify={push} />
      <NotificationsModal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        notify={push}
        onOpenAlerts={() => setActive("Telemetry Alerts")}
        acked={acked}
        onAck={ackAlert}
      />
      <VetToasts toasts={toasts} />
    </div>
  );
}

return VeterinaryDashboard;
})();

/* ============================= MOBILE VIEW ============================= */
const MobileVeterinary = (() => {

const G = "#164430";
const cx = (...a) => a.filter(Boolean).join(" ");

/* ------------------------------ data ------------------------------ */
const worklist = [
  { id: "CASE-VET-2026-0182", pri: "CRITICAL", priCls: "text-red-600", time: "12:30 PM", title: "Cattle (Gir Breed, Cow)", desc: "Suspected compound fracture & deep...", loc: "Barasat Ward 4, Dairy Cooperative", tag: "BOVINE", hue: "#b9854b", meta: "Assigned: Dr. Suniti Sen", state: "Awaiting Exam", stateCls: "text-amber-600", primary: true, done: false, emergency: true },
  { id: "CASE-VET-2026-0179", pri: "HIGH PRIORITY", priCls: "text-amber-600", time: "01:15 PM", title: "Canine (Indie Stray Rescue)", desc: "Parvovirus suspected • Severe...", loc: "Shyambazar 5-Point, Near Metro Gate 2", tag: "CANINE", hue: "#8aa6b8", meta: "Team: Field Unit 04 (Dr. P.K. Das)", state: "In Transit (8m)", stateCls: "text-blue-600", done: false },
  { id: "CASE-VET-2026-0165", pri: "ROUTINE", priCls: "text-stone-600 bg-stone-200 px-1.5 rounded", time: "02:45 PM", title: "Caprine (Black Bengal Goat)", desc: "Enterotoxaemia post-op examination &...", loc: "Rajarhat Community Pen 2", tag: "CAPRINE", hue: "#a89f8a", meta: "Assigned: Dr. Suniti Sen", state: "On Schedule", stateCls: "text-stone-500", done: false },
  { id: "CASE-VET-2026-0158", pri: "DONE", priCls: "text-emerald-700 bg-emerald-50 px-1.5 rounded", time: "11:15 AM", title: "Equine (Working Police Mount)", desc: "Hoof thrush debridement & tendon cold...", loc: "Maidan Mounted Police Paddock #3", tag: "EQUINE", hue: "#7a5a3c", meta: "Paravet Roy • Treatment Prescribed", state: "Record Signed", stateCls: "text-emerald-700", done: true },
];

const cases = [
  { id: "CASE-VET-2026-0182", anm: "ANM-008421", pri: "CRITICAL", color: "#c62828", title: "Bovine (Indigenous Gir Cow, Female, 4y)", cond: "Severe horn base avulsion with myiasis (Maggot Wound Grade 2) & high fever (39.8°C).", loc: "Barasat Ward 4, N ...", dist: "3.2 km away", who: "Dr. Suniti Sen (State Vet Officer)", badge: "Active Treatment", badgeCls: "bg-blue-50 text-blue-700", last: "Today, 10:45 AM", tags: ["emergency"], sec: ["Update Vitals", Activity], emergency: true },
  { id: "CASE-VET-2026-0179", anm: "ANM-007914", pri: "HIGH", color: "#d9822b", title: "Canine (Community Indie Dog, Male, Adult)", cond: "Right hindlimb carpal fracture, open wound, stabilized on-site with splint bandage.", loc: "Shyambazar Metr...", dist: "1.8 km away", who: "Field Unit 04 / Dr. P...", badge: "Minor OT Prep", badgeCls: "bg-amber-50 text-amber-700", last: "Yesterday, 04:30 PM", tags: ["emergency", "treatment"], sec: ["OT Prep Checklist", ClipboardCheck] },
  { id: "CASE-VET-2026-0165", anm: "ANM-006104", pri: "MEDIUM", color: "#2f6fd6", title: "Caprine (Bengal Goat, Female)", cond: "Enterotoxaemia prophylaxis & ruminal tympany recovery regimen.", loc: "Rajarhat Main Road", dist: "4.5 km away", who: "Dr. Suniti Sen", badge: "Follow-up Slated", badgeCls: "bg-stone-100 text-stone-600", last: "22 Oct 2026", tags: ["new"], sec: ["Prescription Log", FileText] },
  { id: "CASE-VET-2026-0158", anm: "ANM-009031", pri: "ROUTINE", color: "#9aa0a6", title: "Equine (Carriage Horse, Gelding)", cond: "Chronic bilateral hoof thrush & digital tendon strain with antiseptic dressing.", loc: "Hastings / Maidan ...", dist: "6.1 km away", who: "Paravet T. Roy (Su...", badge: "CuSO4 Regimen", badgeCls: "bg-emerald-100 text-emerald-700", last: "20 Oct 2026", tags: ["treatment"], sec: ["Field Report", FileText] },
];
const chips = [["all", "All (42)"], ["emergency", "Emergency (3)"], ["new", "New (5)"], ["treatment", "Under Treatment"]];
const priCls = { CRITICAL: "text-red-600", HIGH: "text-amber-700 bg-amber-50", MEDIUM: "text-blue-700 bg-blue-50", ROUTINE: "text-stone-600 bg-stone-100" };

const patientFilters = [["all", "All"], ["bovine", "Bovine"], ["canine", "Canine"], ["caprine", "Caprine"], ["equine", "Equine"], ["avian", "Avian"]];
const patientStats = [
  ["Registered", "3,428", "District INAPH", ""],
  ["Under Care", "26", "Active inpatients", "text-blue-700"],
  ["Vaccines Due", "19", "This cycle", "text-amber-700"],
  ["Critical", "03", "Immediate review", "text-red-600"],
];
const patients = [
  {
    tag: "ANM-008421", name: "Gauri", species: "Bovine", breed: "Indigenous Gir Cow", sex: "Female • 4 yrs",
    owner: "Barasat Ward 4 Dairy Co-op", dx: "Horn base avulsion with myiasis (Maggot Wound Grade 2)",
    last: "Today, 10:45 AM", next: "Daily dressing • Ceftiofur day 3", status: "Under Treatment",
    statusCls: "bg-blue-50 text-blue-700", hue: "#b9854b", critical: true,
    vitals: "39.8°C • 88 bpm • ~380 kg", plan: "Ceftiofur 4 mg/kg IM SID • wound lavage BID",
    vacc: "FMD booster due 05 Nov 2026",
  },
  {
    tag: "ANM-007914", name: "Kalu", species: "Canine", breed: "Community Indie Dog", sex: "Male • Adult",
    owner: "Arjun Mukherjee (Civic Feeder)", dx: "Right hindlimb carpal fracture, open wound",
    last: "Yesterday, 04:30 PM", next: "Splint review & X-ray in 3 days", status: "Stabilized",
    statusCls: "bg-amber-50 text-amber-700", hue: "#8aa6b8", critical: false,
    vitals: "38.9°C • 96 bpm • ~18 kg", plan: "Splint bandage • Meloxicam 0.2 mg/kg SID",
    vacc: "Anti-rabies given 19 Oct 2026",
  },
  {
    tag: "ANM-006104", name: "Rani", species: "Caprine", breed: "Black Bengal Goat", sex: "Female • 2 yrs",
    owner: "Bikash Mondal (Livestock)", dx: "Enterotoxaemia prophylaxis & ruminal tympany recovery",
    last: "22 Oct 2026", next: "Booster dose due 05 Nov 2026", status: "Follow-up",
    statusCls: "bg-stone-100 text-stone-600", hue: "#a89f8a", critical: false,
    vitals: "38.6°C • 78 bpm • ~24 kg", plan: "Enterotoxaemia booster • rumen stimulant",
    vacc: "ET vaccine booster due 05 Nov 2026",
  },
  {
    tag: "ANM-009031", name: "Badal", species: "Equine", breed: "Carriage Horse", sex: "Gelding • 9 yrs",
    owner: "Mohammed Salim (Hastings)", dx: "Bilateral hoof thrush & digital tendon strain",
    last: "20 Oct 2026", next: "CuSO4 bath • rest for 7 days", status: "Recovering",
    statusCls: "bg-emerald-100 text-emerald-700", hue: "#7a5a3c", critical: false,
    vitals: "37.9°C • 44 bpm • ~420 kg", plan: "CuSO4 hoof bath • cold hosing BID",
    vacc: "Tetanus booster due 18 Nov 2026",
  },
  {
    tag: "ANM-008112", name: "Tia", species: "Avian", breed: "Black Kite", sex: "Juvenile",
    owner: "Salt Lake Rescue Unit", dx: "Manja wing laceration, flight impairment",
    last: "18 Oct 2026", next: "Flight rehab assessment", status: "Rehabilitation",
    statusCls: "bg-sky-50 text-sky-800", hue: "#6b7f6a", critical: false,
    vitals: "41.2°C • 240 bpm • ~1.1 kg", plan: "Wound care • physiotherapy flights daily",
    vacc: "No routine vaccine scheduled",
  },
];

const steps = [
  ["Hemorrhage Control", "Heavy compressive sterile tourniquet placed above proximal tibial margin by citizen emergency feeder.", "COMPLETED"],
  ["Analgesia & Sedation", "IV Butorphanol / Xylazine standing sedative dose calculated for 380kg bovine.", "ADMINISTERING"],
  ["Rigid Limb Immobilization", "Custom heavy-duty Thomas splint & inflatable pneumatic support cuff pre-staged in Van 04.", "QUEUED"],
  ["IV Resuscitation (5L RL)", "Large bore 12G jugular catheter insertion for pressurized warm Ringers Lactate transit fluid infusion.", "QUEUED"],
];
const triggers = [
  ["Addl. Paravet Unit", "Request backup crew", UserPlus, "text-blue-600 bg-blue-50"],
  ["Pre-Alert Apex OT", "Belgachia Surg Room 1", Building2, "text-amber-700 bg-amber-50"],
  ["Order Whole Blood", "Stat Plasma Expanders", Droplets, "text-red-600 bg-red-50"],
  ["Police Corridor", "Traffic Escort VIP Road", ShieldAlert, "text-emerald-700 bg-emerald-50"],
];

/* ---------------------------- shared bits ---------------------------- */
const Card = ({ className, children }) => <div className={cx("bg-white rounded-2xl border border-stone-200/70 shadow-sm", className)}>{children}</div>;
const Btn = ({ className, children, ...p }) => <button className={cx("flex items-center justify-center gap-2 rounded-xl font-semibold text-[13px] active:scale-[.98] transition", className)} {...p}>{children}</button>;

function TopChrome({ onMenu, onBell, onProfile, onLanguage, onDistrict, onSync, syncing, district = "Kolkata", syncAt = "11:48 AM" }) {
  return (
    <div className="sticky top-0 z-20 bg-[#faf9f6]">
      <div className="flex items-center justify-between px-4 py-3">
        <button onClick={onMenu} aria-label="Open menu" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg active:bg-stone-200"><Menu size={22} /></button>
        <div className="flex min-w-0 flex-1 items-center justify-center gap-2 px-1">
          <div className="w-9 h-9 shrink-0 rounded-lg grid place-items-center text-white" style={{ background: G }}><PawPrint size={18} /></div>
          <div className="min-w-0 leading-tight"><div className="truncate text-[10px] font-bold tracking-wider">PASHUSAHAY</div><div className="truncate text-[15px] font-semibold">Veterinary</div></div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button onClick={onLanguage} aria-label="Language" title="22 official languages" className="grid h-9 w-9 place-items-center rounded-lg text-[11px] font-bold active:bg-stone-200" style={{ color: G }}>22<span className="sr-only">Languages</span></button>
          <button onClick={onBell} aria-label="Notifications" className="relative grid h-9 w-9 place-items-center rounded-lg active:bg-stone-200">
            <Bell size={20} /><span className="absolute -top-0.5 -right-0.5 bg-red-600 text-white text-[9px] font-bold rounded-full w-4 h-4 grid place-items-center">4</span>
          </button>
          <button onClick={onProfile} aria-label="Open profile" className="w-9 h-9 shrink-0 rounded-full grid place-items-center text-white active:opacity-80" style={{ background: G }}><User size={16} /></button>
        </div>
      </div>
      <button onClick={onDistrict} className="flex w-full items-center justify-between px-4 py-2 bg-sky-50 text-[11px] text-sky-900 active:bg-sky-100">
        <span className="flex items-center gap-1.5 font-semibold"><ShieldCheck size={13} /> DISTRICT VET AUTH — {district}</span>
        <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />Local <ChevronDown size={11} /></span>
      </button>
      <div className="flex items-center justify-between px-4 py-2 bg-amber-50 text-[11px] text-amber-900">
        <span className="flex items-center gap-1.5"><ClipboardCheck size={13} /> Field Mode • Local {syncAt} • 0 pending</span>
        <button onClick={onSync} disabled={syncing} className="font-bold underline underline-offset-2 disabled:opacity-60">
          {syncing ? "REFRESHING…" : "REFRESH"}
        </button>
      </div>
    </div>
  );
}

function BottomNav({ screen, go }) {
  const tabs = [["home", "Home", Home], ["cases", "Cases", FolderOpen], ["map", "Map", MapPin], ["patients", "Patients", PawPrint]];
  return (
    <nav className="fixed bottom-0 left-1/2 z-30 w-full max-w-[430px] -translate-x-1/2 bg-white border-t border-stone-200 grid grid-cols-4 pt-2 pb-3">
      {tabs.map(([k, label, Icon]) => (
        <button key={k} onClick={() => go(k)} className={cx("flex flex-col items-center gap-0.5 text-[11px]", screen === k ? "font-semibold" : "text-stone-500")} style={screen === k ? { color: G } : undefined}>
          <span className="relative"><Icon size={21} />{k === "cases" && <span className="absolute -top-1.5 -right-3 bg-red-600 text-white text-[9px] font-bold rounded-full w-4 h-4 grid place-items-center">12</span>}</span>
          {label}
        </button>
      ))}
    </nav>
  );
}

/* ------------------------------ HOME ------------------------------ */
function HomeScreen({ go, notify, district = "Kolkata" }) {
  const [tab, setTab] = useState("All");
  const [quickForm, setQuickForm] = useState(null);
  const [summary, setSummary] = useState(null);
  const list = worklist.filter((w) => tab === "All" || (tab === "Pending" ? !w.done : w.done));
  const census = [["Pending", "14", "Cases awaiting", "+3"], ["Critical", "03", "Immediate SOS", "●", true], ["Visits", "08", "Scheduled field", "4/8"], ["Under Care", "26", "Active inpatient"], ["Vaccines", "19", "Due this cycle"], ["Lab Tests", "05", "Serology pend."]];
  const quick = [["Intake Case", "New patient e...", Plus, "bg-[#164430] text-white"], ["Emergency SOS", "Mobile dispatc...", Siren, "bg-red-600 text-white"], ["Record Vaccine", "Rabies, FMD, ...", Syringe, "bg-white"], ["Lab Request", "Blood, swab & ...", FlaskConical, "bg-white"]];
  return (
    <div className="p-4 space-y-5">
      <Card className="p-3">
        <div className="flex justify-between text-[11px] font-semibold"><span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 bg-emerald-600 rounded-full" />{district.toUpperCase()} DISTRICT JURISDICTION</span><span className="px-2 rounded bg-stone-100 text-stone-500 font-normal">Live Feed</span></div>
        <div className="flex items-center gap-3 mt-3">
          <div className="w-14 h-14 rounded-lg bg-stone-300 grid place-items-center"><User size={24} className="text-stone-500" /></div>
          <div className="flex-1"><div className="font-semibold text-[14px]">Dr. Suniti Sen & Unit 0...</div><div className="text-[11px] text-stone-500">Sector 2 Barasat • Field G...</div></div>
          <div className="text-right text-[10px] text-stone-500"><div className="text-blue-700">Battery 88%</div>Local Cache OK</div>
        </div>
      </Card>

      <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-red-600 text-white grid place-items-center"><AlertTriangle size={18} /></div>
          <div className="flex-1"><div className="flex justify-between text-[10px] font-semibold text-red-600"><span>IMMEDIATE TRIAGE</span><span>T-04m</span></div><div className="text-[14px] font-semibold leading-snug">3 Critical Triage Alerts in District Queue</div><div className="text-[11px] text-stone-600">Barasat compound fracture, Shyambazar Par...</div></div>
        </div>
        <div className="flex items-center justify-between mt-3 gap-2">
          <Btn onClick={() => go("emergency")} className="bg-red-600 text-white px-3 py-2 text-[12px]">View Emergency Queue <ArrowRight size={13} /></Btn>
          <span className="text-[11px] text-red-600">Ambulance dispatched (Unit 02)</span>
        </div>
      </div>

      <section>
        <div className="flex justify-between text-[11px] font-semibold mb-2"><span>OPERATIONAL CENSUS (TODAY)</span><span className="font-normal text-stone-500">Updated 11:48 AM</span></div>
        <div className="grid grid-cols-3 gap-2.5">
          {census.map(([l, v, n, t, red]) => (
            <Card key={l} className={cx("p-3", red && "!bg-red-50 !border-red-200")}>
              <div className="flex justify-between text-[10px] text-stone-500"><span>{l}</span><span className={t === "●" ? "text-red-600" : "text-amber-600"}>{t}</span></div>
              <div className={cx("text-[26px] font-semibold leading-tight mt-1", red && "text-red-600")}>{v}</div>
              <div className="text-[10px] text-stone-500 leading-tight">{n}</div>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <div className="flex justify-between text-[11px] font-semibold mb-2"><span>FAST INSTITUTIONAL ACTIONS</span><span className="font-normal text-stone-500">One-Touch Form</span></div>
        <div className="grid grid-cols-2 gap-2.5">
          {quick.map(([t, s, Icon, cls]) => (
            <button
              key={t}
              onClick={() => {
                if (t === "Emergency SOS") { go("emergency"); return; }
                if (t === "Intake Case") setQuickForm("intake");
                if (t === "Record Vaccine") setQuickForm("vaccine");
                if (t === "Lab Request") setQuickForm("lab");
              }}
              className={cx("rounded-2xl p-3.5 text-left border border-stone-200/70 min-h-[72px] active:scale-[.99]", cls)}
            >
              <Icon size={20} className={cls.includes("white") && cls.includes("text-white") ? "" : "opacity-80"} />
              <div className="font-semibold text-[14px] mt-1.5">{t}</div><div className="text-[10px] opacity-70">{s}</div>
            </button>
          ))}
        </div>
      </section>

      <section>
        <div className="flex justify-between items-center mb-2"><h2 className="font-semibold text-[17px] flex items-center gap-2"><ClipboardCheck size={18} />Today's Worklist</h2><span className="text-[11px] text-stone-500">Friday, 24 Oct 2026</span></div>
        <div className="flex p-1 bg-stone-200/70 rounded-xl text-[12px] mb-3">
          {[["All", "All (8)"], ["Pending", "Pending (4)"], ["Completed", "Completed (4)"]].map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={cx("flex-1 py-1.5 rounded-lg", tab === k ? "bg-white font-semibold shadow-sm" : "text-stone-600")}>{l}</button>
          ))}
        </div>
        <div className="space-y-3">
          {list.map((w) => (
            <Card key={w.id} className="p-3.5">
              <div className="flex justify-between text-[10px] font-semibold"><span className="flex gap-2"><span className={w.priCls}>{w.pri}</span><span className="text-stone-500 font-normal">{w.id}</span></span><span className={w.priCls.split(" ")[0]}>{w.time}</span></div>
              <div className="flex gap-3 mt-2.5">
                <div className="relative w-[60px] h-[60px] rounded-lg overflow-hidden shrink-0" style={{ background: w.hue }}><span className="absolute bottom-0 inset-x-0 bg-black/50 text-white text-[8px] text-center py-0.5">{w.tag}</span></div>
                <div className="min-w-0"><div className="font-semibold text-[15px]">{w.title}</div><div className={cx("text-[12px]", w.primary ? "text-red-600" : "text-stone-500")}>{w.desc}</div><div className="text-[11px] text-stone-600 flex items-center gap-1 mt-0.5"><MapPin size={11} />{w.loc}</div></div>
              </div>
              <div className="flex justify-between items-center mt-2.5 px-2.5 py-1.5 bg-stone-50 rounded-lg text-[11px]"><span className="flex items-center gap-1.5">{w.id.endsWith("0179") ? <Truck size={13} /> : <Stethoscope size={13} />}{w.meta}</span><span className={cx("font-medium", w.stateCls)}>{w.state}</span></div>
              <div className="flex gap-2 mt-2.5">
                {w.done ? (
                  <Btn onClick={() => setSummary(w)} className="flex-1 bg-stone-100 py-2.5">View Clinical Summary <FileText size={14} /></Btn>
                ) : (
                  <Btn
                    onClick={() => { if (w.emergency) go("emergency"); else setSummary(w); }}
                    className={cx("flex-1 py-2.5", w.primary ? "text-white" : "bg-stone-200")}
                    style={w.primary ? { background: G } : undefined}
                  >
                    Open Case File <ArrowRight size={14} />
                  </Btn>
                )}
                {w.primary && <>
                  <Btn onClick={() => notify("Connecting call", `Dialling ${w.meta.replace("Assigned: ", "")} duty line…`, "info")} className="w-11 bg-stone-100" aria-label="Call field unit"><Phone size={15} /></Btn>
                  <Btn onClick={() => { notify("Navigation started", `Routing to ${w.loc}.`, "info"); go("map"); }} className="w-11 bg-stone-100" aria-label="Navigate to case"><Navigation size={15} /></Btn>
                </>}
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <div className="flex justify-between items-center mb-2"><h2 className="font-semibold text-[16px] flex items-center gap-2"><Navigation size={17} />Field Veterinary Radar</h2><button onClick={() => go("map")} className="text-[12px] text-blue-700">View Team Radar →</button></div>
        <Card className="p-3">
          <div className="flex justify-between text-[11px] text-stone-600"><span>Active Units: <b className="text-stone-900">5 of 8 teams deployed</b></span><span>District Coverage <b>82%</b></span></div>
          <button onClick={() => go("map")} className="relative mt-3 w-full h-28 rounded-xl bg-emerald-50 overflow-hidden text-left">
            <span className="absolute top-2 left-2 bg-white text-[10px] px-2 py-1 rounded-full">Kolkata North & South Sectors</span>
            <span className="absolute top-2 right-2 bg-red-600 text-white text-[10px] px-2 py-1 rounded-full">3 Emergencies Pinpointed</span>
            <span className="absolute bottom-2 left-2 right-2 bg-white text-[10px] px-2 py-1.5 rounded-full flex justify-between"><span>● Nearest Unit: VetMobile-03 (Alipore)</span><b className="text-blue-700">ETA 12m</b></span>
          </button>
        </Card>
      </section>

      <ActionFormSheet
        open={quickForm === "intake"}
        onClose={() => setQuickForm(null)}
        title="New Case Intake"
        subtitle="Create a field or OPD case in the district triage queue."
        submitLabel="Create case intake"
        fields={[
          { name: "animal", label: "Animal ID / Tag", required: true, placeholder: "ANM-008421" },
          { name: "species", label: "Species", type: "select", options: ["Bovine", "Canine", "Caprine", "Equine", "Avian", "Feline"] },
          { name: "owner", label: "Caretaker / Reporter", placeholder: "Owner or field unit" },
          { name: "location", label: "Location", required: true, placeholder: "Ward / landmark" },
          { name: "priority", label: "Priority", type: "select", options: ["Critical", "Urgent", "Routine"] },
          { name: "notes", label: "Clinical notes", type: "textarea", placeholder: "Presenting signs and field observations…" },
        ]}
        onSubmit={(v) => { notify("Case intake created", `${v.animal} • ${v.priority} priority queued at ${v.location}.`); setQuickForm(null); }}
      />
      <ActionFormSheet
        open={quickForm === "vaccine"}
        onClose={() => setQuickForm(null)}
        title="Record Vaccination"
        subtitle="Log a vaccine dose against an animal record."
        submitLabel="Save vaccination"
        fields={[
          { name: "animal", label: "Animal", type: "select", options: patients.map((p) => `${p.tag} — ${p.name}`) },
          { name: "vaccine", label: "Vaccine", type: "select", options: ["FMD Trivalent", "Anti-Rabies", "PPR", "Tetanus Toxoid", "Enterotoxaemia"] },
          { name: "date", label: "Date given", type: "date" },
          { name: "batch", label: "Batch / vial", placeholder: "e.g. FMD-WB-8821" },
          { name: "notes", label: "Notes", type: "textarea", placeholder: "Site, dose and any reaction…" },
        ]}
        onSubmit={(v) => { notify("Vaccination recorded", `${v.vaccine} logged for ${v.animal}.`); setQuickForm(null); }}
      />
      <ActionFormSheet
        open={quickForm === "lab"}
        onClose={() => setQuickForm(null)}
        title="Lab Request"
        subtitle="Raise a diagnostic request for the district laboratory."
        submitLabel="Send lab request"
        fields={[
          { name: "animal", label: "Animal", type: "select", options: patients.map((p) => `${p.tag} — ${p.name}`) },
          { name: "test", label: "Test", type: "select", options: ["CBC + Biochemistry", "Blood gas + electrolytes", "Fungal culture", "Radiograph", "Faecal examination"] },
          { name: "priority", label: "Priority", type: "select", options: ["Routine", "Urgent", "Stat"] },
          { name: "notes", label: "Clinical question", type: "textarea", placeholder: "What should the lab look for?" },
        ]}
        onSubmit={(v) => { notify("Lab request sent", `${v.test} • ${v.priority} priority for ${v.animal}.`); setQuickForm(null); }}
      />

      <VetSheet
        open={!!summary}
        onClose={() => setSummary(null)}
        title={summary ? summary.title : ""}
        subtitle={summary ? `${summary.id} • ${summary.loc}` : ""}
        footer={
          <button
            onClick={() => { notify("Case dossier opened", `${summary.id} • clinical timeline loaded`, "info"); setSummary(null); }}
            className="w-full rounded-xl px-4 py-3 text-[13px] font-semibold text-white"
            style={{ background: G }}
          >
            Open case dossier
          </button>
        }
      >
        {summary && (
          <div className="space-y-3 pb-1">
            <div className="rounded-xl border border-stone-200 bg-white p-3 text-[12px]"><b>Presenting complaint:</b> {summary.desc}</div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-lg border border-stone-200 bg-white p-2.5"><div className="text-stone-500">Priority</div><b>{summary.pri}</b></div>
              <div className="rounded-lg border border-stone-200 bg-white p-2.5"><div className="text-stone-500">Status</div><b>{summary.state}</b></div>
              <div className="rounded-lg border border-stone-200 bg-white p-2.5"><div className="text-stone-500">Time</div><b>{summary.time}</b></div>
              <div className="rounded-lg border border-stone-200 bg-white p-2.5"><div className="text-stone-500">Owner / unit</div><b>{summary.meta}</b></div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => notify("Connecting call", `Dialling ${summary.meta.replace("Assigned: ", "")} duty line…`, "info")} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-stone-100 py-2.5 text-[12px] font-medium"><Phone size={14} />Call</button>
              <button onClick={() => { setSummary(null); notify("Navigation started", `Routing to ${summary.loc}.`, "info"); go("map"); }} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-stone-100 py-2.5 text-[12px] font-medium"><Navigation size={14} />Navigate</button>
            </div>
          </div>
        )}
      </VetSheet>
    </div>
  );
}

/* ------------------------------ CASES ------------------------------ */
function CasesScreen({ go, notify, district = "Kolkata" }) {
  const [q, setQ] = useState("");
  const [chip, setChip] = useState("all");
  const [dossier, setDossier] = useState(null);
  const [intakeOpen, setIntakeOpen] = useState(false);
  const rows = cases.filter((c) => (chip === "all" || c.tags.includes(chip)) && `${c.id} ${c.anm} ${c.title} ${c.loc}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="p-4 pb-24 space-y-3">
      <Card className="p-4 flex justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[10px] font-semibold text-stone-600 flex items-center gap-1.5"><LayoutGrid size={12} />TRIAGE & CASE MANAGEMENT</div>
          <h1 className="text-[24px] font-semibold">Clinical Cases</h1>
          <div className="mt-2 flex items-center gap-2 px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-[12px] text-stone-600"><MapPin size={14} />District Scope: 42 Active Cases a... <b className="text-blue-700 text-[10px] ml-auto">{district.toUpperCase()}</b></div>
        </div>
        <button onClick={() => setIntakeOpen(true)} className="h-fit shrink-0 rounded-xl px-3 py-2 text-[11px] font-semibold text-white active:scale-95" style={{ background: G }}>+ New</button>
      </Card>
      <label className="flex items-center gap-2 px-3 py-3 bg-white border border-stone-200 rounded-2xl text-[13px]">
        <Search size={16} className="text-stone-500" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Case ID / Animal ID / Owner" className="flex-1 outline-none bg-transparent" />
        {q && <button onClick={() => setQ("")} aria-label="Clear search"><X size={15} /></button>}
      </label>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {chips.map(([k, l]) => (
          <button key={k} onClick={() => setChip(k)} className={cx("shrink-0 px-4 py-2 rounded-full text-[12px] border", chip === k ? "text-white border-transparent font-semibold" : k === "emergency" ? "bg-white text-red-600 border-red-200" : "bg-white border-stone-200")} style={chip === k ? { background: G } : undefined}>{l}</button>
        ))}
      </div>
      {rows.map((c) => (
        <Card key={c.id} className="p-4 relative overflow-hidden">
          <span className="absolute left-0 inset-y-0 w-1.5" style={{ background: c.color }} />
          <div className="flex justify-between items-center text-[11px]"><span className="flex items-center gap-2 font-semibold">{c.id}<span className="bg-stone-200 text-stone-600 font-normal px-1.5 rounded text-[10px]">{c.anm}</span></span><span className={cx("font-bold text-[10px] px-1.5 rounded", priCls[c.pri])}>{c.pri}</span></div>
          <div className="text-[16px] font-semibold mt-1.5 leading-snug">{c.title}</div>
          <div className="mt-2 p-3 bg-stone-50 rounded-xl text-[12px] text-stone-800"><b>Condition:</b> {c.cond}
            <div className="flex justify-between text-[11px] text-stone-600 mt-2"><span className="flex items-center gap-1"><MapPin size={12} />{c.loc}</span><span className="text-blue-700 flex items-center gap-1"><Navigation size={11} />{c.dist}</span></div>
          </div>
          <div className="flex justify-between items-center mt-2.5 text-[11px]"><span className="flex items-center gap-1.5"><Users size={13} />Assigned: {c.who}</span><span className={cx("px-2 py-0.5 rounded-full text-[10px] font-medium", c.badgeCls)}>{c.badge}</span></div>
          <div className="text-[11px] text-stone-600 flex items-center gap-1.5 mt-1"><Clock size={12} />Last Visit: {c.last}</div>
          <div className="flex gap-2 mt-3">
            <Btn onClick={() => setDossier(c)} className="flex-1 text-white py-3" style={{ background: G }}><FolderOpen size={15} />View Full Dossier</Btn>
            <Btn onClick={() => notify(`${c.sec[0]} opened`, `${c.id} • ${c.title}`, "info")} className="flex-1 bg-stone-200 py-3">{(() => { const SecIcon = c.sec[1]; return <SecIcon size={15} />; })()}{c.sec[0]}</Btn>
          </div>
        </Card>
      ))}
      {!rows.length && <p className="text-center text-[13px] text-stone-500 py-10">No cases match. Clear the search or pick All.</p>}
      <button onClick={() => notify("Retrying local refresh", "Checking 3 queued clinical reports in local storage…", "info")} className="flex w-full items-center gap-3 rounded-xl bg-amber-50 p-3 text-left text-[11px] active:bg-amber-100"><RefreshCw size={18} className="text-amber-700" /><div><b className="text-[10px] text-amber-800">FIELD TRIAGE ACTIVE</b><div>3 clinical reports queued in local storage… <span className="font-semibold underline">Retry local refresh</span></div></div></button>
      <Btn onClick={() => setIntakeOpen(true)} className="w-full text-white px-5 py-3.5 rounded-xl shadow-sm" style={{ background: G }}><Plus size={17} />+ New Case Intake</Btn>

      <ActionFormSheet
        open={intakeOpen}
        onClose={() => setIntakeOpen(false)}
        title="New Case Intake"
        subtitle="Create a field or OPD case in the district triage queue."
        submitLabel="Create case intake"
        fields={[
          { name: "animal", label: "Animal ID / Tag", required: true, placeholder: "ANM-008421" },
          { name: "species", label: "Species", type: "select", options: ["Bovine", "Canine", "Caprine", "Equine", "Avian", "Feline"] },
          { name: "owner", label: "Caretaker / Reporter", placeholder: "Owner or field unit" },
          { name: "location", label: "Location", required: true, placeholder: "Ward / landmark" },
          { name: "priority", label: "Priority", type: "select", options: ["Critical", "Urgent", "Routine"] },
          { name: "notes", label: "Clinical notes", type: "textarea", placeholder: "Presenting signs and field observations…" },
        ]}
        onSubmit={(v) => { notify("Case intake created", `${v.animal} • ${v.priority} priority queued at ${v.location}.`); setIntakeOpen(false); }}
      />

      <VetSheet
        open={!!dossier}
        onClose={() => setDossier(null)}
        title={dossier ? dossier.title : ""}
        subtitle={dossier ? `${dossier.id} • ${dossier.anm}` : ""}
        footer={
          <div className="flex gap-2">
            <button onClick={() => { notify("Calling owner", `Dialling the registered contact for ${dossier.anm}…`, "info"); }} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-stone-100 py-3 text-[12px] font-medium"><Phone size={14} />Call</button>
            <button onClick={() => { setDossier(null); notify("Navigation started", `Routing to ${dossier.loc}.`, "info"); go("map"); }} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-stone-100 py-3 text-[12px] font-medium"><Navigation size={14} />Navigate</button>
            <button onClick={() => { setDossier(null); if (dossier.emergency) go("emergency"); else notify("Case dossier opened", `${dossier.id} • clinical timeline loaded`, "info"); }} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl py-3 text-[12px] font-semibold text-white" style={{ background: G }}>Open</button>
          </div>
        }
      >
        {dossier && (
          <div className="space-y-3 pb-1">
            <div className="flex items-center justify-between rounded-xl border border-stone-200 bg-white p-3 text-[11px]"><span className="font-semibold">{dossier.anm}</span><span className={cx("rounded-full px-2 py-0.5 text-[10px] font-medium", dossier.badgeCls)}>{dossier.badge}</span></div>
            <div className="rounded-xl border border-stone-200 bg-white p-3 text-[12px]"><b>Condition:</b> {dossier.cond}</div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-lg border border-stone-200 bg-white p-2.5"><div className="text-stone-500">Priority</div><b>{dossier.pri}</b></div>
              <div className="rounded-lg border border-stone-200 bg-white p-2.5"><div className="text-stone-500">Distance</div><b>{dossier.dist}</b></div>
              <div className="rounded-lg border border-stone-200 bg-white p-2.5"><div className="text-stone-500">Assigned</div><b>{dossier.who}</b></div>
              <div className="rounded-lg border border-stone-200 bg-white p-2.5"><div className="text-stone-500">Last visit</div><b>{dossier.last}</b></div>
            </div>
            <div className="rounded-xl border border-stone-200 bg-white p-3 text-[11px]"><MapPin size={12} className="mr-1 inline" />{dossier.loc}</div>
          </div>
        )}
      </VetSheet>
    </div>
  );
}

/* ----------------------------- PATIENTS ----------------------------- */
function PatientsScreen({ notify, district = "Kolkata" }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [openId, setOpenId] = useState(null);
  const [view, setView] = useState("registry");
  const [vaccineFor, setVaccineFor] = useState(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const rows = patients.filter(
    (p) =>
      (filter === "all" || p.species.toLowerCase() === filter) &&
      `${p.tag} ${p.name} ${p.species} ${p.breed} ${p.owner} ${p.dx}`.toLowerCase().includes(q.toLowerCase())
  );
  return (
    <div className="p-4 pb-24 space-y-3">
      <Card className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] font-semibold text-stone-600 flex items-center gap-1.5"><PawPrint size={12} />PATIENT & ANIMAL REGISTRY</div>
            <h1 className="text-[24px] font-semibold">Animal Patients</h1>
          </div>
          <button onClick={() => setRegisterOpen(true)} className="h-fit shrink-0 rounded-xl px-3 py-2 text-[11px] font-semibold text-white active:scale-95" style={{ background: G }}>+ Register</button>
        </div>
        <div className="mt-2 flex items-center gap-2 px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-[12px] text-stone-600">
          <MapPin size={14} />District Scope: 3,428 registered animals
          <b className="text-blue-700 text-[10px] ml-auto">{district.toUpperCase()}</b>
        </div>
      </Card>

      <div className="flex p-1 bg-stone-200/70 rounded-xl text-[12px]">
        {[["registry", "Patient Registry"], ["emergency", "Emergency Cases"]].map(([k, l]) => (
          <button key={k} onClick={() => setView(k)} className={cx("flex-1 py-2 rounded-lg", view === k ? "bg-white font-semibold shadow-sm" : "text-stone-600")}>{l}</button>
        ))}
      </div>

      {view === "registry" && (<>
      <div className="grid grid-cols-2 gap-2.5">
        {patientStats.map(([l, v, n, cls]) => (
          <Card key={l} className="p-3">
            <div className="text-[10px] text-stone-500">{l}</div>
            <div className={cx("text-[22px] font-semibold leading-tight", cls)}>{v}</div>
            <div className="text-[10px] text-stone-500 leading-tight">{n}</div>
          </Card>
        ))}
      </div>

      <label className="flex items-center gap-2 px-3 py-3 bg-white border border-stone-200 rounded-2xl text-[13px]">
        <Search size={16} className="text-stone-500" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Animal ID / Name / Owner" className="flex-1 outline-none bg-transparent" />
        {q && <button onClick={() => setQ("")} aria-label="Clear search"><X size={15} /></button>}
      </label>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {patientFilters.map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className={cx("shrink-0 px-4 py-2 rounded-full text-[12px] border", filter === k ? "text-white border-transparent font-semibold" : "bg-white border-stone-200")} style={filter === k ? { background: G } : undefined}>{l}</button>
        ))}
      </div>

      {rows.map((p) => {
        const open = openId === p.tag;
        return (
          <Card key={p.tag} className="p-4">
            <div className="flex justify-between items-center text-[11px]">
              <span className="flex items-center gap-2 font-semibold">
                {p.tag}
                <span className="bg-stone-200 text-stone-600 font-normal px-1.5 rounded text-[10px]">{p.species}</span>
              </span>
              <span className={cx("px-2 py-0.5 rounded-full text-[10px] font-medium", p.statusCls)}>{p.status}</span>
            </div>

            <div className="flex gap-3 mt-3">
              <div className="relative w-[64px] h-[64px] rounded-lg overflow-hidden shrink-0" style={{ background: p.hue }}>
                <span className="absolute bottom-0 inset-x-0 bg-black/50 text-white text-[8px] text-center py-0.5">{p.species.toUpperCase()}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-[16px] leading-snug">
                  {p.name} <span className="text-[12px] font-normal text-stone-500">({p.breed})</span>
                </div>
                <div className="text-[11px] text-stone-600">{p.sex}</div>
                <div className="text-[11px] text-stone-600 flex items-center gap-1 mt-0.5"><Users size={11} />{p.owner}</div>
              </div>
              {p.critical && <span className="h-fit bg-red-50 text-red-600 text-[9px] font-bold px-1.5 py-0.5 rounded">CRITICAL</span>}
            </div>

            <div className="mt-2 p-3 bg-stone-50 rounded-xl text-[12px] text-stone-800"><b>Diagnosis:</b> {p.dx}</div>

            <div className="grid grid-cols-1 gap-1.5 mt-2 text-[11px] text-stone-600">
              <div className="flex items-center gap-1.5"><Clock size={12} />Last Visit: {p.last}</div>
              <div className="flex items-center gap-1.5"><Syringe size={12} />Next: {p.next}</div>
            </div>

            {open && (
              <div className="mt-2 p-3 rounded-xl border border-stone-200 bg-white space-y-1.5 text-[11px]">
                <div><span className="text-stone-500">Vitals:</span> <b>{p.vitals}</b></div>
                <div><span className="text-stone-500">Treatment plan:</span> {p.plan}</div>
                <div><span className="text-stone-500">Vaccination:</span> {p.vacc}</div>
              </div>
            )}

            <div className="flex gap-2 mt-3">
              <Btn onClick={() => setOpenId(open ? null : p.tag)} className="flex-1 text-white py-3" style={{ background: G }}>
                <FileText size={15} />{open ? "Hide Patient Record" : "Open Patient Record"}
              </Btn>
              <Btn onClick={() => setVaccineFor(p)} className="flex-1 bg-stone-200 py-3"><Syringe size={15} />Add Vaccination</Btn>
            </div>
          </Card>
        );
      })}

      {!rows.length && <p className="text-center text-[13px] text-stone-500 py-10">No patients match. Clear the search or pick another species.</p>}

      <div className="flex items-center gap-3 p-3 rounded-xl bg-sky-50 text-[11px]">
        <ShieldCheck size={18} className="text-sky-700" />
        <div><b className="text-[10px] text-sky-800">LOCAL REGISTRY READY</b><div>Patient registry stored in the local database.</div></div>
      </div>

      <Btn onClick={() => setRegisterOpen(true)} className="w-full text-white px-5 py-3.5 rounded-xl shadow-sm" style={{ background: G }}><Plus size={17} />+ Register New Patient</Btn>

      <ActionFormSheet
        open={!!vaccineFor}
        onClose={() => setVaccineFor(null)}
        title="Add Vaccination"
        subtitle={vaccineFor ? `${vaccineFor.tag} • ${vaccineFor.name}` : ""}
        submitLabel="Save vaccination"
        fields={[
          { name: "vaccine", label: "Vaccine", type: "select", options: ["FMD Trivalent", "Anti-Rabies", "PPR", "Tetanus Toxoid", "Enterotoxaemia"] },
          { name: "date", label: "Date given", type: "date" },
          { name: "batch", label: "Batch / vial", placeholder: "e.g. FMD-WB-8821" },
          { name: "notes", label: "Notes", type: "textarea", placeholder: "Site, dose and any reaction…" },
        ]}
        onSubmit={(v) => { notify("Vaccination recorded", `${v.vaccine} logged for ${vaccineFor.tag} — ${vaccineFor.name}.`); setVaccineFor(null); }}
      />

      <ActionFormSheet
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title="Register New Patient"
        subtitle="Add an animal to the district INAPH-linked registry."
        submitLabel="Register patient"
        fields={[
          { name: "tag", label: "Animal ID / Tag", required: true, placeholder: "ANM-00xxxx" },
          { name: "name", label: "Animal name", required: true, placeholder: "e.g. Gauri" },
          { name: "species", label: "Species", type: "select", options: ["Bovine", "Canine", "Caprine", "Equine", "Avian", "Feline"] },
          { name: "breed", label: "Breed", placeholder: "e.g. Indigenous Gir Cow" },
          { name: "owner", label: "Owner / caretaker", required: true, placeholder: "Name and contact" },
          { name: "notes", label: "Clinical notes", type: "textarea", placeholder: "Presenting condition or reason for registration…" },
        ]}
        onSubmit={(v) => { notify("Patient registered", `${v.name} (${v.tag}) added to the district registry.`); setRegisterOpen(false); }}
      />
      </>)}

      {view === "emergency" && <EmergencyScreen embedded back={() => setView("registry")} notify={notify} />}
    </div>
  );
}

/* ------------------------------- MAP ------------------------------- */
function MapScreen({ go, notify }) {
  const [view, setView] = useState("Map");
  const [q, setQ] = useState("Salt Lake Sector");
  const [layers, setLayers] = useState({ clinics: true, trauma: true, vans: true });
  const [pin, setPin] = useState(null);
  const pins = [
    [34, 33, "Trauma #0182", "bg-red-600", "trauma"],
    [52, 52, "Trauma #0179", "bg-red-600", "trauma"],
    [58, 17, "Van 04 (En route)", "bg-blue-600", "vans"],
    [80, 62, "Van 02", "bg-blue-600", "vans"],
    [24, 62, "Salt Lake Polyclinic", "bg-[#164430]", "clinics"],
    [70, 26, "Barasat Rural Clinic", "bg-[#164430]", "clinics"],
  ];
  const visible = pins.filter((p) => layers[p[4]]);
  const toggle = (k) => setLayers((l) => ({ ...l, [k]: !l[k] }));
  const typeLabel = (t) => (t === "clinics" ? "Veterinary polyclinic" : t === "vans" ? "Mobile veterinary unit" : "Critical trauma case");
  const pinSheet = (
    <VetSheet
      open={!!pin}
      onClose={() => setPin(null)}
      title={pin ? pin[2] : ""}
      subtitle={pin ? `${typeLabel(pin[4])} • live telemetry` : ""}
      footer={
        <div className="flex gap-2">
          <button onClick={() => notify("Connecting call", `Dialling ${pin[2]} control line…`, "info")} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-stone-100 py-3 text-[12px] font-medium"><Phone size={14} />Call</button>
          <button onClick={() => { notify("Navigation started", `Routing to ${pin[2]}.`, "info"); setPin(null); }} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl py-3 text-[12px] font-semibold text-white" style={{ background: G }}><Navigation size={14} />Navigate</button>
        </div>
      }
    >
      {pin && (
        <div className="space-y-3 pb-1 text-[12px]">
          <div className="flex items-center justify-between rounded-xl border border-stone-200 bg-white p-3"><span className="text-stone-500">Status</span><span className="flex items-center gap-1.5 font-semibold text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />Live • 10s telemetry</span></div>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-lg border border-stone-200 bg-white p-2.5"><div className="text-stone-500">Type</div><b>{typeLabel(pin[4])}</b></div>
            <div className="rounded-lg border border-stone-200 bg-white p-2.5"><div className="text-stone-500">ETA</div><b>{pin[4] === "trauma" ? "7 mins" : "On site"}</b></div>
          </div>
          <p className="rounded-xl border border-stone-200 bg-white p-3 text-stone-600">Live position streamed from the district veterinary telemetry grid. Use navigate to open turn-by-turn routing in the field map.</p>
        </div>
      )}
    </VetSheet>
  );
  return (
    <div>
      <div className="relative h-[380px] bg-[#eef1e8] overflow-hidden">
        <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 0 H18 Q10 40 22 100 H0Z" fill="#cfe3ee" />
          <g stroke="#fff" strokeWidth="1.4" fill="none"><path d="M0 40 H100" /><path d="M0 75 H100" /><path d="M30 0 V100" /><path d="M65 0 V100" /></g>
          <path d="M45 0 Q60 40 52 100" stroke="#e7d9a5" strokeWidth="1.8" fill="none" />
          <circle cx="76" cy="50" r="17" fill="#d9822b22" stroke="#d9822b" strokeDasharray="1.5 1.2" strokeWidth=".4" />
        </svg>
        <div className="absolute top-3 left-3 right-3 flex gap-2">
          <label className="flex-1 flex items-center gap-2 px-3 py-2.5 bg-white rounded-2xl shadow text-[13px]">
            <Search size={16} />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") notify("Map search applied", `Centred on “${q}” • ${visible.length} live units in view.`, "info"); }}
              placeholder="Search ward, clinic or unit"
              className="flex-1 outline-none min-w-0 bg-transparent"
            />
            <button onClick={() => notify("Voice search", "Listening for a ward, clinic or animal ID…", "info")} aria-label="Voice search"><Mic size={15} /></button>
          </label>
          <div className="flex p-1 bg-white rounded-xl shadow text-[12px]">
            {[["Map", MapIcon], ["List", List]].map(([k, Icon]) => <button key={k} onClick={() => setView(k)} className={cx("px-2.5 rounded-lg flex items-center gap-1", view === k && "text-white")} style={view === k ? { background: G } : undefined}><Icon size={13} />{k}</button>)}
          </div>
        </div>
        <div className="absolute top-16 left-3 flex gap-2 text-[11px]">
          <button onClick={() => toggle("clinics")} className={cx("px-3 py-1.5 rounded-full border", layers.clinics ? "text-white border-transparent" : "bg-white/80 text-stone-700 border-stone-200")} style={layers.clinics ? { background: G } : undefined}>Vet Polyclinics (6)</button>
          <button onClick={() => toggle("trauma")} className={cx("px-3 py-1.5 rounded-full border", layers.trauma ? "bg-white text-red-700 border-red-200" : "bg-white/60 text-stone-500 border-stone-200")}>● Trauma Cases (9)</button>
          <button onClick={() => toggle("vans")} className={cx("px-3 py-1.5 rounded-full border", layers.vans ? "bg-white text-blue-700 border-blue-200" : "bg-white/60 text-stone-500 border-stone-200")}>Vans (2)</button>
        </div>
        {view === "Map" ? visible.map((p) => (
          <button key={p[2]} onClick={() => setPin(p)} className="absolute -translate-x-1/2 text-center" style={{ left: `${p[0]}%`, top: `${p[1]}%` }}>
            <div className={cx("w-8 h-8 rounded-full grid place-items-center text-white mx-auto ring-4 ring-white/60 active:scale-95", p[3])}>{p[4] === "trauma" ? <AlertTriangle size={15} /> : p[4] === "vans" ? <Truck size={14} /> : <Hospital size={14} />}</div>
            <span className="text-[10px] bg-white/90 px-1.5 rounded">{p[2]}</span>
          </button>
        )) : (
          <div className="absolute inset-x-3 top-28 space-y-2 rounded-xl bg-white p-3 text-[12px]">
            {visible.map((p) => (
              <button key={p[2]} onClick={() => setPin(p)} className="flex w-full justify-between rounded-lg px-1 py-1.5 text-left active:bg-stone-50">
                <span>{p[2]}</span><span className="text-stone-500">Live</span>
              </button>
            ))}
            {!visible.length && <div className="py-2 text-center text-stone-500">No units match the active layers.</div>}
          </div>
        )}
        <span className="absolute left-3 bottom-3 text-[11px] bg-white px-2.5 py-1 rounded-full shadow">● Telemetry Live 10s</span>
        {view === "Map" && <button onClick={() => setPin(pins[4])} className="absolute right-3 top-[45%] bg-[#164430] text-white text-[11px] px-2.5 py-1.5 rounded-lg">Salt Lake Polyclinic</button>}
      </div>

      <div className="-mt-4 relative bg-white rounded-t-3xl px-5 pt-3 pb-24 shadow-[0_-4px_16px_rgba(0,0,0,.06)]">
        <div className="w-10 h-1 bg-stone-300 rounded mx-auto mb-4" />
        <div className="flex justify-between gap-3">
          <div><span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800"><CheckCircle2 size={13} />GOVT. 24X7 APEX HUB</span>
            <div className="mt-2"><span className="text-[11px] px-2 py-0.5 rounded bg-sky-50 text-sky-800">Ward 31 • Salt Lake</span></div></div>
          <div className="text-center px-3 py-2 bg-stone-100 rounded-xl h-fit"><div className="font-semibold text-[16px] flex items-center gap-1"><Navigation size={14} />1.8 km</div><div className="text-[11px] text-stone-500">6 mins ETA</div></div>
        </div>
        <h2 className="text-[22px] font-semibold leading-tight mt-1">Salt Lake State Veterinary Polyclinic</h2>
        <p className="text-[12px] text-stone-600">HB Block, Sector III, Bidhannagar, Kolkata 700106</p>

        <div className="mt-4 p-3 bg-stone-50 rounded-2xl">
          <div className="flex justify-between text-[11px] font-semibold"><span>LIVE CLINICAL STATUS</span><span className="text-emerald-700">● Ready for Admissions</span></div>
          <div className="grid grid-cols-3 gap-2 mt-2">
            {[["Duty Surgeons", "3 BVSc", "On Active Floor", ""], ["ICU Kennels", "6 Avail", "Total 12 Units", "text-blue-700"], ["Large Hoist", "Ready", "Bovine & Equi...", "text-amber-700"]].map(([a, b, c, k]) => (
              <div key={a} className="bg-white rounded-xl p-2.5 border border-stone-200/70"><div className="text-[10px] text-stone-500">{a}</div><div className={cx("text-[18px] font-semibold", k)}>{b}</div><div className="text-[10px] text-stone-500">{c}</div></div>
            ))}
          </div>
          <div className="flex items-center gap-3 mt-3">
            <div className="w-9 h-9 rounded-full bg-emerald-100 grid place-items-center"><Stethoscope size={16} /></div>
            <div className="flex-1 text-[12px]"><b className="text-[15px]">Dr. S. Roy</b><div className="text-stone-600">BVSc, MS (Surgery) • Chief Duty Vet</div></div>
            <span className="text-[11px] bg-sky-50 text-sky-800 rounded-lg px-2 py-1.5">Shift: 08:00 - 18:00</span>
          </div>
          <div className="flex flex-wrap gap-2 mt-3 text-[11px]">
            {[["Digital X-Ray", Scan], ["Minor OT 1 & 2", Hospital], ["Isolation Ward", ShieldAlert], ["Emergency O₂", Wind]].map(([l, Icon]) => <button key={l} onClick={() => notify(`${l} status`, "Facility is online and accepting cases.", "info")} className="flex items-center gap-1.5 px-2.5 py-1.5 bg-white rounded-lg border border-stone-200 active:bg-stone-100"><Icon size={13} />{l}</button>)}
          </div>
        </div>

        <Btn onClick={() => { notify("Emergency referral initiated", "Salt Lake Polyclinic has been pre-alerted for incoming trauma.", "success"); go("emergency"); }} className="w-full text-white py-4 mt-4 text-[15px]" style={{ background: G }}><Bell size={17} />Initiate Emergency Patient Referral <ArrowRight size={17} /></Btn>
        <div className="grid grid-cols-2 gap-3 mt-3">
          <Btn onClick={() => notify("Calling emergency desk", "Connecting to the Salt Lake Polyclinic 24×7 emergency desk…", "info")} className="bg-sky-50 text-stone-900 py-4 text-[15px]"><Phone size={16} className="text-sky-700" />Emergency Desk</Btn>
          <Btn onClick={() => notify("Van dispatched", "VetMobile-03 dispatched from Alipore • ETA 12 mins.", "success")} className="bg-stone-100 py-4 text-[15px]"><Navigation size={16} />Dispatch Van</Btn>
        </div>
      </div>
      {pinSheet}
    </div>
  );
}

/* ---------------------------- EMERGENCY ---------------------------- */
function EmergencyScreen({ back, embedded = false, notify }) {
  const [asked, setAsked] = useState({});
  const [note, setNote] = useState("Maintain bilateral jugular lines. If arterial spurting breaks through pressure dressing, apply proximal digital pressure to femoral artery and notify OT.");
  const [sent, setSent] = useState(false);
  const [tracking, setTracking] = useState("GPS");
  const [stepState, setStepState] = useState(() => steps.map((s) => s[2]));
  const doneSteps = stepState.filter((s) => s === "COMPLETED").length;
  const advanceStep = (i) => {
    setStepState((prev) => prev.map((s, idx) => {
      if (idx !== i) return s;
      if (s === "QUEUED") return "ADMINISTERING";
      if (s === "ADMINISTERING") return "COMPLETED";
      return "QUEUED";
    }));
  };
  return (
    <div className="pb-4">
      {!embedded && (
        <div className="sticky top-0 z-20 bg-white flex items-center justify-between px-4 py-3 border-b border-stone-200">
          <div className="flex items-center gap-3"><button onClick={back} aria-label="Back" className="grid h-8 w-8 place-items-center rounded-lg active:bg-stone-100"><ArrowLeft size={21} /></button><div className="w-8 h-8 rounded-lg grid place-items-center text-white" style={{ background: G }}><PawPrint size={16} /></div><b className="text-[16px]">Emergency Cases</b></div>
          <button onClick={() => notify("Triage officer", "Dr. Suniti Sen • VCI-WB-2018-0941 • Shift A", "info")} aria-label="Triage officer profile" className="w-8 h-8 rounded-full grid place-items-center text-white active:opacity-80" style={{ background: G }}><User size={15} /></button>
        </div>
      )}
      <div className="p-3 space-y-3">
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4">
          <div className="flex justify-between text-[10px]"><span className="bg-red-600 text-white font-bold px-2 py-1 rounded">● CRITICAL TRIAGE • LEVEL 1</span><span className="text-red-600 flex items-center gap-1"><Clock size={12} />18m ago</span></div>
          <div className="mt-3 flex gap-2 font-bold text-[16px] leading-snug"><Siren size={18} className="text-red-600 shrink-0 mt-0.5" />CODE RED • IMMEDIATE FIELD / OT STABILIZATION</div>
          <div className="text-[12px] mt-1">Triage Officer: <b>Dr. Suniti Sen (BVSc, PGD-Trauma)</b></div>
          <div className="flex justify-between text-[11px] text-red-700 mt-3"><span>Citizen Report #KOL-9924-E</span><span>Case UID: #VET-2026-0182</span></div>
        </div>

        <Card className="p-3">
          <div className="flex gap-3">
            <div className="relative w-[72px] h-[72px] rounded-lg bg-[#b9854b] shrink-0"><span className="absolute bottom-1 left-1 text-[9px] bg-black/60 text-white px-1 rounded">En Route</span></div>
            <div className="min-w-0"><div className="flex gap-2 items-center text-[11px]"><span className="bg-sky-50 text-sky-800 px-2 py-0.5 rounded">Bovine (Gir Cow)</span><span className="text-stone-500">Adult • ~380 kg</span></div><div className="font-semibold text-[15px] mt-1">VIP Road Incline Case</div><div className="text-[11px] text-stone-600">Kestopur Bridge Flyover Descendi... 22.5912° N, 88.4124° E • Geo-Verified</div></div>
          </div>
          <div className="mt-3 p-3 border border-red-200 rounded-xl text-[12px]"><b className="text-red-600 text-[11px] flex items-center gap-1.5"><AlertTriangle size={13} />TRAUMA ASSESSMENT</b>High-velocity vehicular impact. <span className="text-red-600 font-medium">Compound tibia-fibula fracture</span> of left hind extremity with active pulsatile hemorrhage, hypovolemic shock threat, extreme distress.</div>
        </Card>

        <Card className="p-3">
          <div className="flex justify-between items-center"><div className="flex gap-2"><Truck size={22} /><div><b className="text-[15px]">Ambulance Van 04</b><div className="text-[11px] text-stone-500">Hydraulic Bovine Lift Enabled</div></div></div><span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">● ETA 7 MINS</span></div>
          <div className="grid grid-cols-2 gap-2 mt-3 p-2.5 bg-stone-50 rounded-xl text-[11px]"><div><span className="text-stone-500">Primary Paravet</span><div className="font-medium text-[12px]">Arjun Mukherjee (Lead)</div></div><div><span className="text-stone-500">Pilot & Heavy Handler</span><div className="font-medium text-[12px]">Tapan Ghosh (Driver)</div></div></div>
          <div className="relative h-24 mt-3 rounded-xl bg-emerald-50 overflow-hidden"><span className="absolute left-3 bottom-2 text-[12px] font-semibold">42 km/h • Uttadanga Flyover</span><span className="absolute right-2 bottom-2 bg-[#164430] text-white text-[10px] px-2 py-1 rounded">Live GPS</span></div>
          <div className="grid grid-cols-2 gap-2 mt-3"><Btn onClick={() => notify("Radio channel open", "Van 04 • encrypted clinical channel is active.", "info")} className="bg-sky-50 py-3"><Radio size={15} />Radio Unit 04</Btn><Btn onClick={() => { const next = tracking === "GPS" ? "Satellite" : "GPS"; setTracking(next); notify("Tracking switched", `Van 04 now tracking via ${next}.`, "info"); }} className="bg-stone-200 py-3"><Satellite size={15} />Switch to {tracking === "GPS" ? "Satellite" : "GPS"}</Btn></div>
        </Card>

        <section>
          <div className="flex justify-between text-[11px] font-semibold mb-2 px-1"><span>IMMEDIATE ACTION TRIGGERS</span><span className="font-normal text-stone-500">1-Tap Protocol</span></div>
          <div className="grid grid-cols-2 gap-2.5">
            {triggers.map(([t, s, Icon, cls]) => (
              <button key={t} onClick={() => { const next = !asked[t]; setAsked((a) => ({ ...a, [t]: next })); notify(next ? `${t} requested` : `${t} request cancelled`, next ? s : "Removed from the active protocol.", next ? "info" : "warn"); }} className={cx("text-left bg-white rounded-xl p-3 border", asked[t] ? "border-emerald-500" : "border-stone-200")}>
                <span className={cx("w-8 h-8 rounded-lg grid place-items-center", cls)}><Icon size={16} /></span>
                <div className="font-semibold text-[13px] mt-1.5">{t}</div><div className={cx("text-[10px]", asked[t] ? "text-emerald-700 font-medium" : "text-stone-500")}>{asked[t] ? "Requested ✓" : s}</div>
              </button>
            ))}
          </div>
        </section>

        <Card className="p-3">
          <div className="flex justify-between items-center mb-2"><b className="text-[14px] flex items-center gap-2"><ClipboardCheck size={16} />Field Stabilization Protocol</b><span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">{doneSteps} of {steps.length} Complete</span></div>
          <div className="space-y-2">
            {steps.map(([t, d], i) => {
              const s = stepState[i];
              return (
                <button
                  type="button"
                  key={t}
                  onClick={() => advanceStep(i)}
                  className={cx("flex w-full gap-3 p-3 rounded-xl text-left text-[12px] active:scale-[.99]", s === "ADMINISTERING" ? "bg-sky-50 border border-sky-200" : "bg-stone-50")}
                >
                  <span className={cx("w-6 h-6 rounded-full grid place-items-center shrink-0 text-[11px]", s === "COMPLETED" ? "text-white" : s === "ADMINISTERING" ? "bg-blue-600 text-white" : "bg-stone-200")} style={s === "COMPLETED" ? { background: G } : undefined}>{s === "COMPLETED" ? <CheckCircle2 size={14} /> : i + 1}</span>
                  <div className="min-w-0 flex-1"><div className="flex justify-between gap-2"><b className="text-[13px]">Step {i + 1}: {t}</b><span className={cx("text-[9px] font-bold shrink-0", s === "COMPLETED" ? "text-emerald-700" : s === "ADMINISTERING" ? "text-blue-700" : "text-stone-500")}>{s}</span></div><p className="text-stone-600 mt-0.5">{d}</p><span className="mt-1 inline-block text-[9px] font-semibold text-stone-400">TAP TO ADVANCE</span></div>
                </button>
              );
            })}
          </div>
        </Card>

        <Card className="p-3 text-[12px]">
          <div className="flex justify-between items-center"><b className="text-[16px] leading-tight">Emergency Clinical<br />Directives</b><span className="text-[10px] text-stone-500">Doctor Command Input</span></div>
          <label className="block mt-3 text-[10px] font-semibold text-stone-500">DIRECTIVES FOR PARAVET ARJUN MUKHERJEE</label>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="w-full mt-1 p-3 rounded-xl bg-red-50/40 border border-red-200 outline-none text-[13px]" />
          <label className="block mt-3 text-[10px] font-semibold text-stone-500">DESIGNATED RECEIVING TRAUMA CENTER</label>
          <div className="mt-1 p-3 rounded-xl bg-sky-50 flex gap-2 items-center"><Building2 size={16} /><div className="flex-1"><b>WBUAFS Belgachia Apex OT</b><div className="text-[11px] text-stone-600">Kolkata Large Animal Surgical Wing</div></div></div>
          <label className="block mt-3 text-[10px] font-semibold text-stone-500">ASSIGNED ORTHOPEDIC CHIEF</label>
          <div className="mt-1 p-3 rounded-xl bg-stone-50 flex gap-2 items-center"><Stethoscope size={16} /><div className="flex-1"><b>Dr. S. Roy, BVSc, MS (Surg)</b><div className="text-[11px] text-stone-600">On-Standby • Surgical Bay 01 Ready</div></div><span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">READY</span></div>
        </Card>

        <div className="p-3 rounded-xl bg-stone-100 text-[12px]"><b className="text-[10px] text-stone-500">FIELD DISPATCH BROADCAST NOTE</b><p className="mt-1">"Local traffic constables have cordoned off VIP Road slow lane. Animal is conscious but recumbent. Street feeder Subhash-da is maintaining animal's head upright."</p></div>
      </div>

      <div className={cx("sticky z-20 bg-white border-t border-stone-200 p-3", embedded ? "bottom-[60px]" : "bottom-0")}>
        <Btn onClick={() => { setSent(true); notify("Surgical intake authorized", "OT 01 dispatched • Belgachia Apex Surgical Wing notified.", "success"); }} disabled={sent} className="w-full text-white py-3.5 text-[14px] disabled:opacity-80" style={{ background: sent ? "#2e7d4f" : G }}>{sent ? <><CheckCircle2 size={16} />Surgical Intake Authorized • OT Dispatched</> : <><Pencil size={15} />Authorize Surgical Intake & Dispatch OT</>}</Btn>
        <button onClick={() => notify("Escalation sent", "West Bengal State Directorate & Triage Desk notified.", "warn")} className="mx-auto mt-2 block text-center text-[11px] text-stone-600 underline underline-offset-2">Escalate to West Bengal State Directorate & Triage Desk</button>
      </div>
    </div>
  );
}

/* ------------------------------- app ------------------------------- */
function VeterinaryMobile() {
  const [screen, setScreen] = useState("home");
  const [prev, setPrev] = useState("home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [districtOpen, setDistrictOpen] = useState(false);
  const [district, setDistrict] = useState("Kolkata");
  const [syncing, setSyncing] = useState(false);
  const [syncAt, setSyncAt] = useState("11:48 AM");
  const { toasts, push } = useVetToast();
  const go = (s) => {
    if (s === "emergency" && screen !== "emergency") setPrev(screen);
    setMenuOpen(false);
    setScreen(s);
    window.scrollTo(0, 0);
  };
  const emergency = screen === "emergency";
  const signOut = () => {
    void endSession(window.location.origin + window.location.pathname);
  };
  const doSync = () => {
    if (syncing) return;
    setSyncing(true);
    window.setTimeout(() => {
      const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      setSyncAt(now);
      setSyncing(false);
      push("Local refresh complete", "Records checked in local storage • no cloud upload performed.");
    }, 900);
  };
  const menuItems = [["home", "Home", Home], ["cases", "Clinical Cases", FolderOpen], ["patients", "Animal Patients", PawPrint], ["map", "Field Map", MapPin], ["emergency", "Emergency Protocol", Siren]];
  const mobileAlerts = [
    ["Critical triage in transit", "PS-2026-01482 • ETA 8 mins", "critical"],
    ["Lab result ready for sign-off", "LAB-2026-435 • Blood gas", "high"],
    ["Vaccination stock below threshold", "FMD Trivalent • 42 doses left", "medium"],
    ["Field team check-in overdue", "Belgharia Triage Unit 04", "medium"],
  ];
  return (
    <div className="vet-mobile min-h-screen flex justify-center bg-stone-300" style={{ fontFamily: "'Inter', system-ui, sans-serif" }}>
      <div className="relative w-full max-w-[430px] min-h-screen bg-[#faf9f6] text-stone-900 flex flex-col">
        {!emergency && (
          <TopChrome
            onMenu={() => setMenuOpen(true)}
            onBell={() => setNotifOpen(true)}
            onLanguage={() => setLangOpen(true)}
            onProfile={() => setProfileOpen(true)}
            onDistrict={() => setDistrictOpen(true)}
            onSync={doSync}
            syncing={syncing}
            district={district}
            syncAt={syncAt}
          />
        )}
        <div className={cx("flex-1", !emergency && "pb-20")}>
          {screen === "home" && <HomeScreen go={go} notify={push} district={district} />}
          {screen === "cases" && <CasesScreen go={go} notify={push} district={district} />}
          {screen === "map" && <MapScreen go={go} notify={push} />}
          {screen === "patients" && <PatientsScreen notify={push} district={district} />}
          {emergency && <EmergencyScreen back={() => setScreen(prev)} notify={push} />}
        </div>
        {!emergency && <BottomNav screen={screen} go={go} />}

        <VetSheet open={menuOpen} onClose={() => setMenuOpen(false)} title="Clinical Menu" subtitle={`${district} district • Dr. Suniti Sen on duty`}>
          <div className="space-y-1.5 pb-2">
            {menuItems.map(([k, label, Icon]) => (
              <button key={k} onClick={() => go(k)} className={cx("flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left text-[13px]", screen === k ? "border-emerald-700 bg-emerald-50 font-semibold text-emerald-900" : "border-stone-200 bg-white")}>
                <Icon size={17} />{label}{screen === k && <CheckCircle2 size={15} className="ml-auto text-emerald-700" />}
              </button>
            ))}
            <button onClick={() => { setMenuOpen(false); setLangOpen(true); }} className="flex w-full items-center gap-3 rounded-xl border border-stone-200 bg-white px-3 py-3 text-left text-[13px]"><Globe2 size={17} />Language <span className="ml-auto text-[11px] text-stone-500">22 official languages</span></button>
            <button onClick={() => { setMenuOpen(false); push("Workstation settings", "Clinical preferences are available in the desktop portal.", "info"); }} className="flex w-full items-center gap-3 rounded-xl border border-stone-200 bg-white px-3 py-3 text-left text-[13px]"><Settings size={17} />Workstation Settings</button>
            <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-3 py-3 text-left text-[13px] font-medium text-red-700"><LogOut size={17} />Sign Out</button>
          </div>
        </VetSheet>

        <VetSheet
          open={notifOpen}
          onClose={() => setNotifOpen(false)}
          title="Notifications"
          subtitle="4 active telemetry and triage alerts"
          footer={<button onClick={() => { setNotifOpen(false); go("emergency"); }} className="w-full rounded-xl py-3 text-[13px] font-semibold text-white" style={{ background: G }}>Open emergency queue</button>}
        >
          <div className="space-y-2 pb-2">
            {mobileAlerts.map(([t, d, tone]) => (
              <button
                key={t}
                onClick={() => { setNotifOpen(false); if (tone === "critical") go("emergency"); else push("Alert acknowledged", `${t} • ${d}`, tone === "high" ? "warn" : "info"); }}
                className="flex w-full items-start gap-3 rounded-xl border border-stone-200 bg-white p-3 text-left active:bg-stone-50"
              >
                <span className={cx("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg", tone === "critical" ? "bg-red-50 text-red-600" : tone === "high" ? "bg-amber-50 text-amber-600" : "bg-stone-100 text-stone-600")}><Bell size={15} /></span>
                <span className="min-w-0 flex-1"><span className="block text-[12px] font-medium text-stone-900">{t}</span><span className="block text-[11px] text-stone-500">{d}</span></span>
                <ChevronRight size={15} className="mt-1 shrink-0 text-stone-400" />
              </button>
            ))}
          </div>
        </VetSheet>

        <VetSheet
          open={langOpen}
          onClose={() => setLangOpen(false)}
          title="Interface Language"
          subtitle="Official languages available on this device"
        >
          <div className="rounded-xl border border-stone-200 bg-white p-3">
            <LanguageSelector variant="full-grid" />
          </div>
        </VetSheet>

        <VetSheet
          open={profileOpen}
          onClose={() => setProfileOpen(false)}
          title="Dr. Suniti Sen"
          subtitle="Senior Veterinary Officer • Kolkata District Animal Health Node"
          footer={<button onClick={signOut} className="w-full rounded-xl border border-red-200 bg-red-50 py-3 text-[13px] font-medium text-red-700">Sign Out</button>}
        >
          <div className="space-y-3 pb-2">
            <div className="flex items-center gap-3 rounded-xl border border-stone-200 bg-white p-3">
              <div className="grid h-12 w-12 place-items-center rounded-full text-[16px] font-semibold text-white" style={{ background: G }}>SS</div>
              <div className="text-[11px]"><div className="text-[13px] font-semibold text-stone-900">B.V.Sc &amp; A.H., M.V.Sc</div><div className="text-stone-500">VCI-WB-2018-0941</div><div className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />Shift A • On Duty</div></div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              {[["Duty station", "Salt Lake Polyclinic"], ["Specialization", "Large Animal Surgery"], ["Contact", "033-2337-4102"], ["District", district]].map(([l, v]) => (
                <div key={l} className="rounded-lg border border-stone-200 bg-white p-2.5"><div className="text-stone-500">{l}</div><b>{v}</b></div>
              ))}
            </div>
            <button onClick={() => { setProfileOpen(false); push("Profile verified", "VCI registration active • credentials verified locally.", "success"); }} className="w-full rounded-xl bg-stone-100 py-2.5 text-[12px] font-medium">Verify VCI credentials</button>
          </div>
        </VetSheet>

        <VetSheet open={districtOpen} onClose={() => setDistrictOpen(false)} title="District Jurisdiction" subtitle="Switch the clinical scope for this field device.">
          <div className="space-y-1.5 pb-2">
            {["Kolkata", "North 24 Parganas", "Howrah"].map((d) => (
              <button key={d} onClick={() => { setDistrict(d); setDistrictOpen(false); push("District switched", `Clinical scope now ${d}.`, "info"); }} className={cx("flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left text-[13px]", district === d ? "border-emerald-700 bg-emerald-50 font-semibold text-emerald-900" : "border-stone-200 bg-white")}>
                <MapPin size={16} />{d}{district === d && <CheckCircle2 size={15} className="ml-auto text-emerald-700" />}
              </button>
            ))}
          </div>
        </VetSheet>

        <VetToasts toasts={toasts} mobile />
      </div>
    </div>
  );
}

return VeterinaryMobile;
})();

/* =============================== ENTRY ================================ */
export default function Veterinary() {
  const isMobile = useIsMobile();
  return isMobile ? <MobileVeterinary /> : <DesktopVeterinary />;
}
