const db = require("./db");
const bcrypt = require("bcryptjs");
const initSchema = require("./schema");

initSchema();

function count(table) {
  return db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get().c;
}

// 1. Users
if (count("users") === 0) {
  const ins = db.prepare(`
    INSERT INTO users (username, password, role, name, email, phone, organization, badge_number, status)
    VALUES (?,?,?,?,?,?,?,?,?)
  `);
  const users = [
    ["citizen1", "citizen123", "CITIZEN", "Demo Citizen", "citizen1@pashu.gov.in", "+91 98765 43210", "Kolkata Citizen Portal", "CIT-WB-8821", "Active"],
    ["vet1", "vet123", "VETERINARY", "Dr. Amitava Roy (BVSc & AH)", "vet1@pashu.gov.in", "+91 98310 11962", "WBUAFS Belgachia State Veterinary Hospital", "VET-REG-WB-10924", "Active"],
    ["ngo1", "ngo123", "NGO", "Arjun Mukherjee (Lead Dispatcher)", "ngo1@pashu.gov.in", "+91 98302 44962", "Compassion Animal Rescue & Welfare Network", "NGO-DISPATCH-03", "Active"],
    ["admin", "admin123", "GOVERNMENT", "Dr. S. Bhattacharya (Director of Vet Services)", "admin@pashu.gov.in", "+91 94330 99962", "West Bengal Animal Resources Development Dept", "WB-ARD-DIR-001", "Active"],
    ["vet_surgeon2", "vet123", "VETERINARY", "Dr. Suniti Sen (Surgeon)", "dr.sen@pashu.gov.in", "+91 98300 33412", "Salt Lake State Veterinary Polyclinic", "VET-REG-WB-09941", "Active"],
    ["driver_tapan", "driver123", "NGO", "Tapan Pal (Ambulance Lead)", "tapan.pal@ngo.pashu.org", "+91 98744 55102", "Compassion Rapid Transit Squad", "AMB-DRV-02", "Active"],
  ];
  const tx = db.transaction(() => {
    for (const [u, p, r, n, em, ph, org, bdg, st] of users) {
      ins.run(u, bcrypt.hashSync(p, 10), r, n, em, ph, org, bdg, st);
    }
  });
  tx();
  console.log("Seeded users with contact & role metadata");
}

// 2. Vets (Veterinary Clinics & Apex Hospitals)
if (count("vets") === 0) {
  const ins = db.prepare(`
    INSERT INTO vets (uid, name, facility_type, address, lat, lng, distance, beds, doctor, phone, status, surgeon_count, technician_count, icu_capacity, icu_occupied, operating_theatre_available, diagnostic_capabilities, operating_hours)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);
  const vets = [
    ["WB-VET-0091", "WBUAFS Belgachia State Vet Hospital", "State Apex Hospital", "68 Kshudiram Bose Sarani, Belgachia, Kolkata 700037", 22.6028, 88.3719, "1.8 km", "ICU & Surgery Ready", "Dr. Amitava Roy", "033-2556-3450", "Open", 6, 12, 12, 8, 1, "Oxygen Support, Digital X-Ray, Large Animal Hydraulic Hoist, Blood Gas Analyzer", "24x7 Emergency Active"],
    ["WB-VET-0042", "Salt Lake State Veterinary Polyclinic", "Polyclinic", "Ward 31, Bidhannagar, North 24 Parganas 700091", 22.5851, 88.4052, "3.2 km", "6 Kennels & 2 Large Stalls", "Dr. Suniti Sen", "033-2337-4102", "Open", 4, 6, 6, 3, 1, "Oxygen Support, Digital X-Ray, Large Animal Hydraulic Hoist", "24x7 Emergency Active"],
    ["WB-VET-0028", "Beleghata Municipal Animal Ward", "Municipal Dispensary", "12 CIT Road, Beleghata, Kolkata 700010", 22.5726, 88.3639, "2.5 km", "Wound Dressing & ABC Unit", "Paravet T. Roy", "033-2370-0012", "Open", 2, 4, 4, 1, 0, "Basic Surgical Dressing, Cold Chain Vaccine Storage", "Open till 20:00"],
  ];
  const tx = db.transaction(() => {
    for (const v of vets) ins.run(...v);
  });
  tx();
  console.log("Seeded vets");
}

// 3. Shelters (Gaushalas, Holding Facilities & Aviaries)
if (count("shelters") === 0) {
  const ins = db.prepare(`
    INSERT INTO shelters (name, shelter_type, address, lat, lng, capacity, total_capacity, occupied_slots, pct, slots, quarantine_capacity, quarantine_occupied, doctor_in_charge, phone, status)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);
  const shelters = [
    ["PashuSahay Central Holding Shelter", "Shelter", "KMC Animal Care Campus, Dhapa, Kolkata", 22.5450, 88.4010, "94 / 120 (78%)", 120, 94, 78, "26 slots available • 8 medical isolation units", 15, 8, "Dr. B. K. Sarkar", "033-2574-8890", "Operational"],
    ["North Suburban Foster Gaushala", "Gaushala", "Kestopur Canal Road, North 24 Parganas", 22.5920, 88.4210, "52 / 60 (86%)", 60, 52, 86, "8 slots available • 4 bovine quarantine stalls", 10, 4, "Dr. K. N. Ghosh", "033-2590-7711", "Operational"],
    ["Avian Wildlife Recovery Aviary", "Aviary", "Salt Lake Central Park Enclosure, Bidhannagar", 22.5890, 88.4150, "18 / 35 (51%)", 35, 18, 51, "17 slots available • 3 manja-care cages", 6, 2, "Priya Mondal", "033-2335-5201", "Operational"],
  ];
  const tx = db.transaction(() => {
    for (const s of shelters) ins.run(...s);
  });
  tx();
  console.log("Seeded shelters");
}

// 4. Fleet (Ambulance Fleet & Mobile Units)
if (count("fleet") === 0) {
  const ins = db.prepare(`
    INSERT INTO fleet (vehicle_id, type, plate_number, location, driver, driver_phone, kit, fuel_pct, battery_pct, lat, lng, status)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
  `);
  const fleet = [
    ["AMB-03", "Trauma Canine Ambulance", "WB-02-AK-9102", "Sector 2 • En Route (#PS-01482)", "Tapan Pal", "+91 98744 55102", "Trauma Kit Alpha (O2, Splints)", 85, 92, 22.5851, 88.4052, "On Mission"],
    ["AMB-01", "Rapid Animal Ambulance", "WB-02-AL-4120", "Central Base Depot", "Bikas Ghosh", "+91 98311 00412", "Standard Resuscitation", 95, 98, 22.5726, 88.3639, "Ready"],
    ["Van 01", "Heavy Hydraulic Crane Van", "WB-01-CR-3301", "Kestopur Bridge Incline", "Subhashish Roy", "+91 98302 11988", "3-Ton Hydraulic Hoist & Sling", 72, 88, 22.5851, 88.4052, "At Location"],
    ["Bike 02", "Rapid Para-Vet First Aid", "WB-02-BK-7704", "Salt Lake Base Depot", "Priya Mondal", "+91 98309 66120", "Netting & Anti-Venom Pack", 90, 100, 22.5890, 88.4150, "Ready"],
  ];
  const tx = db.transaction(() => {
    for (const f of fleet) ins.run(...f);
  });
  tx();
  console.log("Seeded fleet");
}

// 5. Teams
if (count("teams") === 0) {
  const ins = db.prepare(`
    INSERT INTO teams (name, role, phone, area, status, vehicle, assigned_vehicle_id, lat, lng)
    VALUES (?,?,?,?,?,?,?,?,?)
  `);
  const teams = [
    ["Arjun Mukherjee", "Lead Para-Vet", "+91 98302 44962", "Shyambazar 5-Point", "En Route", "AMB-03 (Trauma Alpha)", 1, "22.6028° N", "88.3719° E"],
    ["Rajesh Karmakar", "Restraint Specialist", "+91 98319 88201", "Kestopur Bridge", "At Location", "Van 01 (Heavy Hydraulic)", 3, "22.5851° N", "88.4052° E"],
    ["Priya Mondal", "Avian Specialist", "+91 98309 66120", "Salt Lake Base Depot", "Available", "Bike 02 (Rapid Net Kit)", 4, "22.5726° N", "88.3639° E"],
    ["Subhashish Roy", "Bovine Crane Operator", "+91 98302 11988", "Rajarhat Depot", "Available", "Hydraulic 01 (3-Ton Hoist)", 3, "22.6210° N", "88.4610° E"],
  ];
  const tx = db.transaction(() => {
    for (const t of teams) ins.run(...t);
  });
  tx();
  console.log("Seeded teams");
}

// 6. Incidents (Citizen reports with mobile vs desktop separation & foreign keys)
if (count("incidents") === 0) {
  const ins = db.prepare(`
    INSERT INTO incidents (case_number, user_id, priority, species, species_type, location, landmark, pin_code, geo, lat, lng, description, assigned, assigned_team_id, assigned_vehicle_id, eta, eta_minutes, status, hospital, target_vet_id, shelter_stall, target_shelter_id, reporter, reporter_phone, client_platform, stage)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);
  const incidents = [
    ["#WB-KMC-2026-0891", 1, "Critical", "Bovine (Adult Indigenous Cow)", "Bovine", "VIP Road Flyover, Ward 29", "Near Ultadanga Footbridge", "700054", "22.5851° N, 88.4052° E", 22.5851, 88.4052, "Multiple limb trauma & arterial bleed following vehicle impact.", "KMC Mobile Squad Alpha • Van 02", 2, 3, "ETA 4 mins", 4, "Van En Route", "Belgachia Apex Veterinary Poly-Clinic", 1, "KMC Cattle Infirmary #Stall-14", 1, "Citizen: Subir Ghosh", "+91 98300 12345", "mobile", 4],
    ["#WB-KMC-2026-0887", 1, "Critical", "Canine (Community Stray Pack)", "Canine", "Behala Chowrasta, Ward 122", "Near Metro Pillar 42", "700034", "22.4988° N, 88.3184° E", 22.4988, 88.3184, "Suspected acute Canine Parvovirus cluster. 4 pups prostrated.", "Field Paravet Team 06 & Compassion NGO", 1, 1, "Quarantine Staging", 12, "Quarantine Staging", "South Suburban Veterinary Poly-clinic", 2, "Borough XIV Isolation Stall #03", 2, "Citizen: M. Mondal", "+91 98311 22334", "mobile", 3],
    ["#WB-KMC-2026-0882", 1, "High", "Equine (Mounted Working Horse)", "Equine", "Maidan Police Track, Ward 63", "Opposite Brigade Parade Ground", "700071", "22.5532° N, 88.3488° E", 22.5532, 88.3488, "Deep puncture wound from exposed metal rail during patrol.", "Mounted Police Veterinary Cell + Van 01", 4, 3, "Transit Ready", 10, "Stabilized On-Site", "Hastings Equine Infirmary", 1, "Police Paddock Stables", 1, "Sgt. R. K. Singh", "+91 94330 44556", "desktop", 5],
    ["#WB-KMC-2026-0879", 1, "Medium", "Caprine (Goat Livestock)", "Caprine", "Tangra Meat Market, Ward 58", "Shed 4 Entrance", "700046", "22.5450° N, 88.3840° E", 22.5450, 88.3840, "Statutory ante-mortem livestock disease screening.", "KMC Food & Public Health Veterinary Squad", 3, 4, "Inspection Completed", 0, "Certified & Cleared", "Tangra Municipal Vet Dispensary", 3, "N/A", null, "Food Inspector A. Roy", "+91 98322 55667", "desktop", 7],
    ["#WB-KMC-2026-0865", 1, "Low", "Avian (Black Kite / Raptor)", "Avian", "Rabindra Sarobar Lake, Ward 90", "Boating Club Ghat", "700029", "22.5120° N, 88.3610° E", 22.5120, 88.3610, "Manja thread entanglement wing fracture.", "West Bengal Forest Wildlife Responders", 3, 4, "In Aviary Care", 0, "Rehab Stage 2", "Alipore Zoological Hospital & Aviary", 1, "Lake Aviary Enclosure 4", 3, "Lake Security Staff", "+91 98305 66778", "desktop", 6],
    ["PS-2026-01495", 1, "Urgent", "Canine (Puppy Litter)", "Canine", "Baghbazar Circular Rail Platform", "Platform 1 North End", "700003", "22.6028° N, 88.3719° E", 22.6028, 88.3719, "Neonatal exposure, severe hypothermia risk", "NGO Rescue Team", 1, 1, "ETA 12 mins", 12, "New", "WBUAFS Belgachia State Vet Hospital", 1, "Holding Staging 01", 1, "Citizen: R. Sen", "+91 98301 77889", "mobile", 1],
    ["PS-2026-01494", 1, "Emergency", "Bovine (Working Bullock)", "Bovine", "VIP Rd, Kestopur Bridge Incline", "Traffic Signal Pillar", "700101", "22.5851° N, 88.4052° E", 22.5851, 88.4052, "Traffic collision, heavy front leg arterial laceration", "NGO Rescue Team", 2, 3, "ETA 8 mins", 8, "Under Review", "Salt Lake State Veterinary Polyclinic", 2, "Stall B-2", 2, "Citizen: P. Dey", "+91 98319 88990", "mobile", 2],
    ["PS-2026-01492", 1, "Urgent", "Feline (Domestic Cat)", "Feline", "CIT Road, Beleghata Ward 33", "Opposite Municipal School", "700010", "22.5726° N, 88.3639° E", 22.5726, 88.3639, "Trapped in open municipal storm shaft", "NGO Rescue Team", 1, 1, "ETA 15 mins", 15, "Assigned", "Beleghata Municipal Animal Ward", 3, "Cattery Stall 03", 1, "Citizen: T. Das", "+91 98303 99001", "desktop", 3],
  ];
  const tx = db.transaction(() => {
    for (const row of incidents) ins.run(...row);
  });
  tx();
  console.log("Seeded incidents with foreign keys & platform tags");
}

// 7. Rescues (linked to incidents, teams, and fleet)
if (count("rescues") === 0) {
  const ins = db.prepare(`
    INSERT INTO rescues (rescue_number, incident_id, team_id, vehicle_id, species, location, stage, status, elapsed, linked_case)
    VALUES (?,?,?,?,?,?,?,?,?,?)
  `);
  const rescues = [
    ["RO-2026-00482", 6, 1, 1, "Canine", "Baghbazar Circular Rail Platform", "Animal Secured & Dressing", "In Progress", "34m", "PS-2026-01495"],
    ["RO-2026-00481", 7, 2, 3, "Bovine", "VIP Rd, Kestopur Bridge Incline", "Hydraulic Hoist Loading", "Dispatched", "20m", "PS-2026-01494"],
    ["RO-2026-00478", 8, 1, 1, "Feline", "CIT Road, Beleghata Ward 33", "Vet Transfer to ICU", "In Transit", "65m", "PS-2026-01492"],
    ["RO-2026-00475", 4, 3, 4, "Caprine", "Tangra Meat Market, Ward 58", "Reunited with Guardian", "Completed", "2h 5m", "#WB-KMC-2026-0879"],
  ];
  const tx = db.transaction(() => {
    for (const r of rescues) ins.run(...r);
  });
  tx();
  console.log("Seeded rescues");
}

// 8. Shelter Intake Records (linked to shelters and incidents)
if (count("shelter_intake_records") === 0) {
  const ins = db.prepare(`
    INSERT INTO shelter_intake_records (intake_number, shelter_id, incident_id, rescue_id, animal_species, stall_identifier, health_status_on_intake, disposition, notes)
    VALUES (?,?,?,?,?,?,?,?,?)
  `);
  const records = [
    ["INT-2026-0412", 1, 1, null, "Bovine (Cow)", "KMC Cattle Infirmary #Stall-14", "Trauma post-accident, dressing applied", "Quarantined", "Administered anti-tetanus and broad-spectrum antibiotics."],
    ["INT-2026-0413", 2, 2, null, "Canine (Puppies)", "Borough XIV Isolation Stall #03", "Acute viral gastroenteritis / Parvo symptoms", "Quarantined", "Strict barrier isolation protocol active."],
    ["INT-2026-0414", 3, 5, null, "Avian (Black Kite)", "Lake Aviary Enclosure 4", "Wing laceration stitched, feeding well", "In Care", "Slated for release in 10 days post-healing."],
  ];
  const tx = db.transaction(() => {
    for (const rec of records) ins.run(...rec);
  });
  tx();
  console.log("Seeded shelter_intake_records");
}

// 9. Veterinary Patients & Prescriptions & Quarantine & OT
if (count("vet_patients") === 0) {
  const insPatient = db.prepare(`
    INSERT INTO vet_patients (patient_uid, vet_facility_id, incident_id, species, breed, gender, estimated_age, weight_kg, triage_level, temperature_c, heart_rate_bpm, respiratory_rate, mucosal_color, clinical_diagnosis, prognosis, current_ward_bed, attending_vet_id, attending_vet_name)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);
  const patients = [
    ["VP-2026-0891", 1, 1, "Bovine (Indigenous Cow)", "Desi Sahiwal Cross", "Female", "4.5 yrs", 340.5, "Priority I (Immediate Trauma/Bleed)", 39.2, 82, 34, "Pale Pink", "Compound Metacarpal Fracture with Arterial Laceration", "Guarded to Fair", "Large Animal Trauma Bay #01", 2, "Dr. Amitava Roy (BVSc & AH)"],
    ["VP-2026-0887", 1, 2, "Canine (Indie Pup)", "Desi Stray", "Male", "3 months", 4.2, "Priority II (Urgent/Surgery)", 39.8, 140, 42, "Congested / Toxic", "Acute Canine Parvoviral Enteritis with Hypovolemic Shock", "Fair with Intensive Fluid Therapy", "Isolation Ward 1 - Bay B", 2, "Dr. Amitava Roy (BVSc & AH)"],
    ["VP-2026-0842", 2, 7, "Bovine (Bullock)", "Haryana Working Breed", "Male", "6 yrs", 480.0, "Priority I (Immediate Trauma/Bleed)", 38.9, 74, 28, "Pinkish Pale", "Deep Horn-gore Laceration & Front Hoof Avulsion", "Good with Surgical Repair", "Large Stall Bay #04", 5, "Dr. Suniti Sen (Surgeon)"],
  ];
  const txP = db.transaction(() => {
    for (const p of patients) insPatient.run(...p);
  });
  txP();
  console.log("Seeded vet_patients");

  // Prescriptions
  const insRx = db.prepare(`
    INSERT INTO vet_prescriptions (prescription_uid, patient_id, vet_id, prescribed_by, drug_name, dosage, route, frequency, duration_days, batch_number, special_instructions, vet_digital_signature)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
  `);
  const prescriptions = [
    ["RX-2026-0901", 1, 1, "Dr. Amitava Roy", "Ceftriaxone Sodium 3g", "1 vial (3g)", "IV", "BD", 5, "BATCH-CFT-9902", "Dissolve in 20ml sterile water, slow IV infusion with Ringers Lactate", "DIGISIG-WB-VET-ROY-9021"],
    ["RX-2026-0902", 1, 1, "Dr. Amitava Roy", "Meloxicam Injection 5mg/ml", "15ml", "IM", "OD", 3, "BATCH-MLX-4100", "Post-prandial administration, monitor renal output", "DIGISIG-WB-VET-ROY-9021"],
    ["RX-2026-0903", 1, 1, "Dr. Amitava Roy", "Tetanus Toxoid Vaccine", "5ml", "IM", "Stat / Once", 1, "BATCH-TT-2026", "Deep IM gluteal route", "DIGISIG-WB-VET-ROY-9021"],
    ["RX-2026-0904", 2, 1, "Dr. Amitava Roy", "Metoclopramide 5mg/ml", "0.5ml", "SC", "TID", 3, "BATCH-MCP-7120", "Administer 30 mins prior to oral electrolyte micro-doses", "DIGISIG-WB-VET-ROY-9021"],
  ];
  const txRx = db.transaction(() => {
    for (const rx of prescriptions) insRx.run(...rx);
  });
  txRx();
  console.log("Seeded vet_prescriptions");

  // Quarantine
  const insQ = db.prepare(`
    INSERT INTO quarantine_records (quarantine_uid, patient_id, vet_facility_id, quarantine_reason, stall_bed_id, days_quarantined, max_quarantine_days, daily_vitals_summary, quarantine_status, cleared_by_vet_name)
    VALUES (?,?,?,?,?,?,?,?,?,?)
  `);
  insQ.run("QRN-2026-0129", 2, 1, "Canine Parvovirus Protocol", "Isolation Ward 1 - Bay B", 3, 10, "Day 3: Emesis controlled, hydration improved to 92%, fecal viral shedding still positive.", "Active", "Dr. Amitava Roy");
  console.log("Seeded quarantine_records");

  // OT Schedules
  const insOT = db.prepare(`
    INSERT INTO ot_schedules (schedule_uid, patient_id, vet_facility_id, procedure_name, ot_room, lead_surgeon, anesthetist, scheduled_start_time, status)
    VALUES (?,?,?,?,?,?,?,?,?)
  `);
  insOT.run("OT-2026-0331", 1, 1, "Compound Metacarpal Fracture Internal Fixation", "Major Orthopedic OT-1", "Dr. Amitava Roy", "Dr. Suniti Sen", "2026-11-17 14:30:00", "Scheduled");
  insOT.run("OT-2026-0332", 3, 2, "Horn-gore Laceration & Hoof Reconstruction", "Trauma Surgical Bay", "Dr. Suniti Sen", "Dr. B. K. Sarkar", "2026-11-17 16:00:00", "In Prep");
  console.log("Seeded ot_schedules");

  // Drug Inventory
  const insDrug = db.prepare(`
    INSERT INTO drug_inventory (vet_facility_id, item_name, category, stock_quantity, unit, min_threshold, batch_number, cold_chain_temp_c, expiry_date)
    VALUES (?,?,?,?,?,?,?,?,?)
  `);
  const drugs = [
    [1, "Ceftriaxone Sodium 3g", "Antibiotic", 180, "vials", 30, "BATCH-CFT-9902", 4.0, "2027-08-31"],
    [1, "Meloxicam Injection 5mg/ml", "Analgesic / NSAID", 95, "vials", 20, "BATCH-MLX-4100", 4.0, "2027-11-30"],
    [1, "Rabies Veterinary Anti-Serum 1000 IU", "Anti-Serum", 48, "vials", 15, "BATCH-RAS-1120", 3.8, "2027-05-31"],
    [1, "Raksharab Anti-Rabies Vaccine (ARV)", "Vaccine Cold-Chain", 420, "doses", 100, "BATCH-ARV-8819", 4.2, "2028-01-31"],
    [2, "Tetanus Toxoid 5ml", "Vaccine Cold-Chain", 120, "vials", 25, "BATCH-TT-2026", 4.5, "2027-12-31"],
    [2, "Ketamine HCl 50mg/ml", "Anesthesia", 24, "vials", 10, "BATCH-KET-9011", 4.0, "2027-09-30"],
  ];
  const txDrug = db.transaction(() => {
    for (const d of drugs) insDrug.run(...d);
  });
  txDrug();
  console.log("Seeded drug_inventory with cold-chain monitoring");
}

// 10. Government Statutory Enforcement & Disease Surveillance
if (count("disease_surveillance") === 0) {
  const insDis = db.prepare(`
    INSERT INTO disease_surveillance (outbreak_code, disease_name, district, risk_level, confirmed_cases, mortality_count, quarantine_zone_active, ring_vaccination_target, ring_vaccination_completed, last_reported_date)
    VALUES (?,?,?,?,?,?,?,?,?,?)
  `);
  const outbreaks = [
    ["OUT-2026-WB-01", "Canine Parvovirus", "Kolkata South & Behala", "HIGH", 28, 4, 1, 500, 340, "2026-11-16"],
    ["OUT-2026-WB-02", "Foot and Mouth Disease (FMD)", "North 24 Parganas (Basirhat Border)", "CRITICAL", 64, 2, 1, 5000, 3850, "2026-11-15"],
    ["OUT-2026-WB-03", "Rabies (Canine Hydrophobia Cluster)", "Howrah Municipal Area", "HIGH", 7, 7, 1, 1200, 980, "2026-11-14"],
    ["OUT-2026-WB-04", "Lumpy Skin Disease (LSD)", "Nadia (Ranaghat Sub-division)", "MEDIUM", 19, 0, 1, 2000, 1620, "2026-11-13"],
    ["OUT-2026-WB-05", "Anthrax (Bovine Soil Spore Alert)", "Murshidabad (Kandi Block)", "CONTAINED", 3, 3, 0, 1500, 1500, "2026-11-08"],
  ];
  const txDis = db.transaction(() => {
    for (const o of outbreaks) insDis.run(...o);
  });
  txDis();
  console.log("Seeded disease_surveillance");
}

if (count("pca_enforcement") === 0) {
  const insPca = db.prepare(`
    INSERT INTO pca_enforcement (case_file_number, incident_id, district, violation_clause, accused_party, investigating_officer, police_station, fir_number, animals_seized_count, custody_facility_id, prosecution_status, hearing_date)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
  `);
  const pcaCases = [
    ["PCA-WB-2026-0812", 4, "Kolkata Central", "Section 11(1)(d) & Order 1978 - Illegal Overcrowded Livestock Transit", "Commercial Meat Transporter", "Inspector R. K. Banerjee (SPCA)", "Tangra Police Station", "FIR-104/2026", 14, 2, "Charge-sheet Filed", "2026-11-28"],
    ["PCA-WB-2026-0799", null, "North 24 Parganas", "Section 11(1)(a) PCA Act 1960 - Cruelty & Beating of Working Bullock", "Cart Operator K. Mondal", "Officer A. Sengupta (Animal Husbandry)", "New Barrackpore PS", "FIR-89/2026", 2, 2, "Seized in Gaushala", "2026-12-05"],
  ];
  const txPca = db.transaction(() => {
    for (const p of pcaCases) insPca.run(...p);
  });
  txPca();
  console.log("Seeded pca_enforcement");
}

if (count("municipal_statistics") === 0) {
  const insStats = db.prepare(`
    INSERT INTO municipal_statistics (district, month_year, total_incidents_logged, total_rescues_completed, avg_response_minutes, sterilization_abc_count, anti_rabies_vaccinations, active_mvd_units)
    VALUES (?,?,?,?,?,?,?,?)
  `);
  const stats = [
    ["Kolkata Municipal Corporation", "2026-11", 1420, 1284, 18.4, 480, 2150, 12],
    ["Bidhannagar Municipal Corporation", "2026-11", 390, 355, 16.2, 140, 890, 4],
    ["Howrah Municipal Corporation", "2026-11", 720, 640, 21.5, 210, 1120, 6],
  ];
  const txStats = db.transaction(() => {
    for (const s of stats) insStats.run(...s);
  });
  txStats();
  console.log("Seeded municipal_statistics");
}

// 11. Citizen Livestock Health Logs
if (count("citizen_livestock_health_logs") === 0) {
  const insLog = db.prepare(`
    INSERT INTO citizen_livestock_health_logs (user_id, animal_tag, species, breed, age, symptoms, milk_yield_liters, temperature_f, deworming_date, vaccination_status, client_platform)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)
  `);
  const logs = [
    [1, "WB-TAG-90412", "Bovine (Dairy Cow)", "Gir Desi", "3.5 yrs", "Healthy, regular cud chewing, mild decrease in morning feed intake", 14.5, 101.4, "2026-09-15", "Up-to-date (FMD & Anthrax vaccinated)", "mobile"],
    [1, "WB-TAG-90415", "Bovine (Heifer)", "Red Sindhi Cross", "1.5 yrs", "Clear nasal discharge, energetic, dewormed 2 weeks prior", 0.0, 101.6, "2026-10-28", "Up-to-date", "mobile"],
    [1, "WB-TAG-77102", "Caprine (Goat)", "Black Bengal", "2 yrs", "Normal rumination, active grazing", 1.8, 102.2, "2026-08-10", "PPR Vaccinated", "desktop"],
  ];
  const txLog = db.transaction(() => {
    for (const l of logs) insLog.run(...l);
  });
  txLog();
  console.log("Seeded citizen_livestock_health_logs");
}

// 12. Ledger (Audit trail linked to incidents)
if (count("ledger") === 0) {
  const ins = db.prepare(`
    INSERT INTO ledger (report_number, incident_id, rescue_id, rescue_op, species, location, outcome, disposition, verified_by_officer)
    VALUES (?,?,?,?,?,?,?,?,?)
  `);
  const ledger = [
    ["REP-2026-0941", 4, 4, "RO-00475", "Caprine (Goat)", "Rajarhat Main Rd", "Superficial laceration cleansed & dressed; returned to verified guardian", "Closed", "Dr. Amitava Roy"],
    ["REP-2026-0940", 1, 1, "RO-00470", "Canine (Stray Indie)", "Maniktala Crossing", "Fractured right carpals set in fiberglass cast; admitted to ward 4", "Hospitalized", "Dr. Suniti Sen"],
    ["REP-2026-0938", 5, null, "RO-00468", "Avian (Black Kite)", "Sector V Tech Zone", "Nylon manja thread disentangled; electrolytes administered; transferred to aviary", "Sheltered", "Priya Mondal"],
  ];
  const tx = db.transaction(() => {
    for (const row of ledger) ins.run(...row);
  });
  tx();
  console.log("Seeded ledger");
}

// 13. Advisories
if (count("advisories") === 0) {
  const ins = db.prepare(`
    INSERT INTO advisories (title, message, category, severity, target_audience, created_by)
    VALUES (?,?,?,?,?,?)
  `);
  ins.run(
    "District Canine Parvovirus Cluster Alert",
    "Enhanced barrier nursing and strict bio-security protocols mandated across Ward 122 & Behala polyclinics following acute cluster detection. Free vaccination staging active at Borough XIV center.",
    "Disease Alert",
    "Critical",
    "All",
    4
  );
  ins.run(
    "Winter Livestock Shelter & Hypothermia Prevention Protocol",
    "Farmers and Gaushalas are directed to insulate cattle sheds against cold drafts and maintain warm dry bedding for calves and neonates under PCA advisory guidelines.",
    "Statutory Advisory",
    "Warning",
    "Farmers",
    4
  );
  console.log("Seeded advisories");
}

// 14. Audit Logs & Device Sessions (Separation Demonstration)
if (count("audit_logs") === 0) {
  const insAudit = db.prepare(`
    INSERT INTO audit_logs (user_id, actor_name, action, entity_type, entity_id, platform, ip_address, details)
    VALUES (?,?,?,?,?,?,?,?)
  `);
  insAudit.run(1, "Demo Farmer", "SUBMIT_REPORT", "incident", "PS-2026-01495", "mobile", "103.21.144.12", "Citizen submitted stray emergency report via mobile phone interface with captured GPS coordinates.");
  insAudit.run(2, "Dr. Amitava Roy", "CLINICAL_TRIAGE", "vet_patient", "VP-2026-0891", "desktop", "127.0.0.1", "BVSc Vet admitted bovine trauma case to Large Animal Bay #01 via desktop surgical dashboard.");
  insAudit.run(3, "Arjun Mukherjee", "DISPATCH_FLEET", "fleet", "AMB-03", "mobile", "103.21.144.45", "Ambulance AMB-03 dispatched with Trauma Kit Alpha to Shyambazar 5-Point via mobile dispatch.");
  insAudit.run(4, "Dr. S. Bhattacharya", "ISSUE_ADVISORY", "advisory", "ADV-2026-001", "desktop", "127.0.0.1", "State director issued Parvovirus cluster alert broadcast to all district dashboards.");
  console.log("Seeded audit_logs with mobile/desktop platform tracking");
}

// 15. Content documents (Google Drive backed)
const { seedDefaults } = require("./drive/content");
const contentCreated = seedDefaults();
if (contentCreated) console.log(`Seeded ${contentCreated} content documents`);

// 16. Separated Page Containers (Landing, Citizen, Veterinary, NGO, Government)
const seedAllPageContainers = require("./seed_containers");
seedAllPageContainers();

console.log("All schemas, relational tables, indexes, and seed datasets are 100% complete and synchronized!");
