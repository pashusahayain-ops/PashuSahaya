import { useState, useEffect, useRef, useCallback } from "react";
import LanguageSelector from "../../components/LanguageSelector.jsx";
import { useLanguage as useGlobalLanguage, TRANSLATIONS_DICT, INDIAN_LANGUAGES } from "../../locales/indianLanguages.js";
import { downloadDesignedRegistryPdf } from "../../lib/reportPdf.js";
import { endSession } from "../../utils/endSession.js";
import { getSession } from "../../lib/session.js";

/* =========================================================================
 * Citizen Dashboard — ONE merged responsive file
 * -------------------------------------------------------------------------
 * Desktop view -> full ".ps" government portal (sidebar, tables, cards)
 * Mobile view  -> ".mh" phone UI (top bar, bottom tab nav, 430px app)
 *
 * Viewport is detected at runtime (same rules as Landing.jsx) and switches
 * live on resize: mobile opens the mobile UI, desktop opens the desktop UI.
 * ======================================================================= */

/* ---------- Viewport detection (mirrors Landing.jsx) ---------- */
function detectMobile() {
  if (typeof window === "undefined") return false;

  // Manual override: ?view=desktop or ?view=mobile
  try {
    // App uses hash routing, so the override may live in either location.search
    // (?view=desktop) or the hash query (#citizen?view=desktop).
    const hashQuery = (window.location.hash || "").split("?")[1] || "";
    const view =
      new URLSearchParams(window.location.search).get("view") ||
      new URLSearchParams(hashQuery).get("view");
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

  // Touch devices that are not full desktop width keep the touch UI.
  // 1280 covers iPad landscape (1080/1112/1194) -> tablet layout, not desktop portal.
  if ((uaMobile || iPadOnMac || coarse) && width <= 1280) return true;
  return false;
}

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(() => detectMobile());
  useEffect(() => {
    const onResize = () => setIsMobile(detectMobile());
    window.addEventListener("resize", onResize);
    window.addEventListener("hashchange", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("hashchange", onResize);
    };
  }, []);
  return isMobile;
}

function useCitizenUser() {
  const readUser = () => getSession()?.user || null;

  const [user, setUser] = useState(readUser);

  useEffect(() => {
    const handleStorage = () => setUser(readUser());
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const email = user?.email || (user?.username && user.username.includes("@") ? user.username : "") || "";
  const name =
    user?.name ||
    user?.fullName ||
    (email ? email.split("@")[0] : "") ||
    user?.username ||
    "Demo Citizen";
  const role =
    user?.role === "CITIZEN" || user?.role === "Citizen"
      ? "Citizen Responder"
      : user?.role || "Citizen Responder";

  const initials =
    (name || "C")
      .split(/[\s_.-]+/)
      .map((w) => w[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "DC";

  return { user, name, email, role, initials };
}

/* ---------- Multilingual Localization Dictionary (EN / BN / HI) ---------- */
const CITIZEN_I18N = {
  en: {
    homePortal: "Home / Portal",
    location: "📍 Kolkata Municipal Corp, WB",
    searchPlaceholder: "Search case ID, tag or ward…",
    settings: "Settings",
    accessibility: "Accessibility",
    signOut: "Sign Out",
    ministry: "Ministry of Fisheries, Animal Husbandry & Dairying\nGovt. of India Initiative © 2026",
    verifiedAccount: "Verified Account",
    profile: "Citizen Profile",
    profileDetails: "PROFILE DETAILS",
    registeredEmail: "Registered Email / ID",
    jurisdiction: "Jurisdiction",
    jurisdictionVal: "Kolkata Municipal Corp (Wards 1–28)",
    helpline: "Helpline",
    emergencyAlertTitle: "🚨 24x7 State Emergency Animal Telemetry Active",
    emergencyAlertSub: "Toll-Free Helpline 1962 • Average dispatch response: 11 mins",
    reportNew: "✱ Report Emergency",
    helpCall: "📞 Helpline 1962",
    civicPortal: "● CIVIC RESPONSE PORTAL",
    civicSub: "Govt. of West Bengal • ARDD",
    dashHeadline: "Citizen Dashboard",
    dashSubhead: "Report, track, and access immediate animal welfare and emergency telemetry services.",
    stateGrid: "State Grid: Active Telemetry (42 Units Deployed)",
    synced: "Local store: ready",
    kmcControl: "KMC Control Room: Active",
    tier: "Triage Tier-1",
    serviceDirTitle: "EMERGENCY & WELFARE SERVICE DIRECTORY",
    serviceDirAside: "Direct State & Municipal Gateway",
    myCasesTitle: "My Active Cases",
    viewHistory: "View Complete Case History ›",
    nav: {
      "Dashboard": "Dashboard",
      "Report Animal": "Report Animal",
      "My Cases": "My Cases",
      "Nearby Services": "Nearby Services",
      "Veterinary Services": "Veterinary Services",
      "Rescue Network": "Rescue Network",
      "Advisories": "Advisories",
      "Notifications": "Notifications",
      "Profile": "Profile",
      "Help & Support": "Help & Support"
    },
    services: {
      "Report Animal": ["📷", "Report Animal", "Submit immediate geo-tagged incident report"],
      "Track Case": ["📍", "Track Case", "Follow live clinical stage, ambulance ETA, and more"],
      "Nearby Veterinary": ["🏥", "Nearby Veterinary", "Locate government polyclinics, dispensaries"],
      "Rescue Support": ["🤝", "Rescue Support", "Contact verified local SPCA, KMC squads and NGOs"],
      "Animal Health": ["🩺", "Animal Health", "Rabies protocols, first-aid SOPs, bite care"],
      "Emergency Contacts": ["☎", "Emergency Contacts", "State 24x7 helpline 1962, municipal control room"]
    },
    mobile: {
      activeDistrict: "ACTIVE RESPONSE DISTRICT",
      kolkataWb: "Kolkata, West Bengal",
      emergencyNearYou: "Emergency Animal Support Near You",
      heroTitle: "Distressed or Injured Animal?",
      heroSub: "Connect immediately to state mobile veterinary ambulance and ward volunteers.",
      reportBtn: "REPORT AN ANIMAL",
      sosBtn: "1962 SOS",
      intakeReady: "EMERGENCY INTAKE READY",
      tollFree: "Toll-Free 24x7",
      tabs: {
        home: "Home",
        report: "Report",
        nearby: "Nearby",
        cases: "Cases",
        services: "Services"
      },
      titles: {
        home: "Animal Welfare • Home",
        report: "Emergency Intake Wizard",
        nearby: "Nearby Veterinary & Rescue",
        cases: "Registered Cases & Telemetry",
        services: "Public Service Directory"
      }
    }
  },
  bn: {
    homePortal: "হোম / পোর্টাল",
    location: "📍 কলকাতা পৌরসংস্থা, পশ্চিমবঙ্গ",
    searchPlaceholder: "কেস আইডি, ট্যাগ বা ওয়ার্ড নম্বর খুঁজুন…",
    settings: "সেটিংস",
    accessibility: "সহজলভ্যতা",
    signOut: "সাইন আউট",
    ministry: "মৎস্য, পশুপালন ও দুগ্ধ মন্ত্রক\nভারত সরকার কর্তৃক পরিচালিত © ২০২৬",
    verifiedAccount: "যাচাইকৃত অ্যাকাউন্ট",
    profile: "সিটিজেন প্রোফাইল",
    profileDetails: "প্রোফাইল বিবরণী",
    registeredEmail: "নিবন্ধিত ইমেল / আইডি",
    jurisdiction: "আওতাধীন এলাকা",
    jurisdictionVal: "কলকাতা পৌরনিগম (ওয়ার্ড ১–২৮)",
    helpline: "হেল্পলাইন",
    emergencyAlertTitle: "🚨 ২৪×৭ রাজ্য জরুরি পশু উদ্ধার নেটওয়ার্ক সক্রিয়",
    emergencyAlertSub: "টোল-ফ্রি হেল্পলাইন ১৯৬২ • গড় রেসপন্স সময়: ১১ মিনিট",
    reportNew: "✱ জরুরি রিপোর্ট করুন",
    helpCall: "📞 হেল্পলাইন ১৯৬২",
    civicPortal: "● নাগরিক রেসপন্স পোর্টাল",
    civicSub: "পশ্চিমবঙ্গ সরকার • প্রাণিসম্পদ বিভাগ",
    dashHeadline: "সিটিজেন ড্যাশবোর্ড",
    dashSubhead: "জরুরি পশু কল্যাণ, উদ্ধার ও ট্র্যাকিং সেবায় তাৎক্ষণিক প্রবেশাধিকার।",
    stateGrid: "রাজ্য গ্রিড: সক্রিয় টেলিমেট্রি (৪২টি অ্যাম্বুলেন্স ইউনিট মোতায়েন)",
    synced: "স্থানীয় স্টোর: প্রস্তুত",
    kmcControl: "কেএমসি কন্ট্রোল রুম: সক্রিয়",
    tier: "জরুরি স্তর-১",
    serviceDirTitle: "জরুরি ও কল্যাণ সেবা ডিরেক্টরি",
    serviceDirAside: "সরাসরি রাজ্য ও মিউনিসিপ্যাল গেটওয়ে",
    myCasesTitle: "আমার সক্রিয় কেসসমূহ",
    viewHistory: "সম্পূর্ণ কেস ইতিহাস দেখুন ›",
    nav: {
      "Dashboard": "ড্যাশবোর্ড",
      "Report Animal": "পশু রিপোর্ট",
      "My Cases": "আমার কেসসমূহ",
      "Nearby Services": "নিকটস্থ সেবাসমূহ",
      "Veterinary Services": "ভেটেরিনারি সেবা",
      "Rescue Network": "উদ্ধার নেটওয়ার্ক",
      "Advisories": "জরুরি নির্দেশিকা",
      "Notifications": "বিজ্ঞপ্তি",
      "Profile": "প্রোফাইল",
      "Help & Support": "সাহায্য ও সহায়তা"
    },
    services: {
      "Report Animal": ["📷", "পশু রিপোর্ট করুন", "তাৎক্ষণিক জিও-ট্যাগযুক্ত জরুরি রিপোর্ট জমা দিন"],
      "Track Case": ["📍", "কেস ট্র্যাক করুন", "লাইভ স্টেজ, অ্যাম্বুলেন্স ইটিএ ও অগ্রগতি দেখুন"],
      "Nearby Veterinary": ["🏥", "নিকটস্থ ভেটেরিনারি", "সরকারি পলিক্লিনিক ও ডিসপেনসারি খুঁজুন"],
      "Rescue Support": ["🤝", "উদ্ধার সহায়তা", "যাচাইকৃত স্থানীয় এসপিসিএ, কেএমসি ও এনজিওর সাথে যোগাযোগ"],
      "Animal Health": ["🩺", "পশু স্বাস্থ্য", "জলাতঙ্ক প্রোটোকল, প্রাথমিক চিকিৎসা ও স্বাস্থ্যবিধি"],
      "Emergency Contacts": ["☎", "জরুরি যোগাযোগ", "রাজ্য ২৪×৭ হেল্পলাইন ১৯৬২ ও মিউনিসিপ্যাল কন্ট্রোল রুম"]
    },
    mobile: {
      activeDistrict: "সক্রিয় রেসপন্স জেলা",
      kolkataWb: "কলকাতা, পশ্চিমবঙ্গ",
      emergencyNearYou: "আপনার নিকটবর্তী জরুরি পশু সেবা",
      heroTitle: "বিপদগ্রস্ত বা আহত পশু দেখেছেন?",
      heroSub: "অবিলম্বে রাজ্য ভ্রাম্যমাণ ভেটেরিনারি অ্যাম্বুলেন্স ও উদ্ধারকারীদের সাথে যুক্ত হন।",
      reportBtn: "পশু রিপোর্ট করুন",
      sosBtn: "১৯৬২ এসওএস",
      intakeReady: "জরুরি গ্রহণ প্রস্তুত",
      tollFree: "টোল-ফ্রি ২৪×৭",
      tabs: {
        home: "হোম",
        report: "রিপোর্ট",
        nearby: "নিকটস্থ",
        cases: "কেস",
        services: "সেবাসমূহ"
      },
      titles: {
        home: "পশু কল্যাণ • হোম",
        report: "জরুরি রিপোর্ট ফর্ম",
        nearby: "নিকটস্থ চিকিৎসা ও উদ্ধার",
        cases: "নিবন্ধিত কেস ও ট্র্যাকিং",
        services: "জনসেবা ডিরেক্টরি"
      }
    }
  },
  hi: {
    homePortal: "होम / पोर्टल",
    location: "📍 कोलकाता नगर निगम, पश्चिम बंगाल",
    searchPlaceholder: "केस आईडी, टैग या वार्ड खोजें…",
    settings: "सेटिंग्स",
    accessibility: "सुलभता",
    signOut: "साइन आउट",
    ministry: "मत्स्य पालन, पशुपालन और डेयरी मंत्रालय\nभारत सरकार की पहल © 2026",
    verifiedAccount: "सत्यापित खाता",
    profile: "नागरिक प्रोफ़ाइल",
    profileDetails: "प्रोफ़ाइल विवरण",
    registeredEmail: "पंजीकृत ईमेल / आईडी",
    jurisdiction: "अधिकार क्षेत्र",
    jurisdictionVal: "कोलकाता नगर निगम (वार्ड 1–28)",
    helpline: "हेल्पलाइन",
    emergencyAlertTitle: "🚨 24x7 राज्य आपातकालीन पशु बचाव नेटवर्क सक्रिय",
    emergencyAlertSub: "टोल-फ्री हेल्पलाइन 1962 • औसत प्रतिक्रिया समय: 11 मिनट",
    reportNew: "✱ आपातकालीन रिपोर्ट करें",
    helpCall: "📞 हेल्पलाइन 1962",
    civicPortal: "● नागरिक प्रतिक्रिया पोर्टल",
    civicSub: "पश्चिम बंगाल सरकार • पशु संसाधन विकास",
    dashHeadline: "नागरिक डैशबोर्ड",
    dashSubhead: "पशु कल्याण, बचाव और आपातकालीन टेलीमेट्री सेवाओं तक त्वरित पहुंच।",
    stateGrid: "राज्य ग्रिड: सक्रिय टेलीमेट्री (42 एम्बुलेंस इकाइयां तैनात)",
    synced: "स्थानीय भंडार: तैयार",
    kmcControl: "केएमसी नियंत्रण कक्ष: सक्रिय",
    tier: "ट्रेज स्तर-1",
    serviceDirTitle: "आपातकालीन एवं कल्याण सेवा निर्देशिका",
    serviceDirAside: "प्रत्यक्ष राज्य एवं नगर निगम प्रवेश द्वार",
    myCasesTitle: "मेरे सक्रिय मामले",
    viewHistory: "पूरा मामला इतिहास देखें ›",
    nav: {
      "Dashboard": "डैशबोर्ड",
      "Report Animal": "पशु रिपोर्ट करें",
      "My Cases": "मेरे मामले",
      "Nearby Services": "निकटवर्ती सेवाएं",
      "Veterinary Services": "पशु चिकित्सा सेवाएं",
      "Rescue Network": "बचाव नेटवर्क",
      "Advisories": "परामर्श व दिशानिर्देश",
      "Notifications": "सूचनाएं",
      "Profile": "प्रोफ़ाइल",
      "Help & Support": "सहायता और संपर्क"
    },
    services: {
      "Report Animal": ["📷", "पशु रिपोर्ट करें", "तत्काल जियो-टैग की गई घटना रिपोर्ट दर्ज करें"],
      "Track Case": ["📍", "केस ट्रैक करें", "लाइव स्टेज, एम्बुलेंस ईटीए और प्रगति देखें"],
      "Nearby Veterinary": ["🏥", "निकटवर्ती पशु चिकित्सा", "सरकारी पॉलीक्लिनिक और औषधालय खोजें"],
      "Rescue Support": ["🤝", "बचाव सहायता", "सत्यापित स्थानीय एसपीसीए, केएमसी और एनजीओ से संपर्क"],
      "Animal Health": ["🩺", "पशु स्वास्थ्य", "रेबीज प्रोटोकॉल, प्राथमिक चिकित्सा और सलाह"],
      "Emergency Contacts": ["☎", "आपातकालीन संपर्क", "राज्य 24x7 हेल्पलाइन 1962 व नियंत्रण कक्ष"]
    },
    mobile: {
      activeDistrict: "सक्रिय प्रतिक्रिया जिला",
      kolkataWb: "कोलकाता, पश्चिम बंगाल",
      emergencyNearYou: "आपके निकट आपातकालीन पशु सहायता",
      heroTitle: "क्या कोई पशु संकट या घायल अवस्था में है?",
      heroSub: "तुरंत राज्य मोबाइल पशु चिकित्सा एम्बुलेंस और स्वयंसेवकों से जुड़ें।",
      reportBtn: "पशु रिपोर्ट करें",
      sosBtn: "1962 एसओएस",
      intakeReady: "आपातकालीन सेवा तैयार",
      tollFree: "टोल-फ्री 24x7",
      tabs: {
        home: "होम",
        report: "रिपोर्ट",
        nearby: "निकटवर्ती",
        cases: "मामले",
        services: "सेवाएं"
      },
      titles: {
        home: "पशु कल्याण • होम",
        report: "आपातकालीन रिपोर्ट फॉर्म",
        nearby: "निकटवर्ती चिकित्सा और बचाव",
        cases: "पंजीकृत मामले और ट्रैकिंग",
        services: "सार्वजनिक सेवा निर्देशिका"
      }
    }
  }
};

function useLanguage() {
  const { lang, changeLang, t: tDict } = useGlobalLanguage();

  const getLocalized = () => {
    if (CITIZEN_I18N[lang]) return CITIZEN_I18N[lang];
    const dict = TRANSLATIONS_DICT[lang] || TRANSLATIONS_DICT.en;
    const base = CITIZEN_I18N.en;
    return {
      ...base,
      homePortal: `${dict.home} / ${dict.portals}`,
      searchPlaceholder: `${dict.search}...`,
      settings: dict.settings,
      signOut: dict.signOut,
      verifiedAccount: dict.verifiedAccount,
      profile: dict.profile,
      helpline: dict.emergency,
      emergencyAlertTitle: dict.emergencyAlertTitle,
      emergencyAlertSub: dict.emergencyAlertSub,
      reportNew: `✱ ${dict.reportAnimal}`,
      helpCall: `📞 ${dict.call1962}`,
      dashHeadline: `${dict.citizen} ${dict.dashboard}`,
      myCasesTitle: dict.myCases,
      nav: {
        "Dashboard": dict.dashboard,
        "Report Animal": dict.reportAnimal,
        "My Cases": dict.myCases,
        "Nearby Services": dict.nearbyServices,
        "Veterinary Services": dict.veterinary,
        "Rescue Network": dict.rescueNetwork,
        "Advisories": dict.firstAid,
        "Notifications": dict.notifications || "Notifications",
        "Profile": dict.profile,
        "Help & Support": dict.helpSupport
      },
      mobile: {
        ...base.mobile,
        emergencyNearYou: dict.reportDistress,
        heroTitle: dict.reportDistress,
        heroSub: dict.reportDistressSub,
        reportBtn: dict.reportAnimal,
        sosBtn: dict.emergencySos,
        tabs: {
          home: dict.home,
          report: dict.reportAnimal,
          nearby: dict.nearbyServices,
          cases: dict.myCases,
          services: dict.directory
        }
      }
    };
  };

  const t = getLocalized();

  return { lang, changeLang, t };
}

/* ---------- Data ---------- */
const NAV = ["Dashboard", "Report Animal", "My Cases", "Nearby Services", "Veterinary Services", "Rescue Network", "Advisories", "Notifications", "Profile", "Help & Support"];

const SERVICES = [
  ["📷", "Report Animal", "Submit immediate geo-tagged incident report"],
  ["📍", "Track Case", "Follow live clinical stage, ambulance ETA, and more"],
  ["🏥", "Nearby Veterinary", "Locate government polyclinics, dispensaries"],
  ["🤝", "Rescue Support", "Contact verified local SPCA, KMC squads and NGOs"],
  ["🩺", "Animal Health", "Rabies protocols, first-aid SOPs, bite care"],
  ["☎", "Emergency Contacts", "State 24x7 helpline 1962, municipal control room"],
];

const CASES = [
  { id: "PS-2026-01482", animal: "Canine (Indie Stray)", note: "Hind paw trauma / mobility loss", place: "Shyambazar 5-Point Crossing", near: "Near Tram Depot, Ward 12", when: "Today, 08:30 AM", src: "Telemetry GPS Lock", status: "Rescue In Progress", tone: "a", unit: "Field Response Unit 04", team: "Salt Lake SPCA Division", cta: "Track" },
  { id: "PS-2026-01509", animal: "Bovine (Indigenous Cow)", note: "Deep horn laceration / stable", place: "VIP Road Near Kestopur Bridge", near: "Northbound Service Lane", when: "Yesterday, 04:15 PM", src: "Citizen Photo Upload", status: "✓ Under Veterinary Care", tone: "b", unit: "Belgharia Triage Squad", team: "Dr. Amitava Roy (V.O.)", cta: "View" },
];

const STEPS = [
  ["08:30 AM", "1. Report Submitted & Logged", "Incident logged via citizen mobile portal. Automatic GPS fix Shyambazar 5–Point, Ward 12."],
  ["08:34 AM", "2. Telemetry Triaged (Severity Grade 2)", "Photo analysis flagged laceration and mobility impairment. Triage Officer Dr. S. Sen approved ambulance dispatch."],
  ["08:42 AM", "3. Mobile Animal Ambulance Dispatched", "Unit 04 (Salt Lake SPCA) rerouted from Ultadanga junction. Driver: T. Ghosh."],
  ["09:05 AM", "4. Field Responder On-Site & Stabilized", "Responder Arjun Mukherjee applied sterile wound irrigation and antiseptic compression bandage on left paw."],
  ["09:25 AM", "5. Transit to State Polyclinic (Current Stage)", "En route to Salt Lake State Veterinary Polyclinic. Telemetry odometer tracking ETA: 12 minutes.", true],
];

const ADVISORY = [
  ["Mandatory Anti-Rabies Drives:", "Free civic vaccination drives are underway in Wards 1 to 32. Registered citizen caregivers may present street packs without prior appointment."],
  ["Emergency Post-Bite Washing:", "Immediately flush bite or scratch wounds with vigorous running water and carbolic or alkaline soap for at least 15 minutes before reporting to nodal hospital."],
  ["Symptomatic Stray Reporting:", "Log an emergency ticket or contact 1962 if an animal demonstrates acute aerophobia, hypersalivation, jaw paralysis, or erratic biting behaviour."],
];

const FACILITIES = [
  { name: "Salt Lake State Veterinary Polyclinic", badge: "1.8 km", l1: "HC Block, Sector III • 24x7 Emergency Trauma, X-Ray & Surgical Desk", ok: "3 Surgeons On Duty", l2: "Ambulance Bay Active", acts: [["📞 033-2337-4102"]] },
  { name: "Beleghata Municipal Animal Ward", badge: "3.2 km", l1: "CIT Road Scheme IV-M • OPD, Sterilization & Anti-Rabies Dispensary", l2: "Open till 08:00 PM  •  Ward 33 Desk", acts: [["Call"]] },
  { name: "Belgachia Veterinary University Hospital", badge: "4.5 km", l1: "WBUAFS Campus, Kshudiram Bose Sarani • 24x7 Critical ICU & Diagnostics", ok: "Apex Referral Unit", l2: "Large Animal Facility", acts: [["Call"]] },
];

const RESCUE = [
  { name: "District SPCA Emergency Squad", badge: "Priority Triage", l1: "North Division Operations • 2 Rapid Ambulances on active road roster", l2: "Avg Response: 18 mins  •  Canine & Feline Rescue", acts: [["Call 1962", true], ["Dispatch"]] },
  { name: "Compassion Animal Welfare Society", badge: "NGO #0412", l1: "Dum Dum Road Base • Stray Rehabilitation & Post-Operative Shelter Facility", l2: "Shelter Capacity: 80%  •  On-Site Vet", acts: [["Call"], ["Directory"]] },
  { name: "Kamdhenu Bovine Care Trust", badge: "Reg #8819", l1: "Rajarhat Gaushala • Hydraulic Transit Crane Van available for bovine rescues", ok: "Heavy Animal Unit", l2: "Trauma Lift Equipped", acts: [["Call"], ["Directory"]] },
];

/* ---------- Desktop persistence / download helpers (dependency free) ---------- */
const EXTRA_CASES_KEY = "citizen_extra_cases";
const REPORT_DRAFT_KEY = "citizen_report_draft";
const SETTINGS_KEY = "citizen_settings";
const A11Y_KEY = "citizen_accessibility";

const SERVICE_TARGETS = {
  "Report Animal": "Report Animal",
  "Track Case": "My Cases",
  "Nearby Veterinary": "Nearby Services",
  "Rescue Support": "Rescue Network",
  "Animal Health": "Advisories",
  "Emergency Contacts": "tel:1962"
};

function readCitizenJSON(key, fallback) {
  try {
    if (typeof window === "undefined") return fallback;
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

function loadCitizenCases() {
  const extra = readCitizenJSON(EXTRA_CASES_KEY, []);
  return [...CASES, ...(Array.isArray(extra) ? extra : [])];
}

function downloadCitizenFile(filename, content, mime) {
  try {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e) {
    window.alert("Download is not available in this browser.");
  }
}

/* Tiny PDF writer: enough Helvetica text objects for a one-page bulletin. */
function buildSimplePdf(lines) {
  const escapeLine = (value) =>
    String(value)
      .replace(/[^\x20-\x7E]/g, "?")
      .replace(/\\/g, "\\\\")
      .replace(/\(/g, "\\(")
      .replace(/\)/g, "\\)");
  const wrapped = [];
  lines.forEach((line) => {
    const text = escapeLine(line);
    if (!text) { wrapped.push(""); return; }
    for (let i = 0; i < text.length; i += 84) wrapped.push(text.slice(i, i + 84));
  });
  const stream = [
    "BT",
    "/F1 13 Tf",
    "50 792 Td",
    "17 TL",
    ...wrapped.map((line) => `(${line}) Tj T*`),
    "ET"
  ].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((body, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((offset) => { pdf += `${String(offset).padStart(10, "0")} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return pdf;
}

function downloadAdvisoryPdf() {
  const lines = [
    "GOVERNMENT OF WEST BENGAL - ANIMAL RESOURCES DEVELOPMENT",
    "Public Veterinary Advisory Bulletin",
    "Pre-Monsoon Canine Rabies & Leptospirosis Protocols",
    "Issued for civic compliance across Kolkata, Bidhannagar and Howrah zones.",
    ""
  ];
  ADVISORY.forEach(([heading, body]) => lines.push(`${heading} ${body}`, ""));
  downloadCitizenFile("PashuSahay-Advisory-Gazette.pdf", buildSimplePdf(lines), "application/pdf");
}

function downloadCitizenRegistryPdf(cases = CASES, citizenUser = null) {
  return downloadDesignedRegistryPdf({
    title: "DAILY CITIZEN REGISTRY",
    subtitle: "Citizen welfare incident report snapshot - Kolkata Municipal Corporation",
    badge: "OFFICIAL EXPORT",
    identity: {
      name: citizenUser?.name || citizenUser?.email?.split("@")[0] || "Citizen User",
      id: citizenUser?.email || citizenUser?.username || citizenUser?.user?.username || "Not provided",
      jurisdiction: "Kolkata Municipal Corp (Wards 1-28)",
      helpline: "1962 / 033-2286-1000",
    },
    cases: cases && cases.length ? cases : CASES,
    advisories: ADVISORY,
    footerLeft: "PashuSahay - Citizen Services Division | Report generated from your current registry view",
  });
}

/* ---------- Small pieces ---------- */
const Btn = ({ children, rust, sm, ...p }) => (
  <button className={`btn${rust ? " rust" : ""}${sm ? " sm" : ""}`} {...p}>{children}</button>
);

const Card = ({ title, aside, children, className = "", id }) => (
  <section className={`card ${className}`} id={id}>
    {title && (
      <div className="ch">
        <span>{title}</span>
        {aside && <small>{aside}</small>}
      </div>
    )}
    {children}
  </section>
);

const Row = ({ item, tagClass, onNavigate, onAction }) => (
  <div className="row">
    <div>
      <b>{item.name} <span className={tagClass}>{item.badge}</span></b>
      <small>{item.l1}</small>
      <small>{item.ok && <span className="ok">● {item.ok} &nbsp;</span>}{item.l2}</small>
    </div>
    <div className="acts">
      {item.acts.map(([label, rust]) => {
        const isPhone = /📞|Call/.test(label) && /\d/.test(label);
        const phone = label.match(/[\d-]{6,}/)?.[0]?.replace(/-/g, "");
        if (isPhone && phone) {
          return <a key={label} href={`tel:${phone}`}><Btn sm rust={rust}>{label}</Btn></a>;
        }
        if (/Call/.test(label)) {
          const tel = item.tel || "1962";
          return <a key={label} href={`tel:${tel}`}><Btn sm rust={rust}>{label}</Btn></a>;
        }
        return <Btn key={label} sm rust={rust} onClick={() => onAction ? onAction(label, item) : (onNavigate && onNavigate("Nearby Services"))}>{label}</Btn>;
      })}
    </div>
  </div>
);

/* ---------- Desktop sub-views ---------- */
const SPECIES_OPTIONS = ["Dog (Street / Pet)", "Cow / Calf / Cattle", "Cat / Kitten", "Goat / Sheep", "Buffalo", "Bird / Other"];
const CONDITION_OPTIONS = ["Accident Trauma", "Severe Bleeding / Fracture", "Downer (Unable to Walk)", "Maggot Wound / Infection", "Other"];
const EMPTY_REPORT = {
  species: SPECIES_OPTIONS[0],
  condition: CONDITION_OPTIONS[0],
  location: "",
  landmark: "",
  contact: ""
};

function ReportAnimalView({ onNavigate, onCreateCase }) {
  const [form, setForm] = useState(() => {
    const draft = readCitizenJSON(REPORT_DRAFT_KEY, null);
    return draft && typeof draft === "object" ? { ...EMPTY_REPORT, ...draft } : { ...EMPTY_REPORT };
  });
  const [photoName, setPhotoName] = useState(() => {
    const draft = readCitizenJSON(REPORT_DRAFT_KEY, null);
    return draft?.photoName || "";
  });
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  const change = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError("");
  };

  const handleSubmit = () => {
    const location = form.location.trim();
    const contact = form.contact.trim();
    if (!location) { setError("Location is required."); return; }
    if (!contact || contact.replace(/\D/g, "").length < 10) {
      setError("A valid contact number is required.");
      return;
    }
    const created = onCreateCase && onCreateCase({ ...form, location, contact, landmark: form.landmark.trim(), photoName });
    try { window.localStorage.removeItem(REPORT_DRAFT_KEY); } catch (e) { /* ignore */ }
    setForm({ ...EMPTY_REPORT });
    setPhotoName("");
    setStatus(created ? `Report submitted as case ${created.id}.` : "Report submitted.");
    onNavigate && onNavigate("My Cases");
  };

  const handleSaveDraft = () => {
    try {
      window.localStorage.setItem(REPORT_DRAFT_KEY, JSON.stringify({ ...form, photoName }));
      setStatus("Draft saved on this device.");
      setError("");
    } catch (e) {
      setStatus("Draft could not be saved in this browser.");
    }
  };

  return (
    <main>
      <div className="top"><div><span className="tag">● REPORT AN ANIMAL</span><h1>Report an Animal Emergency</h1><div className="muted">Submit a geo-tagged incident in under 60 seconds. Your report is triaged by the state control room.</div></div><div className="flex"><Btn rust onClick={() => { const el = document.getElementById("report-form"); if (el) el.scrollIntoView({ behavior: "smooth" }); }}>✱ Start New Report</Btn></div></div>
      <Card title="EMERGENCY INTAKE FORM" aside="New Report" id="report-form">
        <div style={{ padding: "16px 20px" }}>
          <div className="row"><label htmlFor="report-species"><b>Species</b><small>Dog, Cat, Cow, Goat, Buffalo, Bird, Other</small></label><div className="acts"><select id="report-species" className="btn sm" style={{ padding: "6px 12px" }} value={form.species} onChange={(e) => change("species", e.target.value)}>{SPECIES_OPTIONS.map((s) => <option key={s}>{s}</option>)}</select></div></div>
          <div className="row"><label htmlFor="report-condition"><b>Condition</b><small>Accident, Bleeding, Downer, Maggot, Other</small></label><div className="acts"><select id="report-condition" className="btn sm" style={{ padding: "6px 12px" }} value={form.condition} onChange={(e) => change("condition", e.target.value)}>{CONDITION_OPTIONS.map((c) => <option key={c}>{c}</option>)}</select></div></div>
          <div className="row"><label htmlFor="report-location"><b>Location</b><small>Required • street / area</small></label><div className="acts"><input id="report-location" className="btn sm" style={{ padding: "6px 12px", width: 220 }} value={form.location} onChange={(e) => change("location", e.target.value)} placeholder="Opposite Roy Sweets, Bidhan Sarani" required aria-required="true" aria-label="Incident location" /></div></div>
          <div className="row"><label htmlFor="report-landmark"><b>Landmark</b><small>Nearby reference (optional)</small></label><div className="acts"><input id="report-landmark" className="btn sm" style={{ padding: "6px 12px", width: 220 }} value={form.landmark} onChange={(e) => change("landmark", e.target.value)} placeholder="Near Tram Depot, Ward 12" aria-label="Nearby landmark" /></div></div>
          <div className="row"><label htmlFor="report-contact"><b>Contact</b><small>Required • your mobile number</small></label><div className="acts"><input id="report-contact" className="btn sm" style={{ padding: "6px 12px", width: 220 }} value={form.contact} onChange={(e) => change("contact", e.target.value)} placeholder="+91 98765 43210" inputMode="tel" required aria-required="true" aria-label="Contact mobile number" /></div></div>
          <div className="row"><label htmlFor="report-photo"><b>Photo</b><small>{photoName ? `Attached: ${photoName}` : "Attach evidence (optional)"}</small></label><div className="acts"><input id="report-photo" type="file" accept="image/*" aria-label="Attach photo evidence" onChange={(e) => setPhotoName(e.target.files?.[0]?.name || "")} /></div></div>
          {error && <p role="alert" style={{ color: "#ba1a1a", margin: "12px 0 0", fontWeight: 600 }}>{error}</p>}
          {status && <p role="status" style={{ color: "var(--green)", margin: "12px 0 0" }}>{status}</p>}
          <div style={{ marginTop: 16, display: "flex", gap: 10 }}>
            <Btn type="button" rust style={{ flex: 1 }} onClick={handleSubmit}>SUBMIT REPORT</Btn>
            <Btn type="button" style={{ flex: 1 }} onClick={handleSaveDraft}>SAVE DRAFT</Btn>
          </div>
        </div>
      </Card>
      <Card title="EMERGENCY INTAKE WIZARD" aside="4 steps">
        <div className="scroll"><table><thead><tr>{["Step", "Detail", "Status"].map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>
          {[["1", "Photo & location capture", "Ready"], ["2", "Animal condition & species", "Ready"], ["3", "Contact details", "Ready"], ["4", "Submit & track", "Ready"]].map(([a, b, c]) => (
            <tr key={a}><td><span className="id">{a}</span></td><td>{b}</td><td><span className="st b">● {c}</span></td></tr>
          ))}
        </tbody></table></div>
      </Card>
      <Card title="QUICK EMERGENCY CONTACTS" aside="24x7">
        <div className="fac">
          <Card title="NATIONAL ANIMAL SOS" aside="Toll-Free"><div className="row"><div><b>1962</b><small>State 24x7 animal emergency helpline</small></div><div className="acts"><a href="tel:1962"><Btn sm rust>Call</Btn></a></div></div></Card>
          <Card title="KMC CONTROL ROOM" aside="Municipal"><div className="row"><div><b>033-2286-1000</b><small>Kolkata Municipal Corporation animal desk</small></div><div className="acts"><a href="tel:03322861000"><Btn sm>Call</Btn></a></div></div></Card>
        </div>
      </Card>
    </main>
  );
}

function CaseDetailModal({ item, onClose, onNavigate }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);

  useEffect(() => {
    if (!item) return undefined;
    const previouslyFocused = document.activeElement;
    if (closeRef.current) closeRef.current.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll("button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])")).filter((node) => !node.disabled);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (previouslyFocused && previouslyFocused.focus) previouslyFocused.focus();
    };
  }, [item, onClose]);

  if (!item) return null;
  const steps = item.steps || STEPS;
  return (
    <div className="ps-modal-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="ps-modal" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="ps-case-modal-title">
        <div className="ch">
          <span id="ps-case-modal-title">Case {item.id} — Details &amp; Timeline</span>
          <button ref={closeRef} type="button" className="btn sm" onClick={onClose} aria-label="Close case details">✕</button>
        </div>
        <div style={{ padding: "16px 18px" }}>
          <div className="row"><div><b>{item.animal}</b><small>{item.note}</small></div></div>
          <div className="row"><div><b>Incident location</b><small>{item.place}{item.near ? ` • ${item.near}` : ""}</small></div></div>
          <div className="row"><div><b>Reported</b><small>{item.when} • {item.src}</small></div></div>
          <div className="row"><div><b>Current status</b><small><span className={`st ${item.tone || "a"}`}>{item.status}</span></small></div></div>
          <div className="row"><div><b>Assigned responder</b><small>{item.unit} • {item.team}</small></div></div>
          {item.contact && <div className="row"><div><b>Contact</b><small>{item.contact}</small></div></div>}
          <h4 style={{ fontSize: 14, margin: "18px 0 4px" }}>Response Timeline</h4>
          <div className="tl">
            {steps.map(([time, title, body, current]) => (
              <div key={title} className={`step${current ? " cur" : ""}`}>
                <span className="dot">{current ? "●" : "✓"}</span>
                <div><b>{title}</b><p>{body}</p></div>
                <time>{time}</time>
              </div>
            ))}
          </div>
          <div className="flex" style={{ justifyContent: "flex-end", marginTop: 14 }}>
            <a href="tel:1962"><Btn sm>Call 1962</Btn></a>
            <Btn sm rust onClick={() => { onClose(); onNavigate && onNavigate("My Cases"); }}>View in My Cases</Btn>
          </div>
        </div>
      </div>
    </div>
  );
}

const INFO_DETAILS = {
  "About PashuSahay Network": "PashuSahay links citizen reports to the West Bengal Animal Resources Development control room, verified SPCA squads, and government veterinary polyclinics. Reports are triaged 24x7 through the state helpline 1962.",
  "Standard Operating Procedures": "For an injured animal: keep a safe distance, do not attempt to move large animals yourself, note the exact location and landmark, and submit a report with a photo. For bites, wash the wound with running water and soap for 15 minutes and seek medical care immediately.",
  "Public Grievance Redressal": "Escalate an unresolved report by quoting its case ID to the KMC control room at 033-2286-1000 or the toll-free state helpline 1962. Acknowledgeable grievances are reviewed by the nodal officer within three working days."
};

function HelpSupportView() {
  const [openInfo, setOpenInfo] = useState("");
  return (
    <main>
      <div className="top"><div><span className="tag">● HELP &amp; SUPPORT</span><h1>Help &amp; Support</h1><div className="muted">SOPs, grievance redressal, and about.</div></div></div>
      <Card title="INFORMATION" aside="Select a topic">
        {INFO.map((topic) => {
          const id = `help-${topic.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
          const expanded = openInfo === topic;
          return (
            <div key={topic}>
              <div className="row">
                <div><b>{topic}</b><small>{expanded ? "Details shown below" : "Select to read"}</small></div>
                <div className="acts"><Btn type="button" sm aria-expanded={expanded} aria-controls={id} onClick={() => setOpenInfo(expanded ? "" : topic)}>{expanded ? "Close" : "Open"}</Btn></div>
              </div>
              <div id={id} role="region" aria-label={topic} hidden={!expanded} style={{ padding: "0 16px 14px", color: "var(--mute)", fontSize: 13 }}>{INFO_DETAILS[topic]}</div>
            </div>
          );
        })}
      </Card>
    </main>
  );
}

function SettingsView() {
  const [prefs, setPrefs] = useState(() => {
    const saved = readCitizenJSON(SETTINGS_KEY, {});
    return { compactRows: false, telemetryAlerts: true, emailSummary: false, ...(saved || {}) };
  });
  const [status, setStatus] = useState("");
  const toggle = (key) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      setStatus("Preferences saved on this device.");
    } catch (e) {
      setStatus("Preferences could not be saved in this browser.");
    }
  };
  const options = [
    ["compactRows", "Compact rows", "Show more case rows per screen"],
    ["telemetryAlerts", "Telemetry alerts", "Show live case update badges"],
    ["emailSummary", "Email summaries", "Receive a daily case digest (when configured)"]
  ];
  return (
    <main>
      <div className="top"><div><span className="tag">● SETTINGS</span><h1>Settings</h1><div className="muted">Preferences are saved locally on this device.</div></div></div>
      <Card title="DASHBOARD PREFERENCES" aside="Saved locally">
        {options.map(([key, label, hint]) => (
          <div className="row" key={key}>
            <label htmlFor={`setting-${key}`}><b>{label}</b><small>{hint}</small></label>
            <div className="acts"><input id={`setting-${key}`} type="checkbox" checked={!!prefs[key]} onChange={() => toggle(key)} aria-label={label} /></div>
          </div>
        ))}
        {status && <p role="status" style={{ padding: "0 16px 14px", color: "var(--green)" }}>{status}</p>}
      </Card>
    </main>
  );
}

function AccessibilityView({ a11y, onToggle }) {
  const options = [
    ["largeText", "Larger text", "Increases dashboard text size (Alt + A)"],
    ["highContrast", "High contrast", "Uses a dark, high-contrast palette (Alt + C)"]
  ];
  return (
    <main>
      <div className="top"><div><span className="tag">● ACCESSIBILITY</span><h1>Accessibility</h1><div className="muted">Display options apply immediately and are remembered on this device.</div></div></div>
      <Card title="DISPLAY OPTIONS" aside="Keyboard friendly">
        {options.map(([key, label, hint]) => (
          <div className="row" key={key}>
            <div><b>{label}</b><small>{hint}</small></div>
            <div className="acts"><Btn type="button" sm aria-pressed={!!a11y[key]} onClick={() => onToggle(key)}>{a11y[key] ? "On" : "Off"}</Btn></div>
          </div>
        ))}
      </Card>
      <Card title="KEYBOARD SHORTCUTS" aside="Quick help">
        <div className="row"><div><b>Alt + A</b><small>Toggle larger text from anywhere in the dashboard</small></div></div>
        <div className="row"><div><b>Alt + C</b><small>Toggle high contrast from anywhere in the dashboard</small></div></div>
        <div className="row"><div><b>Escape</b><small>Close an open case-detail dialog or search results</small></div></div>
      </Card>
    </main>
  );
}

/* ---------- Page ---------- */
/* ---------- Desktop section views (sidebar-driven) ---------- */
function SectionView({
  active,
  onNavigate,
  driveContent,
  citizenUser,
  t = CITIZEN_I18N.en,
  cases = CASES,
  onCreateCase,
  onOpenCase,
  onRowAction,
  onSignOut,
  flash,
  a11y = { largeText: false, highContrast: false },
  onA11yToggle
}) {
  if (active === "Report Animal") {
    return <ReportAnimalView onNavigate={onNavigate} onCreateCase={onCreateCase} />;
  }
  if (active === "My Cases") {
    return (
      <main>
        <div className="top"><div><span className="tag">● MY CASES</span><h1>My Active Cases</h1><div className="muted">Track live clinical stage, ambulance ETA, and responder assignment.</div></div></div>
        {flash && <p role="status" style={{ color: "var(--green)", padding: "0 16px" }}>{flash}</p>}
        <Card title="MY ACTIVE CASES" aside={`${cases.length} Active Inquiries`}>
          <div className="scroll"><table><thead><tr>{["Case ID", "Animal", "Incident Location", "Reported", "Current Status", "Assigned Responder", ""].map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>
            {cases.map((c) => (
              <tr key={c.id}>
                <td><span className="id">{c.id}</span></td>
                <td>{c.animal}<small>{c.note}</small></td>
                <td>{c.place}<small>{c.near}</small></td>
                <td>{c.when}<small>{c.src}</small></td>
                <td><span className={`st ${c.tone}`}>{c.tone === "a" ? "● " : ""}{c.status}</span></td>
                <td>{c.unit}<small className="ok">{c.team}</small></td>
                <td><Btn sm rust={c.cta === "Track"} onClick={() => onOpenCase && onOpenCase(c)}>{c.cta}</Btn></td>
              </tr>
            ))}
          </tbody></table></div>
        </Card>
      </main>
    );
  }
  if (active === "Nearby Services") {
    return (
      <main>
        <div className="top"><div><span className="tag">● NEARBY SERVICES</span><h1>Nearby Veterinary Facilities</h1><div className="muted">Government & municipal hubs within your jurisdiction.</div></div></div>
        <Card title="NEARBY VETERINARY FACILITIES" aside="Govt & Municipal Hubs">
          {FACILITIES.map((f) => <Row key={f.name} item={f} tagClass="km" onNavigate={onNavigate} onAction={onRowAction} />)}
        </Card>
        <Card title="EMPANELED RESCUE ORGANIZATIONS" aside="Verified State Partners">
          {RESCUE.map((r) => <Row key={r.name} item={r} tagClass="tag" onNavigate={onNavigate} onAction={onRowAction} />)}
        </Card>
      </main>
    );
  }
  if (active === "Veterinary Services") {
    return (
      <main>
        <div className="top"><div><span className="tag">● VETERINARY SERVICES</span><h1>Veterinary Services Directory</h1><div className="muted">State polyclinics, dispensaries, and referral hospitals.</div></div></div>
        <Card title="SERVICE DIRECTORY" aside="State & Municipal Gateway">
          <div className="dir">{SERVICES.map(([icon, serviceTitle, desc]) => {
            const target = SERVICE_TARGETS[serviceTitle] || "Dashboard";
            const isPhone = target.startsWith("tel:");
            return (
              <a key={serviceTitle} href={isPhone ? target : "#"} onClick={isPhone ? undefined : (e) => { e.preventDefault(); onNavigate && onNavigate(target); }}>
                <span className="ico">{icon}</span>
                <div><b>{serviceTitle} →</b><span>{desc}</span></div>
              </a>
            );
          })}</div>
        </Card>
      </main>
    );
  }
  if (active === "Rescue Network") {
    return (
      <main>
        <div className="top"><div><span className="tag">● RESCUE NETWORK</span><h1>Rescue Network</h1><div className="muted">Verified SPCA, KMC squads, and NGO partners.</div></div></div>
        <Card title="EMPANELED RESCUE ORGANIZATIONS" aside="Verified State Partners">
          {RESCUE.map((r) => <Row key={r.name} item={r} tagClass="tag" onNavigate={onNavigate} onAction={onRowAction} />)}
        </Card>
      </main>
    );
  }
  if (active === "Advisories") {
    return (
      <main>
        <div className="top"><div><span className="tag">● ADVISORIES</span><h1>Public Veterinary Advisory Bulletin</h1><div className="muted">Government of West Bengal • Animal Resources Development.</div></div></div>
        <Card className="bul">
          <div className="hd"><small>GOVERNMENT OF WEST BENGAL • ANIMAL RESOURCES DEV.</small><h3>Public Veterinary Advisory Bulletin</h3></div>
          <div className="bd">
            <span className="tag amber">Seasonal Disease Prevention Notice</span>
            <h4>Pre-Monsoon Canine Rabies & Leptospirosis Protocols</h4>
            <div className="muted sm12">Issued for civic compliance across Kolkata, Bidhannagar, and Howrah municipal zones.</div>
            <ol>{ADVISORY.map(([t, d]) => <li key={t}><b>{t}</b><span>{d}</span></li>)}</ol>
            <Btn style={{ width: "100%" }} onClick={downloadAdvisoryPdf}>⬇ Download Official Gazette (PDF)</Btn>
            <Btn style={{ width: "100%", marginTop: "8px" }} onClick={() => downloadCitizenRegistryPdf(cases, citizenUser)}>⬇ Export Daily Registry (PDF)</Btn>
          </div>
        </Card>
      </main>
    );
  }
  if (active === "Notifications") {
    return (
      <main>
        <div className="top"><div><span className="tag">● NOTIFICATIONS</span><h1>Notifications</h1><div className="muted">Recent alerts, case updates, and civic notices.</div></div></div>
        <Card title="RECENT NOTIFICATIONS" aside="Live">
          <div className="scroll"><table><thead><tr>{["Time", "Title", "Detail"].map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>
            {[["09:12 AM", "Case PS-2026-01482 updated", "Transit to Polyclinic — ETA 12 mins"], ["08:45 AM", "Vaccination camp", "Ward 12 free rabies drive today"], ["Yesterday", "Advisory issued", "Pre-monsoon rabies protocols"]].map(([a, b, c]) => (
              <tr key={a}><td>{a}</td><td><b>{b}</b></td><td>{c}</td></tr>
            ))}
          </tbody></table></div>
        </Card>
      </main>
    );
  }
  if (active === "Profile") {
    const pName = citizenUser?.name || "Citizen User";
    const pEmail = citizenUser?.email || "Not specified";
    const pRole = citizenUser?.role || "Citizen Responder";
    return (
      <main>
        <div className="top"><div><span className="tag">● PROFILE</span><h1>Citizen Profile</h1><div className="muted">{pName} • {pRole}</div></div></div>
        <Card title="PROFILE DETAILS" aside="Verified Account">
          <div className="row"><div><b>Name</b><small>{pName}</small></div></div>
          <div className="row"><div><b>Registered Email / ID</b><small>{pEmail}</small></div></div>
          <div className="row"><div><b>Role</b><small>{pRole}</small></div></div>
          <div className="row"><div><b>Jurisdiction</b><small>Kolkata Municipal Corp (Wards 1–28)</small></div></div>
          <div className="row"><div><b>Helpline</b><small>1962 / 033-2286-1000</small></div></div>
          <div className="row" style={{ marginTop: "14px" }}>
            <div>
              <button type="button" className="btn rust sm" onClick={onSignOut}>
                Sign Out ({pName})
              </button>
            </div>
          </div>
        </Card>
      </main>
    );
  }
  if (active === "Help & Support") {
    return <HelpSupportView />;
  }
  if (active === "Settings") {
    return <SettingsView />;
  }
  if (active === "Accessibility") {
    return <AccessibilityView a11y={a11y} onToggle={onA11yToggle} />;
  }
  // Default: Dashboard
  return (
    <main>
      <div className="top">
        <div>
          <span className="tag">{t.civicPortal}</span>{" "}
          <span className="muted sm12">{t.civicSub} {driveContent && <span className="tag" style={{ marginLeft: 8 }}>● Stored locally</span>}</span>
          <h1>{driveContent?.headline || t.dashHeadline}</h1>
          <div className="muted">{driveContent?.subhead || t.dashSubhead}</div>
        </div>
        <div className="flex">
          <a href="tel:1962"><Btn>{t.helpCall}</Btn></a>
          <Btn onClick={() => downloadCitizenRegistryPdf(cases, citizenUser)}>⬇ Export Daily Registry (PDF)</Btn>
          <Btn rust onClick={() => onNavigate && onNavigate("Report Animal")}>{t.reportNew}</Btn>
        </div>
      </div>
      <div className="bar">
        <span><b>{t.jurisdiction}:</b> {t.jurisdictionVal}</span>
        <span><b>{t.stateGrid}</b></span>
        <span>{t.synced}</span>
        <span>{t.kmcControl}</span>
        <span className="tag">{t.tier}</span>
      </div>
      <Card title={t.serviceDirTitle} aside={t.serviceDirAside}>
        <div className="dir">
          {SERVICES.map(([icon, sKey, defaultDesc]) => {
            const [svcIcon, svcTitle, svcDesc] = t.services[sKey] || [icon, sKey, defaultDesc];
            return (
              <a key={sKey} href="#" onClick={(e) => { e.preventDefault(); onNavigate && onNavigate("Veterinary Services"); }}>
                <span className="ico">{svcIcon}</span>
                <div><b>{svcTitle} →</b><span>{svcDesc}</span></div>
              </a>
            );
          })}
        </div>
      </Card>
      <Card>
        <div className="ch">
          <span>{t.myCasesTitle} <span className="tag">{cases.length} Active Inquiries</span></span>
          <a href="#" className="link" onClick={(e) => { e.preventDefault(); onNavigate && onNavigate("My Cases"); }}>{t.viewHistory}</a>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>{["Case ID", "Animal", "Incident Location", "Reported", "Current Status", "Assigned Responder", ""].map((h) => <th key={h}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {cases.map((c) => (
                <tr key={c.id}>
                  <td><span className="id">{c.id}</span></td>
                  <td>{c.animal}<small>{c.note}</small></td>
                  <td>{c.place}<small>{c.near}</small></td>
                  <td>{c.when}<small>{c.src}</small></td>
                  <td><span className={`st ${c.tone}`}>{c.tone === "a" ? "● " : ""}{c.status}</span></td>
                  <td>{c.unit}<small className="ok">{c.team}</small></td>
                  <td><Btn sm rust={c.cta === "Track"} onClick={() => onOpenCase && onOpenCase(c)}>{c.cta}</Btn></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="cols">
        <Card>
          <div className="ch">
            <div>
              Latest Case Telemetry — #PS-2026-01482
              <small className="block">Canine (Indie Dog, Hind Paw Trauma) • Reported 08:30 AM • Zone: North Kolkata Sector 3</small>
            </div>
            <Btn rust sm onClick={() => onOpenCase && onOpenCase(cases[0] || CASES[0])}>Transit to Polyclinic</Btn>
          </div>
          <div className="tl">
            {STEPS.map(([time, title, body, cur]) => (
              <div key={title} className={`step${cur ? " cur" : ""}`}>
                <span className="dot">{cur ? "●" : "✓"}</span>
                <div><b>{title}</b><p>{body}</p></div>
                <time>{time}</time>
              </div>
            ))}
          </div>
          <div className="cap">
            <div className="ph" />
            <div>
              <b>✓ Verified On-Site Telemetry Capture</b><br />
              <span className="muted">Photographed at Shyambazar 5–Point by Responder Arjun Mukherjee (ID: KMC-VET-0982). Animal is alert, vitals non-critical.</span><br />
              <code>GPS: 22.6028° N, 88.3719° E • Time: 09:12 AM IST</code>
            </div>
          </div>
        </Card>
        <Card className="bul">
          <div className="hd">
            <small>GOVERNMENT OF WEST BENGAL • ANIMAL RESOURCES DEV.</small>
            <h3>Public Veterinary Advisory Bulletin</h3>
          </div>
          <div className="bd">
            <span className="tag amber">Seasonal Disease Prevention Notice</span>
            <h4>Pre-Monsoon Canine Rabies & Leptospirosis Protocols</h4>
            <div className="muted sm12">Issued for civic compliance across Kolkata, Bidhannagar, and Howrah municipal zones in accordance with Animal Birth Control (ABC) Regulations.</div>
            <ol>
              {ADVISORY.map(([t, d]) => <li key={t}><b>{t}</b><span>{d}</span></li>)}
            </ol>
            <Btn style={{ width: "100%" }} onClick={downloadAdvisoryPdf}>⬇ Download Official Gazette (PDF)</Btn>
            <div className="center"><a href="#" className="link" onClick={(e) => { e.preventDefault(); onNavigate && onNavigate("Nearby Services"); }}>Locate Free Ward Vaccination Camp →</a></div>
          </div>
        </Card>
      </div>
      <div className="fac">
        <Card title="NEARBY VETERINARY FACILITIES" aside="Govt & Municipal Hubs">
          {FACILITIES.map((f) => <Row key={f.name} item={f} tagClass="km" onNavigate={onNavigate} onAction={onRowAction} />)}
        </Card>
        <Card title="EMPANELED RESCUE ORGANIZATIONS" aside="Verified State Partners">
          {RESCUE.map((r) => <Row key={r.name} item={r} tagClass="km" onNavigate={onNavigate} onAction={onRowAction} />)}
        </Card>
      </div>
    </main>
  );
}

function DesktopDashboard() {
  const [active, setActive] = useState("Dashboard");
  const [driveContent, setDriveContent] = useState(null);
  const citizenUser = useCitizenUser();
  const { lang, changeLang, t } = useLanguage();
  const [cases, setCases] = useState(loadCitizenCases);
  const [selectedCase, setSelectedCase] = useState(null);
  const [flash, setFlash] = useState("");
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [a11y, setA11y] = useState(() => {
    const saved = readCitizenJSON(A11Y_KEY, {});
    return { largeText: false, highContrast: false, ...(saved || {}) };
  });

  useEffect(() => {
    fetch("/api/content/citizen/desktop/hero")
      .then((r) => r.json())
      .then((d) => setDriveContent(d?.item?.body || null))
      .catch(() => setDriveContent(null));
  }, []);

  const closeCaseModal = useCallback(() => setSelectedCase(null), []);

  const handleSignOut = useCallback(() => {
    const basePath = window.location.pathname.replace(/\/[^/]*$/, "") || "";
    void endSession(`${window.location.origin}${basePath}/`);
  }, []);

  const toggleA11y = useCallback((key) => {
    setA11y((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try { localStorage.setItem(A11Y_KEY, JSON.stringify(next)); } catch (e) { /* ignore */ }
      return next;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (!event.altKey) return;
      const tag = (event.target && event.target.tagName) || "";
      if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
      const key = (event.key || "").toLowerCase();
      if (key === "a") { event.preventDefault(); toggleA11y("largeText"); }
      if (key === "c") { event.preventDefault(); toggleA11y("highContrast"); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleA11y]);

  const handleCreateCase = useCallback((data) => {
    const saved = readCitizenJSON(EXTRA_CASES_KEY, []);
    const extra = Array.isArray(saved) ? saved : [];
    const newCase = {
      id: `PS-2026-${String(1510 + extra.length + 1).padStart(5, "0")}`,
      animal: data.species,
      note: data.condition,
      place: data.location,
      near: data.landmark || "Landmark not provided",
      when: "Just now",
      src: data.photoName ? `Citizen Report • ${data.photoName}` : "Citizen Web Report",
      status: "Report Received",
      tone: "a",
      unit: "Awaiting Assignment",
      team: "State Control Room",
      cta: "Track",
      contact: data.contact,
      steps: [
        ["Just now", "1. Report Submitted & Logged", "Incident recorded through the citizen portal and queued for state triage."],
        ["Pending", "2. Telemetry Triage", "Control room is reviewing the report and severity grade."],
        ["Pending", "3. Responder Dispatch", "A verified veterinary responder will be assigned shortly.", true]
      ]
    };
    try { localStorage.setItem(EXTRA_CASES_KEY, JSON.stringify([...extra, newCase])); } catch (e) { /* ignore */ }
    setCases((prev) => [...prev, newCase]);
    setFlash(`Report submitted — case ${newCase.id} is now in My Cases.`);
    return newCase;
  }, []);

  const handleRowAction = (label, item) => {
    if (/Dispatch/i.test(label)) {
      if (window.confirm(`Call 1962 to request dispatch for ${item.name}?`)) window.location.href = "tel:1962";
    } else if (/Directory/i.test(label)) {
      setActive("Rescue Network");
    } else if (/Track/i.test(label)) {
      if (cases[0]) setSelectedCase(cases[0]);
      else setActive("My Cases");
    } else {
      setActive("Nearby Services");
    }
  };

  const query = search.trim().toLowerCase();
  const searchResults = query ? [
    ...NAV.filter((n) => (t.nav[n] || n).toLowerCase().includes(query) || n.toLowerCase().includes(query))
      .map((n) => ({ label: t.nav[n] || n, kind: "Section", run: () => setActive(n) })),
    ...cases.filter((c) => [c.id, c.animal, c.place, c.status].some((v) => String(v || "").toLowerCase().includes(query)))
      .map((c) => ({ label: `${c.id} — ${c.animal}`, kind: "Case", run: () => { setActive("My Cases"); setSelectedCase(c); } })),
    ...FACILITIES.filter((f) => [f.name, f.l1, f.l2].some((v) => String(v || "").toLowerCase().includes(query)))
      .map((f) => ({ label: f.name, kind: "Facility", run: () => setActive("Nearby Services") })),
    ...SERVICES.filter(([title, desc]) => [title, desc].some((v) => String(v || "").toLowerCase().includes(query)))
      .map(([title]) => {
        const target = SERVICE_TARGETS[title] || "Veterinary Services";
        return { label: title, kind: "Service", run: () => setActive(target.startsWith("tel:") ? "Veterinary Services" : target) };
      })
  ].slice(0, 8) : [];

  return (
    <div className={`ps${a11y.largeText ? " a11y-large" : ""}${a11y.highContrast ? " a11y-contrast" : ""}`}>
      <style>{CSS_PS}</style>
      <div className="app">
        <aside>

          {NAV.map((n) => (
            <a key={n} href="#" className={`nav${n === active ? " on" : ""}`} onClick={(e) => { e.preventDefault(); setActive(n); }}>
              {t.nav[n] || n}
            </a>
          ))}
          <div className="foot">
            <a href="#" onClick={(e) => { e.preventDefault(); setActive("Settings"); }}>{t.settings}</a>
            <a href="#" onClick={(e) => { e.preventDefault(); setActive("Accessibility"); }}>{t.accessibility}</a>
            <a href="#" onClick={(e) => { e.preventDefault(); handleSignOut(); }}>
              {t.signOut}
            </a>
            <div className="legal" style={{ whiteSpace: "pre-line" }}>{t.ministry}</div>
          </div>
        </aside>

        <div>
          <header>
            <span className="crumb">{t.homePortal}</span>
            <span className="loc">{t.location}</span>
            <div
              className="searchwrap"
              onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSearchOpen(false); }}
            >
              <input
                type="search"
                className="search"
                role="combobox"
                value={search}
                placeholder={t.searchPlaceholder}
                aria-label="Search sections, cases, facilities and services"
                aria-autocomplete="list"
                aria-expanded={searchOpen && !!query}
                aria-controls="ps-search-results"
                onChange={(e) => { setSearch(e.target.value); setSearchOpen(true); }}
                onFocus={() => setSearchOpen(true)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") { setSearchOpen(false); setSearch(""); e.currentTarget.blur(); }
                }}
              />
              {searchOpen && query && (
                <div id="ps-search-results" className="search-results" role="listbox" aria-label="Search results">
                  {searchResults.length === 0 && <div className="empty">No matches found</div>}
                  {searchResults.map((result, index) => (
                    <button
                      key={`${result.kind}-${index}`}
                      type="button"
                      role="option"
                      aria-selected="false"
                      onClick={() => { result.run(); setSearchOpen(false); setSearch(""); }}
                    >
                      <b>{result.label}</b><small>{result.kind}</small>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="lang" style={{ flexShrink: 0 }}>
              <LanguageSelector variant="desktop" theme="light" />
            </div>
            <button
              type="button"
              className="user"
              title={`Logged in as ${citizenUser.email || citizenUser.name} (${citizenUser.role})`}
              aria-label={`Open profile for ${citizenUser.name}`}
              onClick={() => setActive("Profile")}
            >
              <span className="av" style={{ display: "grid", placeItems: "center", fontWeight: "700", color: "var(--accent-ink)" }}>
                {citizenUser.initials}
              </span>
              <div style={{ minWidth: 0 }}>
                <b style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "160px" }}>
                  {citizenUser.name}
                </b>
                <span style={{ fontSize: "11px", color: "var(--mute)", display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "160px" }}>
                  {citizenUser.email || citizenUser.role}
                </span>
              </div>
            </button>

          </header>

          <SectionView
            active={active}
            onNavigate={setActive}
            driveContent={driveContent}
            citizenUser={citizenUser}
            t={t}
            cases={cases}
            onCreateCase={handleCreateCase}
            onOpenCase={setSelectedCase}
            onRowAction={handleRowAction}
            onSignOut={handleSignOut}
            flash={flash}
            a11y={a11y}
            onA11yToggle={toggleA11y}
          />
        </div>
      </div>
      <CaseDetailModal item={selectedCase} onClose={closeCaseModal} onNavigate={setActive} />
    </div>
  );
}

/* ---------- Styles (scoped under .ps) ---------- */
const CSS_PS = `
html, body { scroll-behavior: smooth !important; scrollbar-width: none !important; -ms-overflow-style: none !important; }
*::-webkit-scrollbar, html::-webkit-scrollbar, body::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; background: transparent !important; }
* { scrollbar-width: none !important; -ms-overflow-style: none !important; scroll-behavior: smooth; }

.ps{--bg:#f6f7f9;--card:#fff;--ink:#1b2430;--mute:#5d6877;--line:#e3e7ee;--side:#eef1f5;--accent:#e9a84c;--accent-ink:#3a2500;--rust:#a8431f;--brown:#7a4d0a;--green:#1b7a34;--soft:#eef2fb;--chip:#fbe3d6;--chip-ink:#a8431f;--ok:#d6f5dc;
background:var(--bg);color:var(--ink);font:14px/1.45 Inter,system-ui,sans-serif}
@media(prefers-color-scheme:dark){.ps{--bg:#12161c;--card:#1b212a;--ink:#e8ecf2;--mute:#9aa6b6;--line:#2c3541;--side:#171c23;--soft:#222c3d;--chip:#4a2a1c;--chip-ink:#ffb594;--ok:#1d3d27;--green:#6fd08a}}
.ps *{box-sizing:border-box}.ps a{color:inherit;text-decoration:none}
.ps .app{display:grid;grid-template-columns:216px minmax(0,1fr);min-height:100vh;transition:grid-template-columns .3s ease}
.ps .app.sidebar-collapsed{grid-template-columns:0 minmax(0,1fr) !important}
.ps aside.ps-sidebar-collapsed{display:none !important;width:0 !important;padding:0 !important;overflow:hidden !important}
.ps aside{background:var(--side);padding:16px 10px;display:flex;flex-direction:column;gap:2px;position:sticky;top:0;height:100vh}
.ps .logo{display:flex;align-items:center;gap:8px;font-weight:700;padding:4px 8px 18px}
.ps .logo i{width:30px;height:30px;border-radius:8px;background:#1d6b3a;display:grid;place-items:center;font-style:normal}
.ps .nav{padding:9px 12px;border-radius:8px;color:var(--mute)}
.ps .nav.on{background:var(--accent);color:var(--accent-ink);font-weight:600}
.ps .foot{margin-top:auto;font-size:12px;color:var(--mute);padding:8px 12px;border-top:1px solid var(--line)}
.ps .foot a{display:block;padding:6px 0}.ps .legal{margin-top:12px;font-size:11px}
.ps header{display:flex;flex-wrap:wrap;align-items:center;gap:14px;padding:10px 24px;background:var(--card);border-bottom:1px solid var(--line);position:sticky;top:0;z-index:5}
.ps .crumb{color:var(--mute)}.ps .crumb b{color:var(--ink);font-weight:500}
.ps .loc{background:var(--soft);border-radius:20px;padding:6px 12px;font-size:13px}
.ps .searchwrap{position:relative;flex:1 1 240px;min-width:200px;max-width:340px}
.ps .search{width:100%;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:7px 12px;color:var(--ink);font:inherit}
.ps .search::placeholder{color:var(--mute)}
.ps .search:focus{outline:2px solid var(--accent);outline-offset:1px;border-color:var(--accent)}
.ps .search-results{position:absolute;top:calc(100% + 6px);left:0;right:0;background:var(--card);border:1px solid var(--line);border-radius:8px;box-shadow:0 12px 30px rgba(0,0,0,.18);z-index:20;max-height:320px;overflow:auto;padding:4px}
.ps .search-results button{display:flex;justify-content:space-between;gap:8px;width:100%;text-align:left;padding:8px 10px;border:0;background:none;border-radius:6px;cursor:pointer;font:inherit;color:var(--ink)}
.ps .search-results button:hover,.ps .search-results button:focus-visible{background:var(--soft)}
.ps .search-results small{color:var(--mute);font-size:11px;white-space:nowrap}
.ps .search-results .empty{padding:10px;color:var(--mute);font-size:12px}
.ps .lang{display:flex;align-items:center;margin-left:auto;font-size:13px;color:var(--mute)}
.ps .user{display:flex;gap:10px;align-items:center;font-size:12px;line-height:1.2;background:none;border:0;color:inherit;font-family:inherit;cursor:pointer;padding:0;white-space:nowrap;flex-shrink:0}.ps .user b{font-size:13px;display:block}
.ps .av{width:36px;height:36px;border-radius:50%;background:var(--accent)}
.ps main{padding:20px 24px 40px;max-width:100%}
.ps .tag{font-size:11px;font-weight:600;background:var(--chip);color:var(--chip-ink);border-radius:12px;padding:2px 9px;display:inline-block}
.ps .tag.amber{background:#fde8d2;color:var(--brown)}
.ps h1{font-size:28px;margin:6px 0 2px}
.ps .top{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;align-items:flex-start}
.ps .flex{display:flex;gap:10px}.ps .muted{color:var(--mute)}.ps .sm12{font-size:12px}.ps .block{display:block}.ps .center{text-align:center;margin-top:12px}
.ps .link{color:var(--rust);font-size:13px}
.ps .btn{border:1px solid var(--line);background:var(--soft);color:var(--ink);border-radius:8px;padding:9px 16px;font:600 13px Inter,system-ui,sans-serif;cursor:pointer}
.ps .btn.rust{background:var(--rust);color:#fff;border-color:var(--rust)}.ps .btn.sm{padding:6px 12px}
.ps .btn:focus-visible,.ps a:focus-visible,.ps button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.ps .bar{background:var(--soft);border-radius:10px;padding:12px 16px;margin:14px 0 22px;font-size:13px;display:flex;gap:20px;flex-wrap:wrap}
.ps .card{background:var(--card);border:1px solid var(--line);border-radius:10px;margin-bottom:22px;overflow:hidden}
.ps .ch{padding:14px 16px;display:flex;justify-content:space-between;align-items:center;gap:10px;border-bottom:1px solid var(--line);font-weight:600}
.ps .ch small{font-weight:400;color:var(--mute)}
.ps .dir{display:grid;grid-template-columns:repeat(3,1fr)}
.ps .dir a{padding:16px;display:flex;gap:12px;border-right:1px solid var(--line);border-bottom:1px solid var(--line)}
.ps .dir a:nth-child(3n){border-right:0}.ps .dir a:nth-last-child(-n+3){border-bottom:0}
.ps .dir b{display:block;font-size:13px}.ps .dir span{font-size:12px;color:var(--mute)}
.ps .ico{flex:none;width:38px;height:38px;border-radius:8px;background:var(--chip);display:grid;place-items:center}
.ps .scroll{overflow-x:auto}.ps table{width:100%;border-collapse:collapse;min-width:820px}
.ps th{text-align:left;font-size:11px;letter-spacing:.04em;background:var(--soft);padding:12px 14px;color:var(--mute);text-transform:uppercase}
.ps td{padding:16px 14px;border-top:1px solid var(--line);font-size:13px}
.ps td small,.ps .row small{display:block;color:var(--mute);font-size:12px}
.ps td small.ok{color:var(--green)}
.ps .id{font:12px ui-monospace,monospace;background:var(--soft);padding:3px 6px;border-radius:4px}
.ps .st{border-radius:6px;padding:5px 10px;font-weight:600;font-size:12px;white-space:nowrap}
.ps .st.a{background:var(--chip);color:var(--chip-ink)}.ps .st.b{background:var(--ok);color:var(--green)}
.ps .cols{display:grid;grid-template-columns:1.55fr 1fr;gap:22px;align-items:start}
.ps .tl{padding:8px 16px 16px}.ps .step{display:flex;gap:12px;padding:10px 0}
.ps .dot{flex:none;width:18px;height:18px;border-radius:50%;background:var(--green);color:#fff;font-size:11px;display:grid;place-items:center;margin-top:2px}
.ps .step.cur{background:var(--soft);border-radius:8px;padding:10px}.ps .step.cur .dot{background:var(--rust)}.ps .step.cur b{color:var(--rust)}
.ps .step p{margin:2px 0 0;color:var(--mute);font-size:12.5px}.ps .step b{font-size:13px}
.ps .step time{margin-left:auto;font:11px ui-monospace,monospace;color:var(--mute);white-space:nowrap}
.ps .cap{display:flex;gap:12px;background:var(--soft);border-radius:8px;padding:12px;margin:8px 16px 16px;font-size:12.5px}
.ps .cap code{font-size:11px;color:var(--mute)}
.ps .ph{flex:none;width:84px;height:68px;border-radius:6px;background:linear-gradient(135deg,#6a8f6a,#c9a66b)}
.ps .bul .hd{background:var(--brown);color:#fff;padding:18px}.ps .bul .hd small{opacity:.8;font-size:11px}
.ps .bul h3{margin:12px 0 0;font-size:15px}.ps .bul .bd{padding:16px}.ps .bul h4{margin:10px 0 4px;font-size:15px}
.ps .bul ol{margin:12px 0;padding-left:20px;font-size:13px}.ps .bul li{margin-bottom:10px}
.ps .bul li span{display:block;color:var(--mute);font-size:12px}
.ps .fac{display:grid;grid-template-columns:1fr 1fr;gap:22px}
.ps .row{padding:14px 16px;border-top:1px solid var(--line);display:flex;justify-content:space-between;gap:10px;font-size:12.5px}
.ps .row b{font-size:13.5px}.ps .acts{display:flex;gap:6px;align-items:center;flex:none}
.ps .km{background:var(--ok);color:var(--green);font-size:10.5px;padding:1px 6px;border-radius:4px;font-weight:600}
.ps .ok{color:var(--green);font-weight:600}
/* 901–980px keeps the sidebar, search and language selector visible. */
@media(max-width:980px){.ps .dir{grid-template-columns:1fr 1fr}.ps .dir a{border-right:0!important;border-bottom:1px solid var(--line)!important}}
@media(max-width:760px){.ps .app{grid-template-columns:minmax(0,1fr)}.ps aside{display:none}.ps .cols,.ps .fac{grid-template-columns:1fr}.ps .searchwrap,.ps .lang{display:none}}
@media(max-width:560px){.ps .dir{grid-template-columns:1fr}.ps main{padding:16px}.ps header{padding:10px 14px}}
.ps .ps-modal-scrim{position:fixed;inset:0;background:rgba(9,14,22,.55);display:grid;place-items:center;z-index:50;padding:18px}
.ps .ps-modal{background:var(--card);border:1px solid var(--line);border-radius:12px;width:min(640px,100%);max-height:86vh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.3)}
.ps .ps-modal .ch{position:sticky;top:0;background:var(--card);z-index:1}
.ps .ps-modal .tl{padding:4px 0}
.ps.a11y-large main{font-size:16px}
.ps.a11y-large .btn,.ps.a11y-large .nav,.ps.a11y-large td,.ps.a11y-large th,.ps.a11y-large .row{font-size:15px}
.ps.a11y-contrast{--bg:#05070a;--card:#0d1117;--ink:#fff;--mute:#e4e9f0;--line:#98a2b3;--side:#0b0f14;--accent:#ffd166;--accent-ink:#1a1200;--rust:#ff8a65;--brown:#ffcf8a;--green:#7ee2a0;--soft:#182231;--chip:#3a2416;--chip-ink:#ffd0b5;--ok:#133a21}
`;

// =========================================================================
// MOBILE DASHBOARD (from Mobile.jsx) — rendered on small/touch viewports
// =======================================================================

/* ---------- Data ---------- */
const PHOTO = "https://lh3.googleusercontent.com/aida/AEtjO1Uu8vYeH4UipY1zIGPDWSGhRNzOLYjhjiUpbsFXyrGqHXWCybPg1PlckJhmxjjtqIYCVX81a9gIhPEbUEt3hrPxTq1FKyrve7fT6XV_NrnpYEZDl5qscqb5K7kVH4gKW4ylVRaIieveGE8rqMJWJOP45vIsShW4hBpTjwTIB02nZzfMnn2qU8yaWpJb9zxmeBhFt9on01-Z_S0veP_xY11yDGrSy8HvEmyDdF-wsH22Tw8473heBECl-Q";
const VET_PHOTO = "https://lh3.googleusercontent.com/aida/AEtjO1WKef0Qzpy12losShxbA6ZnM3DymJNAOhFVmrwq15blazeHTUNoSMHXxhdRrwA4D5OnNn2lVkh2y5ySm6hrcuS4gjsoFwHROmf8UWSoZeLCoXUfc4-KDpmYqIXiavOIX9IbIY0fsMIFO0F_1feEFBCUCsKu-pya9n-95VzTSjwGb9uoMMrXzqmlVfpebgvDOcLkmBR0VVZ32rqRt4dWCetMJP4Dub4MXVWU5EzOxHajB1j_KzVTSLwQ2vA";

const TITLES = { home: "Animal Welfare • Home", report: "Emergency Intake Wizard", nearby: "Nearby Veterinary & Rescue", cases: "Registered Cases & Telemetry", services: "Public Service Directory" };

const TABS = [["home", "Home", "home"], ["report", "Report", "crisis_alert"], ["nearby", "Nearby", "near_me"], ["cases", "Cases", "assignment"], ["services", "Services", "grid_view"]];

const QUICK = [["Nearby Vet", "local_hospital", "nearby", "mint"], ["Shelters", "fence", "nearby", "sand"], ["My Cases", "assignment_turned_in", "cases", "blue"], ["Services", "grid_view", "services", "teal"]];

const SPECIES = [["🐕", "Dog", "Dog (Street / Pet)"], ["🐄", "Cow / Calf", "Cow / Calf / Cattle"], ["🐈", "Cat", "Cat / Kitten"], ["🐐", "Goat", "Goat / Sheep"], ["🐃", "Buffalo", "Buffalo"], ["🕊️", "Other / Bird", "Bird / Other"]];
const CONDITIONS = [["🚨 Accident Trauma", "Accident Trauma"], ["🩸 Severe Bleeding", "Severe Bleeding / Fracture"], ["⚠️ Unable to Walk", "Downer (Unable to Walk)"], ["🩹 Maggot Infection", "Maggot Wound / Infection"]];

const FILTERS = [["all", "All Units (8)"], ["vet", "Vet Clinics"], ["shelter", "Shelters"], ["ambulance", "Ambulances"]];
const M_FACILITIES = [
  { kind: "vet", open: true, tag: "Open 24x7", d: "1.8 km", name: "Salt Lake State Vet Clinic", sub: "Trauma surgery, digital X-ray, kennels", tel: "03323371962" },
  { kind: "vet", tag: "Closes 8 PM", d: "3.2 km", name: "Beleghata Municipal Animal Ward", sub: "Sterilization, anti-rabies, wounds", tel: "03323700012" },
  { kind: "shelter", open: true, tag: "Open 24x7", d: "4.1 km", name: "North Kolkata Animal Shelter", sub: "Cattle rehabilitation & adoption", tel: "1962" },
];
const MARKERS = [
  { kind: "vet", icon: "local_hospital", label: "Salt Lake Vet (1.8km)", top: "28%", left: "78%", cls: "big green" },
  { kind: "shelter", icon: "fence", label: "Beleghata Ward", top: "52%", left: "48%", cls: "rust" },
  { kind: "ambulance", icon: "ambulance", label: "Van #04 (0.8km)", top: "40%", left: "28%", cls: "dark", up: true },
];

const M_CASES = [
  { id: "PS-10482", status: "In Treatment (OT)", live: true, title: "Injured Street Dog (Hind Paw Trauma)", where: "Shyambazar Five Point • Handled by Belgharia Civic Team", foot: "Dr. Suniti Sen (BVSc)" },
  { id: "PS-10390", status: "Sheltered & Stable", title: "Abandoned Indigenous Gir Calf", where: "Rajarhat Expressway • Admitted to State Gaushala Care", foot: "Updated 2 days ago", foot2: "Health Log Verified ✓" },
  { id: "PS-10214", status: "Resolved & Released", title: "Stray Cat Fracture Recovery", where: "Shyambazar • Fostered & Vaccinated", dim: true },
];

const STAGES = [
  ["done", "1. Report Received & Geo-tagged (08:31 AM)"], ["done", "2. Civic Team Assigned (08:34 AM)"], ["done", "3. Mobile Ambulance Dispatched (08:42 AM)"],
  ["now", "4. Veterinary Care & Dressing (In Progress)"], ["todo", "5. Follow-up & Area Release"],
];

const M_SERVICES = [
  ["1. Emergency Intervention", "rust", [["crisis_alert", "Report Distressed Animal (Wizard)", "report"], ["call", "Dial National Animal SOS: 1962", "tel:1962"]]],
  ["2. Clinical Veterinary", "green", [["local_hospital", "Locate Verified Polyclinics", "nearby"], ["vaccines", "Rabies & Leptospirosis Schedule", null, "Free"]]],
  ["3. Support & Information", "mute", [["policy", "Government Advisories & Circulars", null, "download"], ["volunteer_activism", "Certified First Aider Corps", null, "Join"]]],
];

const DRAWER = [
  ["Emergency Services", [["crisis_alert", "Report an Animal", "report", "rust"], ["call", "Dial National SOS (1962)", "tel:1962"], ["near_me", "Nearby Help & Units", "nearby"]]],
  ["Animal Care & Health", [["local_hospital", "Veterinary Polyclinics", "services"], ["vaccines", "Vaccination Programs", "services"], ["fence", "Registered Shelters", "nearby"]]],
  ["My Activity", [["assignment", "My Reports & Cases (2)", "cases"], ["notifications", "Notifications", "cases"]]],
];
const INFO = ["About PashuSahay Network", "Standard Operating Procedures", "Public Grievance Redressal"];

/* ---------- Pieces ---------- */
const Ic = ({ n, s }) => <span className="mi" style={s ? { fontSize: s } : undefined}>{n}</span>;

/* ---------- App ---------- */
function MobileDashboard() {
  const [screen, setScreen] = useState("home");
  const [drawer, setDrawer] = useState(false);
  const [modal, setModal] = useState(false);
  const citizenUser = useCitizenUser();
  const { lang, changeLang, t } = useLanguage();
  const [step, setStep] = useState(1);
  const [sent, setSent] = useState(false);
  const [species, setSpecies] = useState(SPECIES[0][2]);
  const [cond, setCond] = useState(CONDITIONS[0][1]);
  const [landmark, setLandmark] = useState("Opposite Roy Sweets, Bidhan Sarani Lane 2");
  const [filter, setFilter] = useState("all");
  const [nearbyQuery, setNearbyQuery] = useState("");

  const go = (s) => { setScreen(s); setDrawer(false); };
  const startReport = () => { setStep(1); setSent(false); go("report"); };
  const next = () => (step < 4 ? setStep(step + 1) : setSent(true));
  const openCase = () => setModal(true);
  const facs = M_FACILITIES.filter((f) => filter === "all" || f.kind === filter)
    .filter((f) => {
      const q = nearbyQuery.trim().toLowerCase();
      return !q || `${f.name} ${f.sub} ${f.d}`.toLowerCase().includes(q);
    });

  const act = (target) => (target === "report" ? startReport() : target?.startsWith("tel:") ? (window.location.href = target) : target && go(target));

  return (
    <div className="ma">
      <style>{CSS_MH}</style>

      {/* Header */}
      <header>
        <button className="brand" onClick={() => go("home")} aria-label="Go to PashuSahay Home">
          <span className="logo"><Ic n="pets" s={20} /></span>
          <span><b>PashuSahay <small>GOVT REF</small></b><em>{t.mobile.titles[screen] || TITLES[screen]}</em></span>
        </button>
        <button className="hbtn bell" onClick={() => go("cases")} aria-label="Notifications"><Ic n="notifications" /><i /></button>
        <button className="hbtn" onClick={() => setDrawer(true)} aria-label="Open menu"><Ic n="menu" s={26} /></button>
      </header>

      <main>
        {/* HOME */}
        {screen === "home" && (
          <section className="scr pad gap">
            <div className="dist">
              <Ic n="location_on" />
              <div><small>{t.mobile.activeDistrict}</small><b>{t.mobile.kolkataWb}</b></div>
              <button onClick={() => go("nearby")}>{lang === "bn" ? "পরিবর্তন" : (lang === "hi" ? "बदलें" : "Change")}</button>
            </div>
            <div><h1>{t.mobile.emergencyNearYou}</h1><p className="sub">{t.mobile.heroSub}</p></div>

            <div className="hero">
              <div className="row between"><span className="chip"><i className="ping" /> {t.mobile.intakeReady}</span><small>{t.mobile.tollFree}</small></div>
              <h2>{t.mobile.heroTitle}</h2>
              <p>{t.mobile.heroSub}</p>
              <div className="row gap8">
                <button className="report" onClick={startReport}><Ic n="crisis_alert" s={18} /> {t.mobile.reportBtn}</button>
                <a className="sos" href="tel:1962"><Ic n="call" s={17} /> {t.mobile.sosBtn}</a>
              </div>
            </div>

            <div className="quick">
              {QUICK.map(([l, ic, to, tone]) => (
                <button key={l} onClick={() => go(to)}><span className={`bub ${tone}`}><Ic n={ic} s={18} /></span>{l}</button>
              ))}
            </div>

            <div className="units">
              <span className="uic"><Ic n="explore" s={20} /></span>
              <div><b>3 Support Units Nearby <i className="dot" /></b><small>Salt Lake Polyclinic • Ward 1-28 Van</small></div>
              <button onClick={() => go("nearby")}>MAP <Ic n="arrow_forward" s={14} /></button>
            </div>

            <div className="notice">
              <Ic n="campaign" s={18} />
              <p><b>Monsoon Advisory:</b> Free Rabies & Leptospirosis camps active in Ward 5 & 14.</p>
              <button onClick={() => go("services")}>View</button>
            </div>
          </section>
        )}

        {/* REPORT WIZARD */}
        {screen === "report" && (
          <section className="scr pad white wiz">
            <div className="wh">
              <div className="row between">
                <span className="wt"><i className="rd" /> Report an Animal</span>
                <span className="step">{sent ? "Dispatched" : `Step ${step} of 4`}</span>
              </div>
              <div className="bars">{[1, 2, 3, 4].map((i) => <i key={i} className={i <= step ? "on" : ""} />)}</div>
            </div>

            <div className="wbody">
              {sent ? (
                <div className="center gap">
                  <span className="okc"><Ic n="check_circle" s={36} /></span>
                  <span className="caseid">Case ID: #PS-10482</span>
                  <h2>REPORT RECEIVED</h2>
                  <p className="sub">Emergency dispatch alert transmitted to North Kolkata Rapid Triage Unit. First-aid ambulance en route.</p>
                  <button className="pbtn" onClick={openCase}><Ic n="track_changes" s={18} /> TRACK CASE NOW</button>
                  <button className="gbtn" onClick={() => go("home")}>Back to Home</button>
                </div>
              ) : step === 1 ? (
                <div className="gap">
                  <div className="row between"><label>Step 1: Visual Evidence & Scene</label><span className="gps">GPS Auto-Attached</span></div>
                  <div className="cam">
                    <img src={PHOTO} alt="Street photo of dog being treated" />
                    <div className="ov"><div className="row between"><span>● REC • 1080P</span><span>EXIF: 22.57° N, 88.36° E</span></div><div className="row between"><span>Triage Frame Ready</span><span className="grn">1 Photo Loaded</span></div></div>
                  </div>
                  <div className="two"><button className="gbtn bd" onClick={() => setStep(1)}><Ic n="photo_camera" s={18} /> Retake Photo</button><button className="gbtn bd" onClick={() => setStep(1)}><Ic n="photo_library" s={18} /> From Gallery</button></div>
                </div>
              ) : step === 2 ? (
                <div className="gap">
                  <label>What animal needs help?</label>
                  <div className="g3">
                    {SPECIES.map(([e, l, v]) => <button key={v} className={`opt${species === v ? " on" : ""}`} onClick={() => setSpecies(v)}><span>{e}</span>{l}</button>)}
                  </div>
                  <label>Observable Condition / Urgency</label>
                  <div className="g2">
                    {CONDITIONS.map(([l, v]) => <button key={v} className={`opt left rust${cond === v ? " on" : ""}`} onClick={() => setCond(v)}>{l}</button>)}
                  </div>
                </div>
              ) : step === 3 ? (
                <div className="gap">
                  <label>Step 3: Confirm GPS Location</label>
                  <div className="mini">
                    <svg viewBox="0 0 320 180"><rect width="320" height="180" fill="#f1f5f9" /><path d="M-10 60L330 70" stroke="#cbd5e1" strokeWidth="12" /><path d="M120-10L140 190" stroke="#cbd5e1" strokeWidth="14" /><path d="M40 190C90 120 200 130 330 30" stroke="#94a3b8" strokeWidth="6" /><rect x="180" y="20" width="100" height="50" rx="6" fill="#dcfce7" /><text x="195" y="48" fontSize="9" fontWeight="700" fill="#15803d">DESHABANDHU PARK</text></svg>
                    <div className="pin"><span><Ic n="location_on" s={20} /></span><em>Shyambazar Five Point Crossing</em></div>
                    <button className="recenter" onClick={() => setFilter("all")}><Ic n="my_location" s={13} /> Re-center GPS</button>
                  </div>
                  <label className="sm">Nearby Landmark / Street Detail</label>
                  <input value={landmark} onChange={(e) => setLandmark(e.target.value)} />
                </div>
              ) : (
                <div className="gap">
                  <label>Step 4: Review Triage Dispatch</label>
                  <div className="sum">
                    <div className="row gap12"><img src={PHOTO} alt="Case thumbnail" /><div><span className="hp">High Priority Rescue</span><h3>{species}</h3><small>{cond}</small></div></div>
                    <div className="kv"><span>Dispatch Location:</span><b>{landmark || "Shyambazar Five Point, Kolkata"}</b></div>
                    <div className="kv"><span>Nearest Responding Base:</span><b className="grn2">Belgharia Civic Mobile Vet Van</b></div>
                  </div>
                  <div className="ver"><Ic n="verified_user" s={18} /><p>Official telemetry logged under West Bengal Animal Welfare Emergency Network. A veterinary paramedic will confirm intake within 4 minutes.</p></div>
                </div>
              )}
            </div>

            {!sent && (
              <div className="wf">
                <button className="gbtn" disabled={step === 1} onClick={() => setStep(step - 1)}>← BACK</button>
                <button className={`pbtn grow${step === 4 ? " rust" : ""}`} onClick={next}>
                  {step === 4 ? <>SUBMIT EMERGENCY REPORT <Ic n="send" s={18} /></> : <>CONTINUE <Ic n="arrow_forward" s={18} /></>}
                </button>
              </div>
            )}
          </section>
        )}

        {/* NEARBY */}
        {screen === "nearby" && (
          <section className="scr col map">
            <div className="mtop">
              <div className="search"><Ic n="search" s={20} /><input value={nearbyQuery} onChange={(e) => setNearbyQuery(e.target.value)} placeholder="Search vet polyclinics, shelters, ward..." /></div>
              <div className="chips">{FILTERS.map(([k, l]) => <button key={k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>{l}</button>)}</div>
            </div>
            <div className="canvas">
              <svg viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice"><rect width="400" height="500" fill="#e9eeea" /><path d="M40-10C60 120 20 280 50 510L-10 510L-10-10Z" fill="#cbe2ec" /><path d="M-10 80L410 90" stroke="#d5dfd9" strokeWidth="14" /><path d="M-10 210L410 220" stroke="#d5dfd9" strokeWidth="16" /><path d="M-10 350L410 340" stroke="#d5dfd9" strokeWidth="12" /><path d="M120-10L140 510" stroke="#d5dfd9" strokeWidth="12" /><path d="M260-10L280 510" stroke="#d5dfd9" strokeWidth="16" /><path d="M80 500C150 350 280 260 410 160" stroke="#fef08a" strokeWidth="8" /><rect x="150" y="110" width="80" height="70" rx="8" fill="#d1fae5" /><text x="160" y="145" fontSize="9" fontWeight="700" fill="#047857">MAIDAN ZONE</text></svg>
              {MARKERS.filter((m) => filter === "all" || m.kind === filter).map((m) => (
                <div key={m.label} className="mk" style={{ top: m.top, left: m.left }}>
                  <span className={`pinb ${m.cls}`}><Ic n={m.icon} s={14} /></span>
                  <em className={m.up ? "up" : ""}>{m.label}</em>
                </div>
              ))}
              <span className="me" />
            </div>
            <div className="mbot">
              <div className="row between"><span className="cap">Nearby Facilities ({facs.length})</span><span className="gps">All Gov & Civic Verified</span></div>
              <div className="hs">
                {facs.length === 0 && <p className="sub">No units of this type are in range right now. Call 1962 for dispatch.</p>}
                {facs.map((f) => (
                  <div key={f.name} className="fac">
                    <div className="row between"><span className={`ft${f.open ? " o" : ""}`}>{f.tag}</span><small>📍 {f.d}</small></div>
                    <h4>{f.name}</h4><p>{f.sub}</p>
                    <div className="two"><a className="gbtn bd sm" href={`tel:${f.tel}`}><Ic n="call" s={13} /> Call</a><button className="pbtn sm" onClick={() => setScreen("nearby")}><Ic n="directions" s={13} /> Directions</button></div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* M_CASES */}
        {screen === "cases" && (
          <section className="scr pad gap">
            <div className="row between">
              <div><h2 className="gt">My Cases (2 Active)</h2><p className="sub">Citizen telemetry reports registered with PashuSahay</p></div>
              <div className="row gap8">
                <button className="gbtn sm bd" onClick={() => downloadCitizenRegistryPdf(M_CASES, citizenUser)}><Ic n="download" s={14} /> PDF</button>
                <button className="pbtn sm" onClick={startReport}><Ic n="add" s={14} /> New</button>
              </div>
            </div>
            {M_CASES.map((c, i) => (
              <div key={c.id} className={`case${i === 0 ? " first" : ""}${c.dim ? " dim" : ""}`} onClick={i === 0 ? openCase : undefined} role={i === 0 ? "button" : undefined} tabIndex={i === 0 ? 0 : undefined} onKeyDown={i === 0 ? (e) => e.key === "Enter" && openCase() : undefined}>
                <div className="row between"><span className="cid">#{c.id}</span><span className={c.live ? "rustt" : "grn2"}>{c.live && <i className="ping r" />} {c.status}</span></div>
                <h3>{c.title}</h3><p>{c.where}</p>
                {c.foot && <div className="cf"><span>{c.foot}</span>{c.live ? <b className="grn2">View Tracking Detail <Ic n="arrow_forward" s={14} /></b> : <b>{c.foot2}</b>}</div>}
              </div>
            ))}
            <div className="trans"><b>Government Triage Transparency Protocol</b><p>All citizen incident logs are immutable and archived with the Animal Welfare Board nodal database.</p></div>
          </section>
        )}

        {/* M_SERVICES */}
        {screen === "services" && (
          <section className="scr pad gap">
            <div><h2 className="gt">Public Service Directory</h2><p className="sub">Official welfare, veterinary, and civic programs</p></div>
            {M_SERVICES.map(([title, tone, items]) => (
              <div key={title} className="sgrp">
                <span className={`sl ${tone}`}>{title}</span>
                {items.map(([ic, label, to, extra]) => {
                  const T = to ? "button" : "div";
                  return (
                    <T key={label} className="srow" onClick={to ? () => act(to) : undefined}>
                      <span><Ic n={ic} s={16} /> {label}</span>
                      {extra === "download" ? <Ic n="download" s={16} /> : extra ? <em>{extra}</em> : <Ic n="chevron_right" s={16} />}
                    </T>
                  );
                })}
              </div>
            ))}
            <div className="langs" style={{ padding: "12px", background: "#f8f9fa", borderRadius: "10px", margin: "10px 0" }}>
              <LanguageSelector variant="full-grid" />
            </div>
          </section>
        )}
      </main>

      {/* Bottom tabs */}
      <nav>
        {TABS.map(([id, label, ic]) => (
          <button key={id} className={`tab${screen === id ? " on" : ""}${id === "report" ? " fab" : ""}`} onClick={() => go(id)}>
            {id === "report" ? <span className="fabc"><Ic n={ic} s={24} /><i /></span> : <span className="tic"><Ic n={ic} s={22} />{id === "cases" && <em>2</em>}</span>}
            <span>{t.mobile.tabs[id] || label}</span>
          </button>
        ))}
      </nav>

      {/* Case detail modal */}
      {modal && (
        <div className="scrim center-s" onClick={() => setModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Case tracking">
            <div className="mh2"><div><span>CASE #PS-10482</span><h3>Triage Telemetry Tracking</h3></div><button onClick={() => setModal(false)} aria-label="Close"><Ic n="close" s={20} /></button></div>
            <div className="mb">
              <div className="mph"><img src={VET_PHOTO} alt="Vets treating a dog" /><span>Belgharia OT Clinic • Day 2 Recovery</span></div>
              <div><h4>Injured Street Dog (Hind Paw Trauma)</h4><small>Location: Shyambazar Five Point Crossing • Reported 08:30 AM</small></div>
              <div className="stages"><b>RESCUE PROGRESSION</b>
                {STAGES.map(([st, t]) => <div key={t} className={st}><Ic n={st === "done" ? "check_circle" : st === "now" ? "sync" : "radio_button_unchecked"} s={16} />{t}</div>)}
              </div>
              <div className="off"><span>Assigned Officer:</span><b>Dr. Suniti Sen (BVSc, Belgharia)</b></div>
            </div>
            <div className="mf"><a className="gbtn bd grow" href="tel:1962"><Ic n="call" s={16} /> Call Support</a><button className="pbtn grow" onClick={() => { setModal(false); go("nearby"); }}><Ic n="location_on" s={16} /> View on Map</button></div>
          </div>
        </div>
      )}

      {/* Drawer */}
      {drawer && <div className="scrim" onClick={() => setDrawer(false)} />}
      <aside className={`drawer${drawer ? " open" : ""}`} aria-hidden={!drawer}>
        <div className="dh">
          <div className="row between"><div className="row gap8"><span className="logo"><Ic n="favorite" s={18} /></span><div><b>PashuSahay</b><small>Govt of India Partnered Telemetry</small></div></div><button onClick={() => setDrawer(false)} aria-label="Close menu"><Ic n="close" s={20} /></button></div>
          <div style={{ padding: "8px 10px", background: "rgba(255,255,255,0.08)", borderRadius: "8px", margin: "8px 0", display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ width: "32px", height: "32px", borderRadius: "50%", background: "#e9a84c", color: "#3a2500", display: "grid", placeItems: "center", fontWeight: "700", fontSize: "12px", flexShrink: 0 }}>
              {citizenUser.initials}
            </span>
            <div style={{ minWidth: 0, overflow: "hidden" }}>
              <b style={{ display: "block", fontSize: "13px", color: "#fff", lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{citizenUser.name}</b>
              <small style={{ color: "#a7d7c5", fontSize: "11px", display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{citizenUser.email || citizenUser.role}</small>
            </div>
          </div>
          <div className="dl" style={{ padding: "8px 0" }}>
            <LanguageSelector variant="full-grid" theme="dark" />
          </div>
        </div>
        <div className="db">
          <button className="di home" onClick={() => go("home")}><Ic n="home" s={20} /> Home Dashboard</button>
          {DRAWER.map(([h, items]) => (
            <div key={h}><span className="dsec">{h}</span>{items.map(([ic, l, to, tone]) => <button key={l} className={`di ${tone || ""}`} onClick={() => act(to)}><Ic n={ic} s={20} /> {l}</button>)}</div>
          ))}
          <div><span className="dsec">Information</span>{INFO.map((l) => <button key={l} className="di info" onClick={() => go("services")}>{l}</button>)}</div>
          <button
            className="di"
            style={{ color: "#fca5a5", fontWeight: "600", marginTop: "12px" }}
            onClick={() => { void endSession(); }}
          >
            <Ic n="logout" s={18} /> Sign Out ({citizenUser.name})
          </button>
        </div>
        <div className="df">Animal Welfare Board of India • Version 2.4.0<br />Govt of West Bengal Directorate of Animal Resources</div>
      </aside>
    </div>
  );
}

/* ---------- Styles (scoped under .ma) ---------- */
const CSS_MH = `
@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap');
@import url('https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap');
.ma{--g:#0F4A3C;--g2:#0a332a;--r:#C86D3B;--bd:#E2E8F0;--ink:#111c2d;--mu:#64748b;--em:#ecfdf5;--mw:448px;
height:100dvh;max-width:var(--mw);margin:0 auto;display:flex;flex-direction:column;background:#faf9ff;color:var(--ink);font:14px/1.4 'Plus Jakarta Sans',system-ui,sans-serif;position:relative;overflow:hidden;-webkit-tap-highlight-color:transparent}
.ma *{box-sizing:border-box}.ma button{font-family:inherit;cursor:pointer;color:inherit;border:0;background:none;padding:0}.ma a{color:inherit;text-decoration:none}
.ma h1,.ma h2,.ma h3,.ma h4{font-family:Outfit,sans-serif;margin:0}.ma p{margin:0}
.ma button:focus-visible,.ma a:focus-visible,.ma input:focus-visible{outline:2px solid var(--r);outline-offset:2px}
.ma .mi{font-family:'Material Symbols Outlined';font-weight:400;font-style:normal;font-size:20px;line-height:1;display:inline-block;vertical-align:middle;user-select:none}
.ma header{background:var(--g);color:#fff;display:flex;align-items:center;padding:env(safe-area-inset-top,0) 12px 0;min-height:56px;border-bottom:1px solid #ffffff1a;flex:none}
.ma .brand{flex:1;display:flex;gap:8px;align-items:center;text-align:left;color:#fff}
.ma .logo{width:32px;height:32px;border-radius:8px;background:#ffffff1a;border:1px solid #ffffff33;display:grid;place-items:center;color:#fff;flex:none}
.ma .brand b{font:700 17px Outfit;display:flex;gap:6px;align-items:center;line-height:1}.ma .brand small{font:600 9px 'Plus Jakarta Sans';background:#ffffff33;color:#b6eedb;padding:1px 5px;border-radius:4px}
.ma .brand em{font-style:normal;font-size:10px;opacity:.7;display:block;margin-top:3px}
.ma .hbtn{width:40px;height:40px;border-radius:10px;color:#fff;display:grid;place-items:center;position:relative}.ma .bell i{position:absolute;top:10px;right:10px;width:8px;height:8px;background:var(--r);border-radius:50%;box-shadow:0 0 0 2px var(--g)}
.ma main{flex:1;min-height:0;position:relative}
.ma .scr{height:100%;overflow-y:auto;scrollbar-width:none}.ma .scr::-webkit-scrollbar{display:none}
.ma .pad{padding:14px}.ma .gap{display:flex;flex-direction:column;gap:12px}.ma .white{background:#fff}.ma .col{display:flex;flex-direction:column}
.ma .row{display:flex;align-items:center}.ma .between{justify-content:space-between;gap:8px}.ma .gap8{gap:8px}.ma .gap12{gap:12px}.ma .center{text-align:center;display:flex;flex-direction:column;align-items:center}
.ma .grow{flex:1}.ma .sub{font-size:12px;color:#475569}.ma small{font-size:11px;color:var(--mu)}.ma .grn{color:#6ee7b7;font-weight:700}.ma .grn2{color:var(--g);font-weight:700}.ma .rustt{color:var(--r);font-weight:700}
.ma h1{font-size:19px;color:var(--g);line-height:1.2}.ma .gt{font-size:18px;color:var(--g)}
.ma .dist{display:flex;align-items:center;gap:8px;background:#fff;border:1px solid var(--bd);border-radius:10px;padding:6px 12px;color:var(--g)}
.ma .dist div{flex:1}.ma .dist small{display:block;font-size:10px;font-weight:600;color:var(--mu)}.ma .dist b{font-size:13px;color:var(--ink)}.ma .dist button{font-size:11px;font-weight:700;color:var(--g);background:#f1f5f9;padding:5px 10px;border-radius:5px}
.ma .hero{background:var(--g);color:#fff;border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:8px}
.ma .hero small{color:#ffffffb3;font-size:10px}.ma .hero h2{font-size:17px}.ma .hero p{font-size:11.5px;color:#ffffffcc}
.ma .chip{display:inline-flex;gap:6px;align-items:center;background:#ffffff26;color:#b6eedb;font-size:10px;font-weight:700;padding:3px 8px;border-radius:12px}
.ma .ping{width:6px;height:6px;border-radius:50%;background:var(--r);display:inline-block;animation:ma-ping 1.4s infinite}.ma .ping.r{margin-right:4px}
@keyframes ma-ping{0%{box-shadow:0 0 0 0 #c86d3bcc}100%{box-shadow:0 0 0 8px #c86d3b00}}
@keyframes ma-spin{to{transform:rotate(360deg)}}
.ma .report{flex:1;height:44px;background:var(--r);color:#fff;border-radius:8px;font:700 13px Outfit;letter-spacing:.03em;display:flex;align-items:center;justify-content:center;gap:6px}
.ma .sos{height:44px;padding:0 12px;border:1px solid #ffffff33;background:#ffffff1a;border-radius:8px;font-size:12px;font-weight:700;display:flex;align-items:center;gap:4px}.ma .sos .mi{color:#fdba49}
.ma .quick{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.ma .quick button{background:#fff;border:1px solid var(--bd);border-radius:12px;padding:8px 4px;min-height:74px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;font-size:11px;font-weight:700}
.ma .bub{width:32px;height:32px;border-radius:50%;display:grid;place-items:center}.ma .bub.mint{background:#ecfdf5;color:var(--g)}.ma .bub.sand{background:#fffbeb;color:var(--r)}.ma .bub.blue{background:#eff6ff;color:#1e40af}.ma .bub.teal{background:#f0fdfa;color:var(--g)}
.ma .units{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid var(--bd);border-radius:12px;padding:12px}.ma .units div{flex:1}
.ma .units b{font-size:12px;display:flex;align-items:center;gap:6px}.ma .dot{width:6px;height:6px;border-radius:50%;background:#059669}
.ma .uic{width:36px;height:36px;border-radius:8px;background:#b6eedb66;color:var(--g);display:grid;place-items:center}
.ma .units button{background:var(--g);color:#fff;font-size:11px;font-weight:700;padding:6px 10px;border-radius:8px;display:flex;align-items:center;gap:4px}
.ma .notice{display:flex;align-items:center;gap:8px;background:#ffddaf66;border:1px solid #fdba4999;border-radius:12px;padding:8px 12px;color:#3d2700}
.ma .notice p{flex:1;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ma .notice button{color:var(--r);font-weight:700;font-size:11px}
.ma .pbtn{height:44px;background:var(--g);color:#fff;border-radius:8px;font:700 13px 'Plus Jakarta Sans';display:flex;align-items:center;justify-content:center;gap:6px;padding:0 14px}.ma .pbtn.rust{background:var(--r)}
.ma .gbtn{height:40px;background:#f1f5f9;color:#334155;border-radius:8px;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:6px;padding:0 14px}.ma .bd{border:1px solid #cbd5e1}
.ma .gbtn:disabled{opacity:.3;pointer-events:none}.ma .sm{height:32px;font-size:11px;padding:0 10px;flex:1}
.ma .wiz{display:flex;flex-direction:column}.ma .wh{border-bottom:1px solid var(--bd);padding-bottom:10px}.ma .wt{display:flex;align-items:center;gap:6px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--g)}
.ma .rd{width:10px;height:10px;border-radius:50%;background:var(--r)}.ma .step{font-size:11px;font-weight:700;color:var(--g);background:var(--em);border:1px solid #b6eedb;padding:1px 8px;border-radius:4px}
.ma .bars{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px}.ma .bars i{height:6px;border-radius:3px;background:#e2e8f0}.ma .bars i.on{background:var(--g)}
.ma .wbody{flex:1;display:flex;flex-direction:column;justify-content:center;padding:12px 0}.ma .wiz label{font-size:13px;font-weight:700;display:block}.ma .wiz label.sm{font-size:11px;color:#475569;height:auto;display:block;flex:none;padding:0}
.ma .gps{font-size:10px;font-weight:600;color:#065f46;background:var(--em);border:1px solid #a7f3d0;padding:1px 8px;border-radius:4px}
.ma .cam{position:relative;height:208px;border-radius:12px;overflow:hidden;background:#0f172a;border:2px solid #0f4a3c66}.ma .cam img{width:100%;height:100%;object-fit:cover}
.ma .ov{position:absolute;inset:0;padding:10px;display:flex;flex-direction:column;justify-content:space-between;font:10px ui-monospace,monospace;color:#ffffffe6}.ma .ov span{background:#00000066;padding:1px 6px;border-radius:4px}
.ma .two{display:flex;gap:8px}.ma .two>*{flex:1}
.ma .g3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.ma .g2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.ma .opt{border:1px solid var(--bd);background:#fff;border-radius:8px;padding:8px;font-size:12px;font-weight:700;color:#334155;display:flex;flex-direction:column;align-items:center}.ma .opt span{font-size:18px}
.ma .opt.on{border:2px solid var(--g);background:#ecfdf5b3;color:var(--g)}.ma .opt.left{align-items:flex-start;font-size:11.5px;padding:10px}.ma .opt.rust.on{border-color:var(--r);background:#fff7edb3;color:#a34e20}
.ma .mini{position:relative;height:176px;border-radius:12px;border:1px solid #cbd5e1;overflow:hidden;background:#f1f5f9}.ma .mini svg{width:100%;height:100%}
.ma .pin{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none}.ma .pin span{width:32px;height:32px;border-radius:50%;background:var(--g);color:#fff;display:grid;place-items:center}
.ma .pin em{font-style:normal;margin-top:4px;background:#fffffff2;color:var(--g);font-size:10px;font-weight:700;padding:2px 8px;border-radius:4px;border:1px solid var(--bd)}
.ma .recenter{position:absolute;right:8px;bottom:8px;background:#fff;color:var(--g);font-size:10px;font-weight:700;padding:4px 8px;border-radius:4px;border:1px solid var(--bd);display:flex;gap:4px;align-items:center}
.ma .wiz input{width:100%;height:40px;padding:0 12px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;font:13px inherit;color:var(--ink)}
.ma .sum{background:#f8fafc;border:1px solid var(--bd);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px}.ma .sum img{width:64px;height:64px;border-radius:8px;object-fit:cover}
.ma .hp{font-size:10px;font-weight:700;text-transform:uppercase;color:var(--r);background:#fff7ed;padding:1px 6px;border-radius:4px}.ma .sum h3{font-size:14px;margin-top:2px}
.ma .kv{display:flex;justify-content:space-between;gap:8px;font-size:11.5px;border-top:1px solid var(--bd);padding-top:8px}.ma .kv span{color:var(--mu)}.ma .kv b{text-align:right}
.ma .ver{display:flex;gap:8px;background:var(--em);border:1px solid #a7f3d0;border-radius:8px;padding:10px;color:var(--g)}.ma .ver p{font-size:11px}
.ma .wf{display:flex;gap:12px;border-top:1px solid var(--bd);padding-top:8px}.ma .okc{width:64px;height:64px;border-radius:50%;background:#d1fae5;color:var(--g);display:grid;place-items:center}
.ma .caseid{background:var(--r);color:#fff;font-size:11px;font-weight:700;padding:2px 10px;border-radius:12px}.ma .center .pbtn,.ma .center .gbtn{width:100%}.ma .center h2{font-size:20px}
.ma .map{background:#f1f5f9}.ma .mtop{background:#fff;border-bottom:1px solid var(--bd);padding:12px;display:flex;flex-direction:column;gap:8px;flex:none;z-index:2}
.ma .search{position:relative;color:#94a3b8}.ma .search .mi{position:absolute;left:10px;top:10px}.ma .search input{width:100%;height:40px;padding:0 12px 0 36px;border-radius:8px;border:1px solid var(--bd);background:#f8fafc;font:12px inherit}
.ma .chips{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}.ma .chips button{flex:none;padding:4px 10px;border-radius:99px;background:#f1f5f9;color:#334155;font-size:11px;font-weight:600}.ma .chips .on{background:var(--g);color:#fff;font-weight:700}
.ma .canvas{flex:1;min-height:120px;position:relative;overflow:hidden;background:#e6edeb}.ma .canvas svg{position:absolute;inset:0;width:100%;height:100%}
.ma .mk{position:absolute;transform:translate(-50%,-50%)}.ma .pinb{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;color:#fff;border:1px solid #fff;box-shadow:0 2px 6px #0003}
.ma .pinb.big{width:28px;height:28px}.ma .pinb.green{background:var(--g)}.ma .pinb.rust{background:var(--r)}.ma .pinb.dark{background:var(--ink);color:#fdba49}
.ma .mk em{position:absolute;top:30px;left:50%;transform:translateX(-50%);white-space:nowrap;background:#fffffff2;color:var(--g);font-style:normal;font-size:9.5px;font-weight:700;padding:1px 6px;border-radius:4px;border:1px solid var(--bd)}.ma .mk em.up{top:-22px;background:var(--ink);color:#fff}
.ma .me{position:absolute;top:68%;left:42%;width:16px;height:16px;border-radius:50%;background:#2563eb;box-shadow:0 0 0 4px #3b82f64d}
.ma .mbot{background:#fffffff2;border-top:1px solid var(--bd);padding:12px;display:flex;flex-direction:column;gap:8px;flex:none}.ma .cap{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--mu)}
.ma .hs{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none}.ma .fac{min-width:240px;background:#f8fafc;border:1px solid var(--bd);border-radius:12px;padding:10px}
.ma .fac h4{font:700 12.5px 'Plus Jakarta Sans';margin-top:4px}.ma .fac p{font-size:10.5px;color:#475569;margin-bottom:8px}.ma .fac .two{margin-top:6px}
.ma .ft{font-size:10px;font-weight:700;background:#e2e8f0;color:#334155;padding:1px 6px;border-radius:4px}.ma .ft.o{background:#d1fae5;color:var(--g)}
.ma .case{background:#fff;border:1px solid var(--bd);border-radius:12px;padding:12px}.ma .case.first{border:2px solid #b6eedb;cursor:pointer}.ma .case.dim{opacity:.7}
.ma .case h3{font-size:14px;margin-top:6px}.ma .case p{font-size:11px;color:#475569}.ma .case .row span{font-size:11px;font-weight:700;display:flex;align-items:center}
.ma .cid{font-size:10px;font-weight:700;color:var(--g);background:var(--em);padding:2px 8px;border-radius:4px}.ma .cf{margin-top:10px;padding-top:8px;border-top:1px solid #f1f5f9;display:flex;justify-content:space-between;font-size:11px}.ma .cf>span{color:var(--mu)}.ma .cf b{display:flex;align-items:center;gap:2px}
.ma .trans{background:#f1f5f9;border-radius:12px;padding:12px;text-align:center;font-size:11px;color:var(--mu)}.ma .trans b{color:#334155}
.ma .sgrp{background:#fff;border:1px solid var(--bd);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:6px}
.ma .sl{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em}.ma .sl.rust{color:var(--r)}.ma .sl.green{color:var(--g)}.ma .sl.mute{color:#475569}
.ma .srow{display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;text-align:left;padding:8px;border-radius:8px;font-size:12px;font-weight:700}.ma .srow span{display:flex;align-items:center;gap:8px}.ma button.srow:hover{background:#f8fafc}
.ma .srow em{font-style:normal;font-size:10px;font-weight:700;color:var(--g);background:var(--em);padding:1px 6px;border-radius:4px}.ma .srow .mi{color:#94a3b8}
.ma .langs,.ma .dl{display:flex;align-items:center;gap:6px;font-size:11px}.ma .langs{background:#f1f5f9;border-radius:12px;padding:12px;justify-content:space-between}
.ma .langs button,.ma .dl button{padding:4px 10px;border-radius:5px;background:#fff;border:1px solid var(--bd);font-weight:700;font-size:11px}.ma .langs .on{background:var(--g);color:#fff;border-color:var(--g)}
.ma nav{flex:none;background:#fff;border-top:1px solid var(--bd);display:grid;grid-template-columns:repeat(5,1fr);height:calc(60px + env(safe-area-inset-bottom,0));padding-bottom:env(safe-area-inset-bottom,0);box-shadow:0 -2px 8px #0000000a;z-index:5}
.ma .tab{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:10px;font-weight:600;color:var(--mu)}.ma .tab.on{color:var(--g);font-weight:700}
.ma .tic{position:relative}.ma .tic em{position:absolute;top:-4px;right:-10px;background:#b6eedb;color:var(--g);font:700 9px 'Plus Jakarta Sans';padding:0 4px;border-radius:99px}
.ma .tab.fab{position:relative;top:-8px;color:var(--g);font-weight:700}.ma .fabc{width:48px;height:48px;border-radius:50%;background:var(--g);color:#fff;display:grid;place-items:center;border:2px solid #fff;box-shadow:0 4px 10px #0f4a3c66;position:relative}
.ma .fabc i{position:absolute;top:-2px;right:-2px;width:12px;height:12px;border-radius:50%;background:var(--r);box-shadow:0 0 0 2px #fff}
.ma .scrim{position:fixed;inset:0;background:#0009;z-index:50;display:flex}.ma .scrim.center-s{align-items:center;justify-content:center;padding:12px}
.ma .modal{width:100%;max-width:384px;max-height:calc(100dvh - 24px);background:#fff;border-radius:16px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 20px 50px #0006}
.ma .mh2{background:var(--g);color:#fff;padding:14px;display:flex;justify-content:space-between;align-items:center}.ma .mh2 span{font:700 10px ui-monospace,monospace;background:#ffffff33;color:#b6eedb;padding:1px 8px;border-radius:4px}.ma .mh2 h3{font-size:15px;margin-top:2px}
.ma .mh2 button{width:32px;height:32px;border-radius:50%;background:#ffffff1a;color:#fff;display:grid;place-items:center}
.ma .mb{padding:14px;display:flex;flex-direction:column;gap:12px;overflow-y:auto}.ma .mph{position:relative;height:144px;border-radius:12px;overflow:hidden;background:#0f172a}.ma .mph img{width:100%;height:100%;object-fit:cover}
.ma .mph span{position:absolute;left:8px;bottom:8px;background:#000000b3;color:#fff;font-size:10px;font-weight:600;padding:2px 8px;border-radius:4px}.ma .mb h4{font-size:14px}
.ma .stages{background:#f8fafc;border:1px solid var(--bd);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px;font-size:11px}.ma .stages b{font-size:10px;color:var(--mu);letter-spacing:.04em}
.ma .stages div{display:flex;gap:8px;align-items:center;font-weight:700}.ma .stages .done{color:#065f46}.ma .stages .now{color:var(--r)}.ma .stages .now .mi{animation:ma-spin 1.2s linear infinite}.ma .stages .todo{color:#94a3b8;font-weight:500}
.ma .off{display:flex;justify-content:space-between;gap:8px;font-size:11.5px;padding:8px;background:var(--em);border:1px solid #a7f3d0;border-radius:8px;color:var(--g)}
.ma .mf{display:flex;gap:8px;padding:12px;background:#f8fafc;border-top:1px solid var(--bd)}.ma .mf>*{height:40px;font-size:12px}
.ma .drawer{position:fixed;top:0;bottom:0;left:max(0px,calc(50% - var(--mw) / 2));width:min(85%,340px);background:#fff;z-index:51;display:flex;flex-direction:column;transform:translateX(-110%);transition:transform .2s;box-shadow:0 0 40px #0006;padding-top:env(safe-area-inset-top,0);padding-bottom:env(safe-area-inset-bottom,0)}
.ma .drawer.open{transform:none}.ma .dh{background:var(--g);color:#fff;padding:16px;flex:none}.ma .dh b{font:700 16px Outfit;display:block}.ma .dh small{color:#ffffffb3;font-size:10px}
.ma .dh>.row>button{width:32px;height:32px;border-radius:50%;background:#ffffff1a;color:#fff;display:grid;place-items:center}.ma .dl{margin-top:12px;color:#ffffff99;font-weight:700}.ma .dl button{background:none;border:0;color:#ffffffcc}.ma .dl .on{background:#ffffff33;color:#fff}
.ma .db{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:12px;scrollbar-width:none}
.ma .dsec{display:block;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#94a3b8;padding:0 12px 4px}
.ma .di{width:100%;text-align:left;display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:8px;font-size:12.5px;font-weight:600;color:#334155}.ma .di:hover{background:#f1f5f9}
.ma .di.home{font-weight:700;font-size:13px;color:var(--g)}.ma .di.rust{color:var(--r);font-weight:700}.ma .di.info{font-weight:400;font-size:12px;color:#475569;padding:6px 12px}
.ma .df{padding:12px;background:#f8fafc;border-top:1px solid var(--bd);text-align:center;font-size:10px;color:#94a3b8;flex:none}

/* ================= TABLET / iPAD ================= */
@media(min-width:600px){
.ma{--mw:min(720px,100%)}
.ma .pad{padding:16px 18px}
.ma .scr.pad.gap{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;align-content:start}
.ma .scr.pad.gap>*{min-width:0}
.ma .scr.pad.gap>div:first-child,.ma .scr.pad.gap>.trans,.ma .scr.pad.gap>.langs{grid-column:1/-1}
.ma .scr.pad.gap:has(>.hero)>div:nth-child(2){grid-column:1/-1}
.ma .scr.pad.gap:has(>.sgrp){grid-template-columns:repeat(3,minmax(0,1fr))}
.ma .scr.pad.gap>.case.first{grid-column:1/-1}
.ma .quick{gap:12px}.ma .quick button{min-height:86px;font-size:12px}
.ma .hero{padding:18px}.ma .hero h2{font-size:19px}
.ma .units,.ma .notice{padding:14px}
.ma .wiz{align-items:center}
.ma .wiz>*{width:100%;max-width:760px}
.ma .g3{grid-template-columns:repeat(6,1fr)}
.ma .cam{height:260px}
.ma .mtop{flex-direction:row;flex-wrap:wrap;align-items:center;gap:10px}
.ma .search{flex:1;min-width:240px}.ma .chips{min-width:0}
.ma .hs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));overflow:visible}
.ma .fac{min-width:0}.ma .hs>p{grid-column:1/-1}
.ma .modal{max-width:560px}
}
@media(min-width:900px){
.ma{--mw:min(960px,calc(100% - 48px))}
.ma .pad{padding:20px 24px}
.ma .scr.pad.gap{gap:16px}
.ma header{padding-left:24px;padding-right:24px}
.ma .mb{padding:18px}
.ma .g2{grid-template-columns:repeat(2,minmax(0,1fr))}
}
`;

/* ---------- Router: pick the layout that matches the viewport ---------- */
export default function Citizen() {
  const isMobile = useIsMobile();
  return (
    <>
      {/* reset so this page looks right when rendered on its own */}
      <style>{`html,body,#root{margin:0;padding:0;min-height:100%}body{background:#f6f7f9}`}</style>
      {isMobile ? <MobileDashboard /> : <DesktopDashboard />}
    </>
  );
}
