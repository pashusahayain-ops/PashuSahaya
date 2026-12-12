const db = require("./db");

/**
 * Seeds separated container tables for every single page:
 * - landing_page_containers
 * - citizen_page_containers
 * - veterinary_page_containers
 * - ngo_page_containers
 * - government_page_containers
 *
 * And synchronizes them into the master page_containers table!
 */
function seedAllPageContainers() {
  console.log("Seeding separated container SQL tables for all pages...");

  // Helper to insert into specific table and master table
  function upsertContainer(pageTable, pageName, item) {
    const {
      client_platform,
      container_slug,
      container_title,
      container_type,
      display_order = 0,
      is_active = 1,
      headline = null,
      subheading = null,
      badge_text = null,
      content,
      action_buttons = null,
      telemetry_metrics = null,
      metadata = null,
    } = item;

    const contentJson = typeof content === "object" ? JSON.stringify(content) : content;
    const actionsJson = action_buttons ? (typeof action_buttons === "object" ? JSON.stringify(action_buttons) : action_buttons) : null;
    const telemetryJson = telemetry_metrics ? (typeof telemetry_metrics === "object" ? JSON.stringify(telemetry_metrics) : telemetry_metrics) : null;
    const metaJson = metadata ? (typeof metadata === "object" ? JSON.stringify(metadata) : metadata) : null;

    // 1. Insert into separated page table
    const pageStmt = db.prepare(`
      INSERT INTO ${pageTable} (
        client_platform, container_slug, container_title, container_type,
        display_order, is_active, headline, subheading, badge_text,
        content_json, action_buttons_json, metadata_json, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(client_platform, container_slug) DO UPDATE SET
        container_title = excluded.container_title,
        container_type = excluded.container_type,
        display_order = excluded.display_order,
        is_active = excluded.is_active,
        headline = excluded.headline,
        subheading = excluded.subheading,
        badge_text = excluded.badge_text,
        content_json = excluded.content_json,
        action_buttons_json = excluded.action_buttons_json,
        metadata_json = excluded.metadata_json,
        updated_at = datetime('now')
    `);
    pageStmt.run(
      client_platform,
      container_slug,
      container_title,
      container_type,
      display_order,
      is_active,
      headline,
      subheading,
      badge_text,
      contentJson,
      actionsJson,
      metaJson
    );

    // 2. Insert into unified master page_containers table
    const masterStmt = db.prepare(`
      INSERT INTO page_containers (
        page_name, client_platform, container_slug, container_title, container_type,
        display_order, is_active, headline, subheading, badge_text,
        content_json, action_buttons_json, telemetry_metrics_json, metadata_json, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(page_name, client_platform, container_slug) DO UPDATE SET
        container_title = excluded.container_title,
        container_type = excluded.container_type,
        display_order = excluded.display_order,
        is_active = excluded.is_active,
        headline = excluded.headline,
        subheading = excluded.subheading,
        badge_text = excluded.badge_text,
        content_json = excluded.content_json,
        action_buttons_json = excluded.action_buttons_json,
        telemetry_metrics_json = excluded.telemetry_metrics_json,
        metadata_json = excluded.metadata_json,
        updated_at = datetime('now')
    `);
    masterStmt.run(
      pageName,
      client_platform,
      container_slug,
      container_title,
      container_type,
      display_order,
      is_active,
      headline,
      subheading,
      badge_text,
      contentJson,
      actionsJson,
      telemetryJson,
      metaJson
    );
  }

  /* =========================================================================
   * 1. LANDING PAGE CONTAINERS (Desktop & Mobile)
   * ========================================================================= */
  const landingContainers = [
    // Desktop Hero
    {
      client_platform: "desktop",
      container_slug: "landing_hero_desktop",
      container_title: "National Welfare Infrastructure Hero",
      container_type: "hero",
      display_order: 1,
      badge_text: "A PUBLIC-SERVICE DIGITAL INFRASTRUCTURE",
      headline: "Connecting people, rescue teams, and veterinary care across India.",
      subheading: "Unified digital telemetry for rapid street animal triage, verified ambulance dispatch, and state-wide livestock healthcare governance under the Prevention of Cruelty to Animals (PCA) Act.",
      content: {
        system_version: "v4.2 PROD",
        state_coverage: "Synchronized across 28 States & 8 UTs",
        latency: "18ms",
        auth_level: "SECURE CRYPTOGRAPHIC NODE",
        helpline: "Toll-Free: 1962 / 1800-425-0012",
        features: ["24x7 Rapid Dispatch Network", "Direct BVSc Clinical Link", "GPS Mobile Dispensaries (MVD)"],
      },
      action_buttons: [
        { label: "Report Emergency", type: "urgent", icon: "siren", target: "/#report" },
        { label: "Nearby Veterinary", type: "secondary", icon: "hospital", target: "/#veterinary" },
        { label: "Track Incident", type: "neutral", icon: "clipboard", target: "/#ledger" },
        { label: "Login to Telemetry", type: "primary", icon: "lock", target: "/#login" },
      ],
    },
    // Mobile Hero
    {
      client_platform: "mobile",
      container_slug: "landing_hero_mobile",
      container_title: "Mobile Emergency Gateway Hero",
      container_type: "hero",
      display_order: 1,
      badge_text: "NATIONAL TELEMETRY • SECURE IDENTITY GATEWAY",
      headline: "Report an animal emergency in 60 seconds",
      subheading: "Direct liaison node for State Animal Husbandry Departments and local Municipal Corporation rescue vans.",
      content: {
        helpline: "Dial 1962 (Toll Free, No Login Needed)",
        encryption: "256-bit Encrypted Telemetry",
        quick_tags: ["SOS Dispatch", "Stray Rescue", "Bovine Trauma"],
      },
      action_buttons: [
        { label: "REPORT SOS ›", type: "urgent", target: "/#sos" },
        { label: "Authenticate & Enter", type: "primary", target: "/#login" },
      ],
    },
    // Public Notice Ticker
    {
      client_platform: "desktop",
      container_slug: "landing_notice_ticker",
      container_title: "Important Public Notice Ticker",
      container_type: "ticker",
      display_order: 2,
      badge_text: "IMPORTANT PUBLIC NOTICE",
      headline: "For injured, abandoned, or distressed animals across municipal & rural jurisdictions, submit a location-enabled emergency report.",
      content: {
        link_text: "SUBMIT INCIDENT REPORT →",
        target: "/#report",
        urgency: "HIGH",
      },
    },
    // Core Pillars Container
    {
      client_platform: "desktop",
      container_slug: "landing_core_pillars",
      container_title: "Institutional Healthcare Pillars",
      container_type: "cards",
      display_order: 3,
      headline: "Four Pillars of Veterinary Telemetry & Animal Welfare",
      content: {
        cards: [
          {
            id: "pillar_vets",
            title: "Verified BVSc & AH Practitioners",
            description: "All clinical interventions, anesthesia approvals, and antibiotic regimens require direct authentication by state-licensed veterinary officers, preventing unqualified quackery.",
            icon: "stethoscope",
          },
          {
            id: "pillar_prescriptions",
            title: "Digital Treatment Sheets & Prescriptions",
            description: "Complete digitized audit trail for administered anti-serums, rabies vaccines, and controlled pain medications logged to the permanent animal case registry.",
            icon: "prescription",
          },
          {
            id: "pillar_mvd",
            title: "Mobile Veterinary Dispensaries (MVD)",
            description: "Fleet of government-aligned mobile surgical ambulances equipped with ultrasonic diagnostics, wound debridement kits, and hydraulic recumbent animal stretchers.",
            icon: "ambulance",
          },
          {
            id: "pillar_quarantine",
            title: "District Quarantine & Post-Op Monitoring",
            description: "Structured post-operative confinement protocols to prevent hospital-acquired zoonoses and track daily healing markers before animal territorial repatriation.",
            icon: "shield-alert",
          },
        ],
      },
    },
    // Telemetry KPI Grid
    {
      client_platform: "desktop",
      container_slug: "landing_live_metrics_grid",
      container_title: "Live State Command Telemetry Grid",
      container_type: "grid",
      display_order: 4,
      headline: "Live Command & Control Grid Status",
      subheading: "State disease surveillance dashboard streaming live outbreak telemetry, vaccination coverage, and emergency dispatch status to district response units.",
      content: {
        metrics: [
          { key: "incoming_cases", label: "Incoming Emergency Reports", value: "1,492", trend: "+12% this week" },
          { key: "active_rescues", label: "Active Mobile Squad Rescues", value: "38", status: "En Route / On-Site" },
          { key: "avg_response", label: "Average Rapid Response ETA", value: "18.4 mins", target: "< 25 mins" },
          { key: "quarantine_occupancy", label: "District Quarantine Occupancy", value: "72%", status: "Nominal" },
        ],
      },
    },
    // Interactive GIS Map & Shelter Registry
    {
      client_platform: "desktop",
      container_slug: "landing_gis_shelters",
      container_title: "GIS Shelter & Facility Registry",
      container_type: "directory",
      display_order: 5,
      headline: "State Veterinary Apex Poly-Clinics & Gaushalas",
      content: {
        facilities: [
          { id: "WB-VET-0091", name: "WBUAFS Belgachia State Vet Hospital", type: "State Apex Referral Hospital", distance: "1.8 km", status: "24x7 Emergency Active", surgeons: 6, icu_capacity: 12 },
          { id: "WB-VET-0042", name: "Salt Lake State Veterinary Polyclinic", type: "Government Polyclinic", distance: "3.2 km", status: "24x7 Emergency Active", surgeons: 4, icu_capacity: 6 },
          { id: "WB-SHELTER-01", name: "PashuSahay Central Holding Shelter", type: "Municipal Care Facility", distance: "4.1 km", capacity: "94 / 120 (78%)", isolation_bays: 15 },
          { id: "WB-VET-0028", name: "Beleghata Municipal Animal Ward", type: "Dispensary & ABC Clinic", distance: "2.5 km", status: "Open till 20:00", surgeons: 2, icu_capacity: 4 },
        ],
      },
    },
    // Public Incident Ledger
    {
      client_platform: "desktop",
      container_slug: "landing_public_case_ledger",
      container_title: "Public Incident & Case Ledger",
      container_type: "table",
      display_order: 6,
      headline: "Verified Case Disposition & Statutory Audit Trail",
      subheading: "Under Prevention of Cruelty to Animals (PCA) Act, all street casualty logs maintain public transparency.",
      content: {
        columns: ["Case Number", "Priority", "Species", "Location", "Assigned Squad", "Status", "Disposition"],
        sample_rows: [
          { case: "#WB-KMC-2026-0891", priority: "Critical", species: "Bovine (Cow)", location: "VIP Road Flyover", squad: "KMC Squad Alpha • Van 02", status: "Van En Route" },
          { case: "#WB-KMC-2026-0887", priority: "Critical", species: "Canine (Stray Pack)", location: "Behala Chowrasta", squad: "Field Paravet Team 06", status: "Quarantine Staging" },
          { case: "#WB-KMC-2026-0882", priority: "High", species: "Equine (Mounted Horse)", location: "Maidan Police Track", squad: "Mounted Vet Cell + Van 01", status: "Stabilized On-Site" },
        ],
      },
    },
    // Statutory PCA Cruelty Compliance
    {
      client_platform: "desktop",
      container_slug: "landing_pca_statutory",
      container_title: "PCA 1960 Statutory Cruelty Compliance",
      container_type: "cards",
      display_order: 7,
      headline: "Statutory Prevention of Cruelty to Animals (PCA Act 1960)",
      content: {
        statutory_mandates: [
          "Mandatory registration of animal transport vehicles and gaushalas under Section 11(1)(d).",
          "Direct integration with State Police Stations for filing statutory FIRs on severe cruelty.",
          "Nodal officer authentication for all forensic necropsy reports and evidentiary chain of custody.",
        ],
      },
    },
    // Institutional Login Modal
    {
      client_platform: "all",
      container_slug: "landing_login_modal",
      container_title: "Institutional Login & Identity Gateway",
      container_type: "modal",
      display_order: 8,
      headline: "PashuSahay Secure Access Portal",
      subheading: "Sign in to access state casualty queues, clinical registries, shelter admissions, and field telemetry.",
      content: {
        roles: [
          { role_id: "Citizen", title: "Citizen", description: "Report distress, track emergency ambulance, dairy health log" },
          { role_id: "Rescue Org", title: "Rescue Org", description: "Dispatch response squads, manage fleet GPS, gaushala intake" },
          { role_id: "BVSc Vet", title: "BVSc Vet", description: "Clinical triage, digital treatment sheets, surgery, quarantine" },
          { role_id: "Authority", title: "Authority", description: "State disease surveillance, PCA enforcement FIRs, municipal stats" },
        ],
        demo_logins: [
          { role: "Citizen", user: "citizen1", pass: "citizen123" },
          { role: "Rescue Org", user: "ngo1", pass: "ngo123" },
          { role: "BVSc Vet", user: "vet1", pass: "vet123" },
          { role: "Authority", user: "admin", pass: "admin123" },
        ],
      },
    },
    // Floating AI Helpdesk (Arjun & Anaya)
    {
      client_platform: "all",
      container_slug: "landing_floating_ai_assistant",
      container_title: "Floating AI Assistant (Arjun AI & Anaya Sen AI)",
      container_type: "modal",
      display_order: 9,
      headline: "Hi! I am Arjun. Need help?",
      subheading: "Clinical veterinary advice, emergency first-aid triage, and portal navigation.",
      content: {
        personas: [
          { name: "Arjun", title: "Consulting Veterinarian", gender: "male", avatar: "/src/images/Icon/male_ai_help_desk.png" },
          { name: "Anaya", title: "Zoonoses & Radiography Specialist", gender: "female", avatar: "/src/images/Icon/female_ai_help_desk.jpg" },
        ],
        welcome_prompts: [
          "How do I wash an animal bite wound immediately?",
          "What are the clinical signs of Parvovirus?",
          "How to report an injured street cow on VIP Road?",
        ],
      },
    },
    // Institutional Footer
    {
      client_platform: "desktop",
      container_slug: "landing_footer_desktop",
      container_title: "Institutional Footer",
      container_type: "footer",
      display_order: 10,
      content: {
        toll_free: "Emergency Toll-Free: 1962 / 1800-425-0012",
        links: ["Privacy Policy", "Terms of Use", "Disaster Animal Triage Protocols", "Helpdesk & Telemetry"],
        copyright: "Govt of India Guidelines Compliant • © PashuSahay National Welfare Interface",
      },
    },
  ];

  /* =========================================================================
   * 2. CITIZEN DASHBOARD CONTAINERS (Desktop & Mobile)
   * ========================================================================= */
  const citizenContainers = [
    // Citizen Header
    {
      client_platform: "desktop",
      container_slug: "citizen_portal_header",
      container_title: "Citizen Portal Header",
      container_type: "hero",
      display_order: 1,
      badge_text: "CITIZEN CIVIC GATEWAY",
      headline: "Citizen Animal Health & Rescue Services",
      content: {
        navigation_tabs: ["Dashboard", "Report Animal", "My Cases", "Nearby Services", "Veterinary Services", "Rescue Network", "Advisories"],
      },
    },
    // Citizen Emergency SOS Card
    {
      client_platform: "all",
      container_slug: "citizen_emergency_sos_card",
      container_title: "Emergency Distress Report Card",
      container_type: "form",
      display_order: 2,
      badge_text: "NO LOGIN REQUIRED FOR DISTRESS",
      headline: "Submit Immediate Geo-Tagged Incident Report",
      subheading: "Automatic telemetry locks GPS coordinates, alerts nearest mobile ambulance, and dispatches rapid response squads.",
      content: {
        fields: ["Animal Species", "Estimated Age / Breed", "Observed Symptoms / Injury", "Photo Upload", "Landmark"],
        species_list: ["Bovine (Cow/Bullock)", "Canine (Street Dog)", "Feline (Cat)", "Caprine (Goat)", "Equine (Horse)", "Avian (Bird)"],
        urgency_levels: ["Critical (Arterial bleed, fracture)", "Urgent (Wound, severe illness)", "Normal (Observation)"],
      },
    },
    // Citizen 6 Quick Action Grid
    {
      client_platform: "desktop",
      container_slug: "citizen_services_grid",
      container_title: "Citizen Services Quick Action Grid",
      container_type: "grid",
      display_order: 3,
      headline: "Citizen Action Center",
      content: {
        services: [
          { icon: "📷", title: "Report Animal", desc: "Submit immediate geo-tagged incident report" },
          { icon: "📍", title: "Track Case", desc: "Follow live clinical stage, ambulance ETA, and more" },
          { icon: "🏥", title: "Nearby Veterinary", desc: "Locate government polyclinics, dispensaries" },
          { icon: "🤝", title: "Rescue Support", desc: "Contact verified local SPCA, KMC squads and NGOs" },
          { icon: "🩺", title: "Animal Health", desc: "Rabies protocols, first-aid SOPs, bite care" },
          { icon: "☎", title: "Emergency Contacts", desc: "State 24x7 helpline 1962, municipal control room" },
        ],
      },
    },
    // Citizen Live Case Tracker
    {
      client_platform: "all",
      container_slug: "citizen_live_case_tracker",
      container_title: "Citizen Active Cases Tracker",
      container_type: "cards",
      display_order: 4,
      headline: "Active Distress Reports Under Tracking",
      content: {
        cases: [
          {
            case_id: "PS-2026-01482",
            animal: "Canine (Indie Stray)",
            problem: "Hind paw trauma / mobility loss",
            location: "Shyambazar 5-Point Crossing",
            status: "Rescue In Progress",
            squad: "Field Response Unit 04",
            division: "Salt Lake SPCA Division",
          },
          {
            case_id: "PS-2026-01509",
            animal: "Bovine (Indigenous Cow)",
            problem: "Deep horn laceration / stable",
            location: "VIP Road Near Kestopur Bridge",
            status: "Under Veterinary Care",
            squad: "Belgharia Triage Squad",
            vet_officer: "Dr. Amitava Roy (V.O.)",
          },
        ],
      },
    },
    // Citizen 5-Step Triage Timeline
    {
      client_platform: "all",
      container_slug: "citizen_triage_timeline",
      container_title: "5-Step Emergency Dispatch & Transit Timeline",
      container_type: "timeline",
      display_order: 5,
      headline: "Live Telemetry Case Progression",
      content: {
        steps: [
          { time: "08:30 AM", stage: "1. Report Submitted & Logged", desc: "Incident logged via citizen mobile portal. Automatic GPS fix Shyambazar 5–Point, Ward 12." },
          { time: "08:34 AM", stage: "2. Telemetry Triaged (Severity Grade 2)", desc: "Photo analysis flagged laceration and mobility impairment. Triage Officer approved ambulance dispatch." },
          { time: "08:42 AM", stage: "3. Mobile Animal Ambulance Dispatched", desc: "Unit 04 (Salt Lake SPCA) rerouted from Ultadanga junction. Driver: T. Ghosh." },
          { time: "09:05 AM", stage: "4. Field Responder On-Site & Stabilized", desc: "Responder applied sterile wound irrigation and antiseptic compression bandage on left paw." },
          { time: "09:25 AM", stage: "5. Transit to State Polyclinic (Current Stage)", desc: "En route to Salt Lake State Veterinary Polyclinic. Telemetry odometer tracking ETA: 12 minutes.", active: true },
        ],
      },
    },
    // Citizen Livestock Health Registry
    {
      client_platform: "all",
      container_slug: "citizen_livestock_health_registry",
      container_title: "Rural Livestock & Dairy Health Registry",
      container_type: "form",
      display_order: 6,
      headline: "Digital Cattle & Livestock Health Log",
      content: {
        description: "Submit daily milk yields, lactation cycles, body temperatures, and symptoms for AI veterinary screening and MVD doctor visits.",
        fields: ["Animal Tag UID", "Species & Breed", "Daily Milk Yield (L)", "Body Temp (°F)", "Symptoms Log", "Deworming Status"],
      },
    },
    // Citizen Nearby Facilities
    {
      client_platform: "desktop",
      container_slug: "citizen_facilities_directory",
      container_title: "Nearby Veterinary Clinics & Gaushalas",
      container_type: "directory",
      display_order: 7,
      headline: "Accessible Animal Healthcare Facilities",
      content: {
        facilities: [
          { name: "Salt Lake State Veterinary Polyclinic", distance: "1.8 km", desc: "24x7 Emergency Trauma, X-Ray & Surgical Desk", surgeons: "3 Surgeons On Duty", phone: "033-2337-4102" },
          { name: "Beleghata Municipal Animal Ward", distance: "3.2 km", desc: "OPD, Sterilization & Anti-Rabies Dispensary", hours: "Open till 08:00 PM" },
          { name: "Belgachia Veterinary University Hospital", distance: "4.5 km", desc: "WBUAFS Campus • 24x7 Critical ICU & Diagnostics", referral: "Apex Referral Unit" },
        ],
      },
    },
    // Citizen First Aid Advisories
    {
      client_platform: "desktop",
      container_slug: "citizen_first_aid_advisories",
      container_title: "Animal Health First-Aid Protocols",
      container_type: "cards",
      display_order: 8,
      headline: "Essential First-Aid & Preventive Care Protocols",
      content: {
        advisories: [
          { title: "Mandatory Anti-Rabies Drives", text: "Free civic vaccination drives are underway in Wards 1 to 32. Registered citizen caregivers may present street packs without prior appointment." },
          { title: "Emergency Post-Bite Washing", text: "Immediately flush bite or scratch wounds with vigorous running water and carbolic or alkaline soap for at least 15 minutes before reporting to nodal hospital." },
          { title: "Symptomatic Stray Reporting", text: "Log an emergency ticket or contact 1962 if an animal demonstrates acute aerophobia, hypersalivation, jaw paralysis, or erratic biting behaviour." },
        ],
      },
    },
  ];

  /* =========================================================================
   * 3. VETERINARY DASHBOARD CONTAINERS (Desktop & Mobile)
   * ========================================================================= */
  const vetContainers = [
    // Vet Duty Header
    {
      client_platform: "desktop",
      container_slug: "vet_duty_header",
      container_title: "Practitioner Credentials & Duty Status",
      container_type: "hero",
      display_order: 1,
      badge_text: "STATE VETERINARY COUNCIL REGISTERED (BVSc & AH)",
      headline: "Clinical Emergency & Surgical Bay Management",
      content: {
        officer: "Dr. Amitava Roy (BVSc & AH, MVSc Surgery)",
        council_reg: "WBVC-2018-88210",
        clinic: "WBUAFS Belgachia State Vet Hospital (Apex Center)",
        shift_status: "Active Duty (24x7 Emergency Ward)",
      },
    },
    // Vet KPI Strip
    {
      client_platform: "all",
      container_slug: "vet_telemetry_kpis",
      container_title: "Clinical Ward Telemetry KPI Strip",
      container_type: "grid",
      display_order: 2,
      headline: "Active Clinical Ward Occupancy",
      content: {
        metrics: [
          { key: "inpatients", label: "Active Inpatients Admitted", value: 3 },
          { key: "icu_occupied", label: "Occupied ICU Bays", value: "8 / 12 (67%)" },
          { key: "scheduled_surgeries", label: "Scheduled OT Surgeries Today", value: 2 },
          { key: "active_quarantine", label: "Quarantined Isolation Cases", value: 1 },
        ],
      },
    },
    // Vet Patient Triage
    {
      client_platform: "all",
      container_slug: "vet_patient_triage_registry",
      container_title: "Inpatient Clinical Triage Registry",
      container_type: "table",
      display_order: 3,
      headline: "Clinical Inpatient Admissions & Vitals",
      content: {
        triage_categories: ["Priority I (Immediate Trauma/Bleed)", "Priority II (Urgent/Surgery)", "Priority III (Sub-acute/Medical)", "Priority IV (Stable/Observation)"],
        vitals_tracked: ["Body Temp (°C)", "Heart Rate (BPM)", "Respiratory Rate", "Mucosal Color", "Prognosis"],
      },
    },
    // Vet Prescriptions Desk
    {
      client_platform: "all",
      container_slug: "vet_prescriptions_desk",
      container_title: "Digital Treatment Sheets & Prescriptions",
      container_type: "table",
      display_order: 4,
      headline: "Digitized Pharmacological Regimen",
      content: {
        protocols: [
          "Every prescription digitally signed via vet officer PIN (DIGISIG-BVSC).",
          "Includes Route (IV, IM, SC, Oral), dosage, frequency, and duration.",
          "Automatic batch number reconciliation with cold-chain inventory.",
        ],
      },
    },
    // Vet OT Surgical Bay
    {
      client_platform: "all",
      container_slug: "vet_ot_surgical_bay",
      container_title: "Operation Theatre (OT) Surgical Bay Roster",
      container_type: "table",
      display_order: 5,
      headline: "Surgical Bay & Anesthesia Roster",
      content: {
        surgeries: [
          { code: "OT-2026-0331", patient: "VP-2026-0912 (Bovine Cow)", procedure: "Compound Metacarpal Fracture Internal Fixation", surgeon: "Dr. Amitava Roy", room: "Major Orthopedic OT-1", status: "Scheduled" },
          { code: "OT-2026-0332", patient: "VP-2026-0842 (Bovine Bullock)", procedure: "Horn-gore Laceration & Hoof Reconstruction", surgeon: "Dr. Suniti Sen", room: "Trauma Surgical Bay", status: "In Prep" },
        ],
      },
    },
    // Vet Quarantine Isolation Ward
    {
      client_platform: "all",
      container_slug: "vet_quarantine_isolation_ward",
      container_title: "District Quarantine & Post-Op Isolation Ward",
      container_type: "table",
      display_order: 6,
      headline: "Zoonoses & Biosecurity Confinement Protocols",
      content: {
        categories: [
          "Suspected Rabies Observation (14-day mandatory neuro-monitoring)",
          "Canine Parvovirus Protocol (Sterile negative-pressure isolation)",
          "FMD Livestock Isolation (Disinfectant foot-dip containment)",
        ],
      },
    },
    // Vet Cold-Chain Drug Inventory
    {
      client_platform: "desktop",
      container_slug: "vet_cold_chain_inventory",
      container_title: "Emergency Medications & Cold-Chain Telemetry",
      container_type: "grid",
      display_order: 7,
      headline: "Cold-Chain Monitored Drug Dispensary",
      content: {
        temperature_range: "2.0°C to 8.0°C",
        key_stocks: [
          { drug: "Anti-Rabies Vaccine (Post-Exposure PEP)", stock: "140 vials", temp: "4.1°C", alert: "NORMAL" },
          { drug: "Ceftriaxone Sodium 3g", stock: "65 vials", temp: "Room Temp", alert: "NORMAL" },
          { drug: "Atropine Sulphate 0.6mg/ml", stock: "12 vials", temp: "Room Temp", alert: "RE-ORDER LEVEL" },
          { drug: "Tetanus Toxoid 5ml", stock: "90 vials", temp: "4.8°C", alert: "NORMAL" },
        ],
      },
    },
  ];

  /* =========================================================================
   * 4. NGO & DISPATCH CONTAINERS (Desktop & Mobile)
   * ========================================================================= */
  const ngoContainers = [
    // NGO Dispatch Header
    {
      client_platform: "desktop",
      container_slug: "ngo_dispatch_header",
      container_title: "Rescue Operations Dispatch Console Header",
      container_type: "hero",
      display_order: 1,
      badge_text: "STATE DISPATCH PROTOCOL • NGO LIAISON",
      headline: "Emergency Rescue & Field Dispatch Center",
      content: {
        dispatcher: "Field Operations Controller - North Division",
        active_ambulance_vans: 4,
        rapid_response_squads: 4,
      },
    },
    // NGO Dispatch Queue
    {
      client_platform: "all",
      container_slug: "ngo_incoming_dispatch_queue",
      container_title: "Emergency Incident Triage Queue",
      container_type: "table",
      display_order: 2,
      headline: "Active Citizen Incident Queue",
      content: {
        filter_options: ["All Priorities", "Critical Only", "Van En Route", "Hospital Transit"],
      },
    },
    // NGO 7-Stage Rescue Mission Timeline
    {
      client_platform: "all",
      container_slug: "ngo_rescue_mission_timeline",
      container_title: "7-Stage Standard Rescue Operations Workflow",
      container_type: "timeline",
      display_order: 3,
      headline: "Standardized Field Rescue Progression",
      content: {
        stages: [
          "Stage 1: Dispatch Initiated",
          "Stage 2: Van En Route (Telemetry GPS Active)",
          "Stage 3: On-Site Stabilization & Bleed Control",
          "Stage 4: Hydraulic Hoist Loading (Heavy Animals)",
          "Stage 5: Transit to State Poly-clinic",
          "Stage 6: Hospital Admission & Surgical Triage",
          "Stage 7: Gaushala / Sanctuary Rehabilitation",
        ],
      },
    },
    // NGO GPS Fleet Telemetry
    {
      client_platform: "all",
      container_slug: "ngo_gps_fleet_telemetry",
      container_title: "GPS Ambulance & Rescue Fleet Telemetry",
      container_type: "grid",
      display_order: 4,
      headline: "Active Vehicle Telemetry Status",
      content: {
        fleet: [
          { id: "AMB-03", type: "Mobile Surgical Ambulance", driver: "Arjun Mukherjee", kit: "Surgical Trauma Unit", fuel: "88%", battery: "98%", status: "En Route" },
          { id: "Van 01", type: "Heavy Animal Hydraulic Van", driver: "Rajesh Karmakar", kit: "Hydraulic Hoist & Sling", fuel: "74%", battery: "95%", status: "At Location" },
          { id: "Bike 02", type: "Rapid First-Response Bike", driver: "Priya Mondal", kit: "Capture Net & First-Aid", fuel: "90%", battery: "100%", status: "Available" },
          { id: "Hydraulic 01", type: "3-Ton Bovine Recovery Crane", driver: "Subhashish Roy", kit: "3-Ton Overhead Hoist", fuel: "62%", battery: "90%", status: "Available" },
        ],
      },
    },
    // NGO Squads Roster
    {
      client_platform: "desktop",
      container_slug: "ngo_response_squads",
      container_title: "Field Emergency Response Squads",
      container_type: "cards",
      display_order: 5,
      headline: "Designated Field Specialists",
      content: {
        squads: [
          { name: "Arjun Mukherjee", role: "Lead Para-Vet", area: "Shyambazar 5-Point", phone: "+91 98302 44962" },
          { name: "Rajesh Karmakar", role: "Restraint & Heavy Animal Specialist", area: "Kestopur Bridge", phone: "+91 98319 88201" },
          { name: "Priya Mondal", role: "Avian & Small Animal Specialist", area: "Salt Lake Base Depot", phone: "+91 98309 66120" },
          { name: "Subhashish Roy", role: "Bovine Crane Operator", area: "Rajarhat Depot", phone: "+91 98302 11988" },
        ],
      },
    },
    // NGO Shelter Stalls
    {
      client_platform: "desktop",
      container_slug: "ngo_shelter_capacity_tracker",
      container_title: "Municipal Gaushala & Shelter Stall Capacity",
      container_type: "grid",
      display_order: 6,
      headline: "Shelter Logistics & Capacity",
      content: {
        shelters: [
          { name: "PashuSahay Central Holding Shelter", capacity: "94 / 120", pct: 78, quarantine_bays: 15 },
          { name: "North Suburban Foster Gaushala", capacity: "52 / 60", pct: 86, quarantine_bays: 10 },
        ],
      },
    },
  ];

  /* =========================================================================
   * 5. GOVERNMENT OPERATIONS CONTAINERS (Desktop & Mobile)
   * ========================================================================= */
  const govtContainers = [
    // Govt Command Header
    {
      client_platform: "desktop",
      container_slug: "govt_command_header",
      container_title: "State Command & Control Operations Header",
      container_type: "hero",
      display_order: 1,
      badge_text: "GOVERNMENT OF INDIA • ANIMAL WELFARE BOARD PROTOCOL",
      headline: "State Command & Control Operations Console",
      content: {
        department: "Department of Animal Husbandry, Fisheries & Animal Welfare (DAHD)",
        act: "Prevention of Cruelty to Animals (PCA) Act, 1960",
        supervisory_officer: "State Veterinary Registrar & Nodal Director",
      },
    },
    // Govt State-wide KPIs
    {
      client_platform: "all",
      container_slug: "govt_state_kpis",
      container_title: "State-wide Macro Telemetry KPIs",
      container_type: "grid",
      display_order: 2,
      headline: "Consolidated District Operations Telemetry",
      content: {
        metrics: [
          { key: "total_incidents", label: "Monthly Distress Incidents", value: "2,350" },
          { key: "rescues_completed", label: "Successfully Rescued & Treated", value: "2,190" },
          { key: "abc_sterilizations", label: "ABC (Animal Birth Control) Surgeries", value: "1,450" },
          { key: "anti_rabies_doses", label: "Anti-Rabies Doses Administered", value: "8,900" },
        ],
      },
    },
    // Govt Disease Surveillance Grid
    {
      client_platform: "all",
      container_slug: "govt_disease_surveillance_grid",
      container_title: "Zoonotic & Livestock Epidemiological Surveillance",
      container_type: "table",
      display_order: 3,
      headline: "Bio-Security & Epidemiological Grid",
      content: {
        pathogens_monitored: [
          { disease: "Foot and Mouth Disease (FMD)", risk: "CRITICAL", district: "North 24 Parganas", active_zone: true, target_ring_vaccination: 2500, done: 1840 },
          { disease: "Canine Parvovirus Type 2", risk: "HIGH", district: "Kolkata (South Suburbs)", active_zone: true, target_ring_vaccination: 1200, done: 850 },
          { disease: "Bovine Anthrax (Bacillus anthracis)", risk: "CONTAINED", district: "Murshidabad Border", active_zone: false, target_ring_vaccination: 3000, done: 3000 },
        ],
      },
    },
    // Govt PCA Enforcement
    {
      client_platform: "all",
      container_slug: "govt_pca_statutory_enforcement",
      container_title: "Section 11 PCA 1960 Statutory Cruelty Enforcement",
      container_type: "table",
      display_order: 4,
      headline: "Evidentiary Enforcement & FIR Registry",
      content: {
        mandate: "Section 11(1)(a)-(o) of Prevention of Cruelty to Animals Act 1960.",
        active_firs: [
          { case_file: "PCA-WB-2026-0799", violation: "Section 11(1)(a) Cruelty & Beating of Working Bullock", accused: "Dairy Haulier Syndicate", ps: "Ultadanga PS", fir: "FIR-412/2026", seized: 3 },
          { case_file: "PCA-WB-2026-0782", violation: "Section 11(1)(h) Abandonment of Diseased Calf in Public Drain", accused: "Unlicensed Bovine Pen Owner", ps: "Behala PS", fir: "FIR-389/2026", seized: 1 },
        ],
      },
    },
    // Govt Cadre Protocols
    {
      client_platform: "desktop",
      container_slug: "govt_administrative_cadre",
      container_title: "3-Tier Institutional Cadre Protocol",
      container_type: "cards",
      display_order: 5,
      headline: "Statutory Tier Hierarchy",
      content: {
        tiers: [
          { tier: "Tier 1: State Directorate", scope: "Policy, biosecurity zoning, anti-serum reserves, gazette directives" },
          { tier: "Tier 2: District SPCA & Veterinary Polyclinics", scope: "Surgeons on duty, ambulance dispatch, forensic necropsy" },
          { tier: "Tier 3: Municipal Ward Wardens & Gaushalas", scope: "Territorial street rescue, feeding shelters, ABC drives" },
        ],
      },
    },
    // Govt Municipal Stats
    {
      client_platform: "desktop",
      container_slug: "govt_municipal_monthly_stats",
      container_title: "District Municipal Monthly Statistics",
      container_type: "table",
      display_order: 6,
      headline: "Municipal Corporation Performance Index",
      content: {
        districts: ["Kolkata Municipal Corp (KMC)", "North 24 Parganas (Bidhannagar)", "South 24 Parganas (Alipore)", "Howrah Municipal Corp (HMC)"],
        metrics: ["Total Incidents", "Rescues Completed", "Avg Response Mins", "ABC Sterilization", "Anti-Rabies"],
      },
    },
    // Govt Security & Device Audit Ledger
    {
      client_platform: "desktop",
      container_slug: "govt_security_audit_ledger",
      container_title: "Statutory Cryptographic & Device Session Audit Ledger",
      container_type: "table",
      display_order: 7,
      headline: "Immutable Security Audit Trail",
      content: {
        description: "All access events, clinical updates, mobile vs desktop logins, and statutory filings logged with actor hash and IP address.",
      },
    },
  ];

  // Execute all inserts within transaction
  const tx = db.transaction(() => {
    for (const c of landingContainers) upsertContainer("landing_page_containers", "landing", c);
    for (const c of citizenContainers) upsertContainer("citizen_page_containers", "citizen", c);
    for (const c of vetContainers) upsertContainer("veterinary_page_containers", "veterinary", c);
    for (const c of ngoContainers) upsertContainer("ngo_page_containers", "ngo", c);
    for (const c of govtContainers) upsertContainer("government_page_containers", "government", c);
  });
  tx();

  console.log(`Seeded:
  - Landing containers: ${landingContainers.length}
  - Citizen containers: ${citizenContainers.length}
  - Veterinary containers: ${vetContainers.length}
  - NGO containers: ${ngoContainers.length}
  - Government containers: ${govtContainers.length}
  Total containers synced across all separated tables: ${landingContainers.length + citizenContainers.length + vetContainers.length + ngoContainers.length + govtContainers.length}`);
}

module.exports = seedAllPageContainers;

if (require.main === module) {
  const initSchema = require("./schema");
  initSchema();
  seedAllPageContainers();
  console.log("Container seeding completed successfully!");
}
