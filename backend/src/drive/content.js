const db = require("../db");
const store = require("./store");

const CONTENT_CLIENTS = {
  citizen: ["mobile", "desktop"],
  veterinary: ["desktop"],
  ngo: ["mobile", "desktop"],
  government: ["desktop"],
};

function httpError(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function assertClient(scope, client) {
  const clients = CONTENT_CLIENTS[scope];
  if (!clients || !clients.includes(client)) {
    throw httpError(`Unknown content client: ${scope}/${client}`, 404);
  }
}

function assertSection(section) {
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(String(section || ""))) {
    throw httpError("Section must be a slug (letters, numbers, dot, dash, underscore)");
  }
}

function safeParse(value) {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function mapItem(row) {
  if (!row) return null;
  return {
    id: row.id,
    scope: row.scope,
    client: row.client,
    section: row.section,
    title: row.title,
    body: safeParse(row.body),
    driveFileId: row.drive_file_id,
    updatedAt: row.updated_at,
  };
}

function listScopes() {
  const rows = db
    .prepare("SELECT scope, client, COUNT(*) AS sections FROM content_items GROUP BY scope, client")
    .all();
  const counts = new Map(rows.map((row) => [`${row.scope}/${row.client}`, row.sections]));

  return Object.entries(CONTENT_CLIENTS).map(([scope, clients]) => ({
    scope,
    clients: clients.map((client) => ({
      client,
      path: `${scope}/${client}`,
      sections: counts.get(`${scope}/${client}`) || 0,
    })),
  }));
}

function listSections(scope, client) {
  assertClient(scope, client);
  return db
    .prepare(
      `SELECT id, scope, client, section, title, drive_file_id, updated_at
       FROM content_items WHERE scope = ? AND client = ? ORDER BY section`
    )
    .all(scope, client)
    .map((row) => ({
      id: row.id,
      scope: row.scope,
      client: row.client,
      section: row.section,
      title: row.title,
      driveFileId: row.drive_file_id,
      updatedAt: row.updated_at,
    }));
}

function getSection(scope, client, section) {
  assertClient(scope, client);
  assertSection(section);
  const row = db
    .prepare("SELECT * FROM content_items WHERE scope = ? AND client = ? AND section = ?")
    .get(scope, client, section);
  return mapItem(row);
}

async function saveSection(scope, client, section, { title, body } = {}, { mirror = true } = {}) {
  assertClient(scope, client);
  assertSection(section);

  const bodyJson = JSON.stringify(body === undefined ? null : body);
  db.prepare(
    `INSERT INTO content_items (scope, client, section, title, body)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(scope, client, section) DO UPDATE SET
       title = excluded.title,
       body = excluded.body,
       updated_at = datetime('now')`
  ).run(scope, client, section, title || section, bodyJson);

  if (mirror) {
    const document = JSON.stringify(
      {
        scope,
        client,
        section,
        title: title || section,
        body: body === undefined ? null : body,
        updatedAt: new Date().toISOString(),
      },
      null,
      2
    );

    const file = await store.upload({
      folderPath: `${scope}/${client}/content`,
      name: `${section}.json`,
      mimeType: "application/json",
      buffer: Buffer.from(document, "utf8"),
    });

    if (file?.driveId) {
      db.prepare(
        "UPDATE content_items SET drive_file_id = ? WHERE scope = ? AND client = ? AND section = ?"
      ).run(file.driveId, scope, client, section);
    }
  }

  return getSection(scope, client, section);
}

async function deleteSection(scope, client, section) {
  assertClient(scope, client);
  assertSection(section);

  const row = db
    .prepare("SELECT * FROM content_items WHERE scope = ? AND client = ? AND section = ?")
    .get(scope, client, section);
  if (!row) throw httpError("Content section not found", 404);

  db.prepare("DELETE FROM content_items WHERE id = ?").run(row.id);

  // Remove the Drive mirror too, if it exists.
  const mirror = db
    .prepare("SELECT * FROM drive_files WHERE folder_path = ? AND name = ?")
    .get(`${scope}/${client}/content`, `${section}.json`);
  if (mirror) await store.remove(mirror.id);

  return true;
}

/* ------------------------------------------------------------------ */
/* Seed content: one JSON document per page/section, per client.       */
/* ------------------------------------------------------------------ */

const DEFAULTS = {
  "citizen/mobile": {
    home: {
      title: "Citizen mobile home",
      body: {
        hero: {
          title: "Report an animal emergency in 60 seconds",
          subtitle: "Kolkata Municipal Corporation • Animal Welfare Grid",
          actions: ["Report emergency", "Find nearest vet", "Track my case"],
        },
        quickServices: [
          { id: "report", label: "Report injured animal", icon: "siren" },
          { id: "nearby", label: "Nearby veterinary help", icon: "map-pin" },
          { id: "cases", label: "Track my reports", icon: "clipboard" },
          { id: "adopt", label: "Adopt / foster", icon: "heart" },
        ],
        advisories: [
          { id: "rabies", title: "Rabies prevention", level: "high" },
          { id: "heat", title: "Heat stress advisory", level: "medium" },
        ],
      },
    },
    report: {
      title: "Citizen report form",
      body: {
        steps: ["Photo & location", "Animal condition", "Contact details", "Submit"],
        species: ["Bovine", "Canine", "Feline", "Caprine", "Equine", "Avian", "Other"],
        urgency: ["Critical", "Urgent", "Normal"],
        helplines: ["1962", "1800-425-0012", "112"],
      },
    },
    nearby: {
      title: "Nearby facilities",
      body: {
        facilities: [
          { id: "WB-VET-0091", name: "Salt Lake State Veterinary Polyclinic", distanceKm: 3.2, open24x7: true },
          { id: "WB-VET-0042", name: "WBUAFS Belgachia State Vet Hospital", distanceKm: 1.8, open24x7: true },
        ],
        fieldUnits: [
          { id: "UNIT-04", name: "Belgharia Triage Unit", status: "Available" },
          { id: "UNIT-06", name: "Behala Field Paravet Team", status: "En route" },
        ],
      },
    },
    cases: {
      title: "My reported cases",
      body: {
        cases: [
          { id: "PS-2026-01482", species: "Canine", status: "In Treatment", stage: 4 },
          { id: "PS-2026-01495", species: "Canine", status: "Assigned", stage: 2 },
        ],
      },
    },
    advisories: {
      title: "Public advisories",
      body: {
        items: [
          { id: "rabies", title: "Rabies prevention protocol", priority: "High" },
          { id: "lsd", title: "Lumpy Skin Disease alert", priority: "Critical" },
          { id: "avian", title: "Avian influenza biosecurity", priority: "Medium" },
        ],
      },
    },
  },

  "citizen/desktop": {
    hero: {
      title: "Citizen desktop hero",
      body: {
        headline: "One nation. One animal welfare grid.",
        subhead: "Report, rescue, treat and reunite — from any device.",
        ctas: ["Report an emergency", "Explore the live grid"],
      },
    },
    telemetry: {
      title: "Live telemetry",
      body: {
        metrics: [
          { label: "Active rescues", value: 128 },
          { label: "Animals treated today", value: 342 },
          { label: "Avg response", value: "18 min" },
          { label: "Shelter occupancy", value: "78%" },
        ],
      },
    },
    services: {
      title: "Citizen services",
      body: {
        items: [
          "Emergency animal rescue",
          "Veterinary tele-consultation",
          "Vaccination camps",
          "Adoption & fostering",
          "Lost & found animals",
          "Cruelty reporting",
          "Shelter directory",
          "Government advisories",
        ],
      },
    },
    gis: {
      title: "GIS facility finder",
      body: {
        facilityTypes: ["Veterinary hospital", "Shelter", "Ambulance unit", "Vaccination camp"],
        featured: { id: "WB-VET-0091", name: "Salt Lake State Veterinary Polyclinic", beds: "6 kennels + 2 stalls" },
      },
    },
    advisories: {
      title: "Health advisories",
      body: {
        items: [
          { id: "rabies", title: "Rabies prevention", priority: "High" },
          { id: "lsd", title: "Lumpy Skin Disease", priority: "Critical" },
          { id: "heat", title: "Heat stress", priority: "Medium" },
        ],
      },
    },
    cases: {
      title: "Public case ledger",
      body: {
        cases: [
          { id: "PS-2026-01482", species: "Canine", status: "In Treatment" },
          { id: "PS-2026-01487", species: "Bovine", status: "Resolved" },
          { id: "PS-2026-01490", species: "Avian", status: "Rehabilitation" },
        ],
      },
    },
    sanctuary: {
      title: "Sanctuary spotlight",
      body: {
        name: "PashuSahay Central Holding Shelter",
        stats: [
          { label: "Animals housed", value: 94 },
          { label: "Adoptions this month", value: 21 },
          { label: "Volunteers", value: 48 },
        ],
      },
    },
  },

  "veterinary/desktop": {
    dashboard: {
      title: "Veterinary clinical dashboard",
      body: {
        stats: [
          { label: "Assigned cases", value: 14, trend: "+3" },
          { label: "Critical triage", value: 3, trend: "action" },
          { label: "OPD today", value: 27, trend: "+5" },
          { label: "Lab reports pending", value: 6, trend: "-2" },
        ],
        shift: { name: "Shift A", officer: "Dr. Suniti Sen", status: "On duty" },
      },
    },
    cases: {
      title: "Assigned cases",
      body: {
        cases: [
          { id: "PS-2026-01482", species: "Canine", condition: "Tibia-fibula fracture", priority: "Critical", status: "In Transit" },
          { id: "PS-2026-01509", species: "Bovine", condition: "Horn avulsion + myiasis", priority: "High", status: "Stabilized" },
          { id: "PS-2026-01422", species: "Caprine", condition: "Ruminal tympany", priority: "High", status: "Observation" },
        ],
      },
    },
    registry: {
      title: "Animal registry",
      body: {
        records: [
          { tag: "IN-WB-2026-8812", species: "Bovine", breed: "Gir", owner: "Subir Ghosh", diagnosis: "FMD recovered" },
          { tag: "IN-WB-2026-7490", species: "Canine", breed: "Indie", owner: "Ward 29", diagnosis: "Anti-rabies complete" },
        ],
      },
    },
    visits: {
      title: "Veterinary visits",
      body: {
        visits: [
          { time: "09:30", type: "Inpatient rounds", ward: "Ward 4" },
          { time: "11:00", type: "Tele-triage review", ward: "Control room" },
          { time: "14:30", type: "Field visit", ward: "Kestopur" },
        ],
      },
    },
    advisories: {
      title: "Clinical advisories",
      body: {
        items: [
          { id: "lsd-ring", title: "LSD ring vaccination Ward 12–28", priority: "Critical" },
          { id: "amr", title: "Antimicrobial stewardship reminder", priority: "Medium" },
        ],
      },
    },
  },

  "ngo/desktop": {
    dashboard: {
      title: "NGO rescue dashboard",
      body: {
        stats: [
          { label: "Active rescues", value: 9 },
          { label: "Teams deployed", value: 4 },
          { label: "Shelter occupancy", value: "78%" },
          { label: "Volunteers online", value: 32 },
        ],
      },
    },
    rescues: {
      title: "Rescue operations",
      body: {
        rescues: [
          { id: "RO-2026-00482", species: "Canine", location: "Shyambazar 5-Point", stage: "Animal secured", status: "In Progress" },
          { id: "RO-2026-00479", species: "Bovine", location: "Kestopur Bridge", stage: "Crane dispatched", status: "En route" },
        ],
      },
    },
    teams: {
      title: "Field teams",
      body: {
        teams: [
          { name: "Arjun Mukherjee", role: "Lead para-vet", status: "En route", vehicle: "AMB-03" },
          { name: "Priya Mondal", role: "Avian specialist", status: "Available", vehicle: "Bike 02" },
        ],
      },
    },
    fleet: {
      title: "Fleet",
      body: {
        vehicles: [
          { id: "AMB-03", type: "Trauma ambulance", status: "On mission" },
          { id: "VAN-01", type: "Heavy hydraulic van", status: "Ready" },
          { id: "BIKE-02", type: "Rapid net kit", status: "Ready" },
        ],
      },
    },
    shelters: {
      title: "Shelter network",
      body: {
        shelters: [
          { name: "PashuSahay Central Holding Shelter", occupancy: "94 / 120", slots: 26 },
          { name: "North Suburban Foster Gaushala", occupancy: "52 / 60", slots: 8 },
        ],
      },
    },
  },

  "ngo/mobile": {
    home: {
      title: "NGO mobile home",
      body: {
        zone: "Kolkata • North Sector",
        fieldMode: { label: "Field Mode: Connected", queued: 3 },
        census: [
          { label: "Incoming", value: "12", hint: "+3", tone: "primary" },
          { label: "Critical SOS", value: "04", hint: "Immediate", tone: "error" },
          { label: "Active Run", value: "07", hint: "field", tone: "secondary" },
          { label: "Squads", value: "5", hint: "/8", tone: "neutral" },
        ],
        infrastructure: [
          { icon: "local_shipping", label: "3 Ready", sub: "Vehicles", tone: "secondary" },
          { icon: "local_hospital", label: "4 Queued", sub: "Vet Ref", tone: "tertiary" },
          { icon: "pets", label: "18 Beds", sub: "Shelter Open", tone: "primary" },
        ],
        priority: [
          {
            id: "01482",
            priority: "CRITICAL",
            animal: "Canine",
            sub: "Adult Street Dog, Male",
            location: "Shyambazar 5-Point, Ward 12",
            distance: "0.8 km",
            unit: "Unit 04 (Para-Vet Arjun M.)",
            vehicle: "AMB-02 (Rapid)",
            eta: "4m",
            status: "En route",
          },
          {
            id: "01479",
            priority: "EMERGENCY",
            animal: "Bovine",
            sub: "Indigenous Gir Cow",
            location: "Kestopur Bridge Incline",
            distance: "2.4 km",
            unit: "Heavy Van 01",
            vehicle: "Hydraulic",
            eta: "On Site",
            status: "On site",
          },
        ],
        radar: {
          activeMissions: 7,
          zone: "Kolkata Metro Grid",
          highPriority: 2,
          nearest: "Field Unit 04",
          distance: "0.8 km",
          area: "Shyambazar",
        },
        roster: [
          { initials: "SS", name: "Dr. Suniti Sen", tag: "On Duty", role: "Chief Surgeon • Trauma OT Polyclinic", action: "call", tone: "primary" },
          { initials: "AM", name: "Arjun Mukherjee", tag: "En Route", role: "Lead Para-Vet • Unit 04 (Canine Spec)", action: "chat", tone: "secondary" },
          { initials: "RB", name: "Rohan Banerjee", tag: "Shelter Ward", role: "Critical Inpatient Triage (18 Beds Open)", action: "call", tone: "neutral" },
        ],
      },
    },
    cases: {
      title: "NGO mobile incoming cases",
      body: {
        shift: "Shift Alpha",
        critical: 4,
        lead: {
          name: "Lead Rescuer Arjun M.",
          vehicle: "AMB-02 Active",
          status: "En route to Shyambazar 5-Point • ETA 4m",
        },
        cases: [
          {
            id: "01482",
            priority: "critical",
            status: "Assigned / En Route",
            source: "Citizen Direct SOS",
            sourceIcon: "bolt",
            time: "11:42 AM (6m ago)",
            animal: "Canine",
            sub: "(Indie Dog, ~18kg)",
            condition: "Compound tibia-fibula fracture, pulsatile arterial hemorrhage. Vehicular collision on transit corridor.",
            location: "Shyambazar 5-Point Crossing, Ward 12",
            distance: "0.8 km away",
            unit: "Field Unit 04 (Arjun M.) • AMB-02",
            eta: "ETA 4 min",
            tags: ["critical", "assigned"],
            image: "c1",
          },
          {
            id: "01479",
            priority: "critical",
            status: "At Location / Securing",
            source: "Traffic Police Dispatch",
            sourceIcon: "local_police",
            time: "11:15 AM (33m ago)",
            animal: "Bovine",
            sub: "(Indigenous Cow, ~380kg)",
            condition: "Downer cow presentation, suspected pelvic impact trauma, severe heat dehydration. Recumbent blocking left carriageway.",
            location: "Kestopur Bridge Incline, VIP Road",
            distance: "2.4 km away",
            unit: "Heavy Bovine Squad (Hydraulic Van 01)",
            eta: "On Scene",
            tags: ["critical", "assigned"],
            image: "c2",
          },
          {
            id: "01495",
            priority: "high",
            status: "Unassigned • Action Needed",
            source: "Feeder Network Call",
            sourceIcon: "volunteer_activism",
            time: "11:38 AM (10m ago)",
            animal: "Canine Litter",
            sub: "(4 Pups, ~10 days old)",
            condition: "Open stormwater drain breach with rising water runoff. Severe neonate hypothermia risk, mother dog untraceable.",
            location: "Baghbazar Circular Rail Platform, North Track",
            distance: "1.2 km away",
            unit: "No Squad Assigned Yet",
            eta: "Immediate Dispatch",
            tags: ["high", "unassigned"],
            image: "c3",
          },
          {
            id: "01488",
            priority: "medium",
            status: "Veterinary Transfer",
            source: "Municipal Ward Call",
            sourceIcon: "location_city",
            time: "10:50 AM",
            animal: "Caprine",
            sub: "(Bengal Goat, Female)",
            condition: "Deep canine bite laceration on cervical region; hemostasis achieved on-site. Transferred for surgical debridement and rabies titration.",
            location: "Rajarhat Main Road • Transit Corridor",
            distance: "3.1 km away",
            unit: "Bike Squad 02 → Belgachia State Clinic",
            eta: "Transit 12m",
            tags: ["medium", "vet"],
            image: "c4",
          },
          {
            id: "01465",
            priority: "low",
            status: "Treated & Monitored",
            source: "Volunteer Rescue",
            sourceIcon: null,
            time: "09:12 AM",
            animal: "Avian",
            sub: "(Black Kite Raptor)",
            condition: "Glass-coated manja kite thread entrapment on right wing. Feathers carefully disentangled, antiseptic applied, test flight successful in aviary.",
            location: "Salt Lake Sector 1",
            distance: "4.0 km away",
            unit: "Aviary Rehabilitation Unit",
            eta: "Monitored",
            tags: ["medium"],
            routine: true,
          },
        ],
      },
    },
    details: {
      title: "NGO mobile case details",
      body: {
        id: "CASE-2026-01482",
        title: "Canine Fracture & Trauma",
        condition: "Bilateral Tibial Fracture & Hemorrhagic Shock",
        animal: "Canine (Community Indie Stray)",
        attributes: ["Male", "Adult", "~18 kg"],
        location: "Shyambazar 5-Point Metro Gate 3",
        coordinates: "22.6028° N, 88.3719° E",
        deployment: [
          { icon: "medical_services", title: "Field Unit 04", sub: "Arjun Mukherjee (Para-Vet) • Tapan Ghosh", action: "call", tone: "primary" },
          { icon: "ambulance", title: "Ambulance 02 (AMB-02)", sub: "Trauma Splint Kit • Hoist Active", action: "radio", tone: "secondary" },
          { icon: "local_hospital", title: "WBUAFS Belgachia Veterinary Hospital", sub: "Partner Apex OT Alerted • ETA: 8 mins post-loading", tone: "tertiary" },
          { icon: "roofing", title: "PashuSahay Central Shelter Bidhannagar", sub: "Post-Op Isolation Bay 04 Reserved", tone: "neutral" },
        ],
        vitals: [
          { label: "Heart Rate", value: "142 bpm", status: "Elevated", tone: "error" },
          { label: "Respiration", value: "36 bpm", status: "Rapid/Shallow", tone: "tertiary" },
          { label: "Body Temp", value: "37.8 °C", status: "Normal range", tone: "primary" },
        ],
        stages: [
          { title: "01. Citizen Report Received", time: "11:42 AM", sub: "Geo-tagged photographic evidence logged by bystander" },
          { title: "02. Incident Triaged & Verified", time: "11:45 AM", sub: "Validated by Central Coordinator Dr. S. Roy" },
          { title: "03. Priority Assigned: Critical", time: "11:46 AM", sub: "Code Red Protocol: Immediate dispatch authorized", subc: "text-error font-medium" },
          { title: "04. Field Team Assigned", time: "11:48 AM", sub: "Unit 04 acknowledged and locked route" },
          { title: "05. Team En Route", time: "11:50 AM", sub: "Navigated via Central Ave at 42 km/h avg" },
          { title: "06. On-Site Stabilization", time: "ACTIVE NOW", sub: "Hemorrhage control, bilateral limb splint, and initial IV fluids in progress." },
          { title: "07. Animal Secured in Ambulance", time: "Queued", sub: "Hydraulic stretcher transfer into AMB-02" },
          { title: "08. Transit to Veterinary Hospital", time: "Queued", sub: "Direct routing to WBUAFS Belgachia Minor OT 1" },
          { title: "09. Shelter Admission & Handover", time: "Queued", sub: "Post-op intake to PashuSahay Isolation Bay 04" },
          { title: "10. Post-Op Recovery & Case Closed", time: "Pending", sub: "Vaccination, sterilization recovery, street re-integration" },
        ],
      },
    },
    teams: {
      title: "NGO mobile field teams",
      body: {
        onDuty: "5 / 8 on duty",
        teams: [
          { initials: "SS", name: "Dr. Suniti Sen", status: "On Duty", sub: "Chief Surgeon • Trauma OT", action: "call", tone: "primary" },
          { initials: "AM", name: "Arjun Mukherjee", status: "En Route", sub: "Lead Para-Vet • Unit 04", action: "chat", tone: "secondary" },
          { initials: "RB", name: "Rohan Banerjee", status: "Shelter Ward", sub: "Inpatient Triage • 18 beds", action: "call", tone: "neutral" },
          { initials: "PM", name: "Priya Mondal", status: "Available", sub: "Avian Specialist • Bike 02", action: "chat", tone: "tertiary" },
          { initials: "SR", name: "Subhashish Roy", status: "On Mission", sub: "Heavy Van 01 • Kestopur", action: "call", tone: "secondary" },
        ],
        coverage: [
          { zone: "North", count: 3, tone: "primary" },
          { zone: "Central", count: 2, tone: "secondary" },
          { zone: "South", count: 3, tone: "tertiary" },
        ],
      },
    },
    more: {
      title: "NGO mobile more menu",
      body: {
        subtitle: "Reports, activity, services and settings",
        items: [
          { key: "reports", label: "Rescue Reports", sub: "18 filed today", icon: "assessment", tone: "primary" },
          { key: "activity", label: "Activity Log", sub: "146 events today", icon: "receipt_long", tone: "secondary" },
          { key: "shelters", label: "Shelters", sub: "70 slots free", icon: "home_work", tone: "tertiary" },
          { key: "vet", label: "Veterinary Support", sub: "4 partner hospitals", icon: "medical_services", tone: "primary" },
          { key: "settings", label: "Settings", sub: "Alerts, sync & data", icon: "settings", tone: "neutral" },
          { key: "help", label: "Help & Support", sub: "24×7 control room", icon: "help", tone: "primary" },
        ],
        controlRoom: { title: "NGO Control Room", sub: "24×7 coordinator line", phone: "+913323456789" },
      },
    },
    activity: {
      title: "NGO mobile activity log",
      body: {
        events: [
          { icon: "emergency", tone: "error", title: "Critical case escalated", time: "2 min ago" },
          { icon: "local_shipping", tone: "secondary", title: "AMB-03 departed base", time: "6 min ago" },
          { icon: "medical_services", tone: "primary", title: "ICU bed confirmed", time: "18 min ago" },
          { icon: "sync", tone: "tertiary", title: "Offline queue synced", time: "31 min ago" },
        ],
      },
    },
    shelters: {
      title: "NGO mobile shelter network",
      body: {
        shelters: [
          { name: "Central Shelter", pct: 78, sub: "26 slots free" },
          { name: "North Gaushala", pct: 86, sub: "8 slots free" },
          { name: "Avian Aviary", pct: 51, sub: "17 slots free" },
        ],
      },
    },
    vet: {
      title: "NGO mobile veterinary partners",
      body: {
        hospitals: [
          { name: "Belgachia State Vet Hospital", sub: "1.8 km • Surgery ready" },
          { name: "Salt Lake State Polyclinic", sub: "3.2 km • 24×7 ICU" },
          { name: "Beleghata Municipal Ward", sub: "2.5 km • Wound care" },
        ],
      },
    },
    help: {
      title: "NGO mobile help & support",
      body: {
        faqs: [
          { q: "How do I assign a rescue team?", a: "Open Cases, pick a case and press Assign. Choose an available unit from the dispatch list." },
          { q: "What if connectivity drops?", a: "Reports queue on-device and sync automatically when the network returns." },
          { q: "How do I export records?", a: "Open Rescue Reports and use Export or Download on any report." },
        ],
      },
    },
  },

  "government/desktop": {
    overview: {
      title: "Government overview",
      body: {
        kpis: [
          { label: "Districts covered", value: 23 },
          { label: "Active cases", value: 428 },
          { label: "Rescue SLA", value: "92%" },
          { label: "Vaccination coverage", value: "87%" },
        ],
      },
    },
    metrics: {
      title: "State metrics",
      body: {
        trends: [
          { label: "Cases this week", value: 312, change: "+4.2%" },
          { label: "Resolved this week", value: 287, change: "+6.1%" },
          { label: "Avg response", value: "18 min", change: "-2 min" },
        ],
      },
    },
    advisories: {
      title: "State advisories",
      body: {
        items: [
          { id: "lsd", title: "Lumpy Skin Disease containment", priority: "Critical", districts: ["Kolkata", "North 24 Parganas"] },
          { id: "fmd", title: "FMD trivalent vaccination drive", priority: "High", districts: ["All"] },
        ],
      },
    },
    fleet: {
      title: "State fleet",
      body: {
        vehicles: [
          { id: "WB-AMB-001", type: "Trauma ambulance", district: "Kolkata", status: "Ready" },
          { id: "WB-VAN-014", type: "Large animal rescue", district: "Howrah", status: "On mission" },
        ],
      },
    },
  },
};

function seedDefaults() {
  const insert = db.prepare(
    `INSERT INTO content_items (scope, client, section, title, body)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(scope, client, section) DO NOTHING`
  );

  let created = 0;
  const tx = db.transaction(() => {
    for (const [key, sections] of Object.entries(DEFAULTS)) {
      const [scope, client] = key.split("/");
      for (const [section, doc] of Object.entries(sections)) {
        const result = insert.run(scope, client, section, doc.title, JSON.stringify(doc.body));
        if (result.changes) created += 1;
      }
    }
  });
  tx();
  return created;
}

/**
 * Uploads every content document to its client folder.
 * Used after credentials are configured so seeded content appears in Drive.
 */
async function pushAllToDrive() {
  const rows = db.prepare("SELECT * FROM content_items ORDER BY scope, client, section").all();
  let pushed = 0;
  const failed = [];

  for (const row of rows) {
    try {
      await saveSection(
        row.scope,
        row.client,
        row.section,
        { title: row.title, body: safeParse(row.body) },
        { mirror: true }
      );
      pushed += 1;
    } catch (err) {
      failed.push({ path: `${row.scope}/${row.client}/${row.section}`, error: err.message });
    }
  }

  return { total: rows.length, pushed, failed };
}

/**
 * Pulls `<scope>/<client>/content/*.json` from Drive back into SQLite.
 * Useful when content is edited directly in the Drive folder.
 */
async function pullAllFromDrive() {
  const status = await store.status();
  if (!status.configured || !status.reachable) {
    return {
      pulled: 0,
      failed: [],
      message: "Drive is not configured or not reachable",
    };
  }

  await store.syncFromDrive();

  const upsert = db.prepare(
    `INSERT INTO content_items (scope, client, section, title, body, drive_file_id)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(scope, client, section) DO UPDATE SET
       title = excluded.title,
       body = excluded.body,
       drive_file_id = COALESCE(excluded.drive_file_id, content_items.drive_file_id),
       updated_at = datetime('now')`
  );

  let pulled = 0;
  const failed = [];

  for (const [scope, clients] of Object.entries(CONTENT_CLIENTS)) {
    for (const client of clients) {
      const files = await store.listFiles(`${scope}/${client}/content`, { scan: false });
      for (const file of files) {
        if (!file.name.toLowerCase().endsWith(".json")) continue;
        try {
          const { buffer } = await store.download(file.id);
          const doc = JSON.parse(buffer.toString("utf8"));
          const section = doc.section || file.name.replace(/\.json$/i, "");
          const body = doc.body === undefined ? doc : doc.body;
          upsert.run(
            scope,
            client,
            section,
            doc.title || section,
            JSON.stringify(body),
            file.driveId || null
          );
          pulled += 1;
        } catch (err) {
          failed.push({ path: `${scope}/${client}/content/${file.name}`, error: err.message });
        }
      }
    }
  }

  return { pulled, failed };
}

module.exports = {
  CONTENT_CLIENTS,
  listScopes,
  listSections,
  getSection,
  saveSection,
  deleteSection,
  seedDefaults,
  pushAllToDrive,
  pullAllFromDrive,
};
