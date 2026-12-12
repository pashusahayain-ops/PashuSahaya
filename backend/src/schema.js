const db = require("./db");

/**
 * Safely adds a column to an existing table if it does not already exist.
 * In SQLite ALTER TABLE, avoid dynamic date functions in DEFAULT.
 */
function ensureColumn(table, column, definition) {
  try {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    if (!cols.some((c) => c.name.toLowerCase() === column.toLowerCase())) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  } catch (err) {
    console.warn(`[schema migration] Warning adding ${column} to ${table}:`, err.message);
  }
}

function initSchema() {
  // Enforce WAL mode and foreign key constraints
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  /* =========================================================================
   * 1. USERS & DEVICE SESSIONS & SECURITY AUDIT
   * ========================================================================= */
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('CITIZEN', 'NGO', 'VETERINARY', 'GOVERNMENT', 'Citizen', 'Rescue Org', 'BVSc Vet', 'Authority')),
      name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      organization TEXT,
      badge_number TEXT,
      status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Suspended', 'Pending Verification')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS device_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL,
      platform TEXT NOT NULL CHECK (platform IN ('mobile', 'desktop')),
      device_info TEXT,
      ip_address TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      last_active_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      platform TEXT NOT NULL DEFAULT 'desktop' CHECK (platform IN ('mobile', 'desktop')),
      ip_address TEXT,
      details TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );
  `);

  ensureColumn("users", "email", "TEXT");
  ensureColumn("users", "phone", "TEXT");
  ensureColumn("users", "organization", "TEXT");
  ensureColumn("users", "badge_number", "TEXT");
  ensureColumn("users", "status", "TEXT NOT NULL DEFAULT 'Active'");
  ensureColumn("users", "updated_at", "TEXT");

  /* =========================================================================
   * 2. VETERINARY FACILITIES & SHELTERS
   * ========================================================================= */
  db.exec(`
    CREATE TABLE IF NOT EXISTS vets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uid TEXT UNIQUE,
      name TEXT NOT NULL,
      facility_type TEXT NOT NULL DEFAULT 'Polyclinic',
      address TEXT,
      lat REAL,
      lng REAL,
      distance TEXT,
      beds TEXT,
      doctor TEXT,
      phone TEXT,
      status TEXT NOT NULL DEFAULT 'Open',
      surgeon_count INTEGER DEFAULT 2,
      technician_count INTEGER DEFAULT 4,
      icu_capacity INTEGER DEFAULT 6,
      icu_occupied INTEGER DEFAULT 0,
      operating_theatre_available INTEGER DEFAULT 1,
      diagnostic_capabilities TEXT,
      operating_hours TEXT DEFAULT '24x7 Emergency Active',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS shelters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      shelter_type TEXT NOT NULL DEFAULT 'Shelter',
      address TEXT,
      lat REAL,
      lng REAL,
      capacity TEXT,
      total_capacity INTEGER DEFAULT 100,
      occupied_slots INTEGER DEFAULT 0,
      pct INTEGER DEFAULT 0,
      slots TEXT,
      quarantine_capacity INTEGER DEFAULT 10,
      quarantine_occupied INTEGER DEFAULT 0,
      doctor_in_charge TEXT,
      phone TEXT,
      status TEXT NOT NULL DEFAULT 'Operational',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  ensureColumn("vets", "uid", "TEXT");
  ensureColumn("vets", "facility_type", "TEXT NOT NULL DEFAULT 'Polyclinic'");
  ensureColumn("vets", "address", "TEXT");
  ensureColumn("vets", "lat", "REAL");
  ensureColumn("vets", "lng", "REAL");
  ensureColumn("vets", "surgeon_count", "INTEGER DEFAULT 2");
  ensureColumn("vets", "technician_count", "INTEGER DEFAULT 4");
  ensureColumn("vets", "icu_capacity", "INTEGER DEFAULT 6");
  ensureColumn("vets", "icu_occupied", "INTEGER DEFAULT 0");
  ensureColumn("vets", "operating_theatre_available", "INTEGER DEFAULT 1");
  ensureColumn("vets", "diagnostic_capabilities", "TEXT");
  ensureColumn("vets", "operating_hours", "TEXT DEFAULT '24x7 Emergency Active'");
  ensureColumn("vets", "created_at", "TEXT");
  ensureColumn("vets", "updated_at", "TEXT");

  ensureColumn("shelters", "shelter_type", "TEXT NOT NULL DEFAULT 'Shelter'");
  ensureColumn("shelters", "address", "TEXT");
  ensureColumn("shelters", "lat", "REAL");
  ensureColumn("shelters", "lng", "REAL");
  ensureColumn("shelters", "total_capacity", "INTEGER DEFAULT 100");
  ensureColumn("shelters", "occupied_slots", "INTEGER DEFAULT 0");
  ensureColumn("shelters", "quarantine_capacity", "INTEGER DEFAULT 10");
  ensureColumn("shelters", "quarantine_occupied", "INTEGER DEFAULT 0");
  ensureColumn("shelters", "doctor_in_charge", "TEXT");
  ensureColumn("shelters", "status", "TEXT NOT NULL DEFAULT 'Operational'");
  ensureColumn("shelters", "created_at", "TEXT");
  ensureColumn("shelters", "updated_at", "TEXT");

  /* =========================================================================
   * 3. RESCUE TEAMS & AMBULANCE FLEET
   * ========================================================================= */
  db.exec(`
    CREATE TABLE IF NOT EXISTS fleet (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vehicle_id TEXT UNIQUE NOT NULL,
      type TEXT NOT NULL,
      plate_number TEXT,
      location TEXT,
      driver TEXT,
      driver_id INTEGER,
      driver_phone TEXT,
      kit TEXT,
      fuel_pct INTEGER DEFAULT 100,
      battery_pct INTEGER DEFAULT 100,
      lat REAL,
      lng REAL,
      status TEXT NOT NULL DEFAULT 'Ready' CHECK (status IN ('Ready', 'En Route', 'At Location', 'In Transit', 'On Mission', 'Maintenance', 'Offline')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (driver_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS teams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      role TEXT,
      phone TEXT,
      area TEXT,
      status TEXT NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'En Route', 'At Location', 'Busy', 'Off-duty')),
      vehicle TEXT,
      assigned_vehicle_id INTEGER,
      lat TEXT,
      lng TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (assigned_vehicle_id) REFERENCES fleet(id) ON DELETE SET NULL
    );
  `);

  ensureColumn("fleet", "plate_number", "TEXT");
  ensureColumn("fleet", "driver_id", "INTEGER");
  ensureColumn("fleet", "driver_phone", "TEXT");
  ensureColumn("fleet", "fuel_pct", "INTEGER DEFAULT 100");
  ensureColumn("fleet", "battery_pct", "INTEGER DEFAULT 100");
  ensureColumn("fleet", "lat", "REAL");
  ensureColumn("fleet", "lng", "REAL");
  ensureColumn("fleet", "created_at", "TEXT");

  ensureColumn("teams", "phone", "TEXT");
  ensureColumn("teams", "assigned_vehicle_id", "INTEGER");
  ensureColumn("teams", "created_at", "TEXT");

  /* =========================================================================
   * 4. INCIDENTS (CITIZEN REPORTS & FIELD DISPATCH QUEUE)
   * ========================================================================= */
  db.exec(`
    CREATE TABLE IF NOT EXISTS incidents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      case_number TEXT UNIQUE NOT NULL,
      user_id INTEGER,
      priority TEXT NOT NULL DEFAULT 'Medium',
      species TEXT NOT NULL,
      species_type TEXT,
      location TEXT NOT NULL,
      landmark TEXT,
      pin_code TEXT,
      geo TEXT,
      lat REAL,
      lng REAL,
      description TEXT,
      assigned TEXT,
      assigned_team_id INTEGER,
      assigned_vehicle_id INTEGER,
      eta TEXT,
      eta_minutes INTEGER,
      status TEXT NOT NULL DEFAULT 'New',
      hospital TEXT,
      target_vet_id INTEGER,
      shelter_stall TEXT,
      target_shelter_id INTEGER,
      reporter TEXT,
      reporter_phone TEXT,
      client_platform TEXT NOT NULL DEFAULT 'desktop' CHECK (client_platform IN ('mobile', 'desktop')),
      photo_url TEXT,
      stage INTEGER DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (assigned_team_id) REFERENCES teams(id) ON DELETE SET NULL,
      FOREIGN KEY (assigned_vehicle_id) REFERENCES fleet(id) ON DELETE SET NULL,
      FOREIGN KEY (target_vet_id) REFERENCES vets(id) ON DELETE SET NULL,
      FOREIGN KEY (target_shelter_id) REFERENCES shelters(id) ON DELETE SET NULL
    );
  `);

  ensureColumn("incidents", "user_id", "INTEGER");
  ensureColumn("incidents", "landmark", "TEXT");
  ensureColumn("incidents", "pin_code", "TEXT");
  ensureColumn("incidents", "assigned_team_id", "INTEGER");
  ensureColumn("incidents", "assigned_vehicle_id", "INTEGER");
  ensureColumn("incidents", "eta_minutes", "INTEGER");
  ensureColumn("incidents", "target_vet_id", "INTEGER");
  ensureColumn("incidents", "target_shelter_id", "INTEGER");
  ensureColumn("incidents", "reporter_phone", "TEXT");
  ensureColumn("incidents", "client_platform", "TEXT NOT NULL DEFAULT 'desktop'");
  ensureColumn("incidents", "photo_url", "TEXT");

  /* =========================================================================
   * 5. RESCUES (FIELD MISSIONS) & CASE LEDGER
   * ========================================================================= */
  db.exec(`
    CREATE TABLE IF NOT EXISTS rescues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rescue_number TEXT UNIQUE NOT NULL,
      incident_id INTEGER,
      team_id INTEGER,
      vehicle_id INTEGER,
      species TEXT NOT NULL,
      location TEXT NOT NULL,
      stage TEXT DEFAULT 'Dispatch Initiated',
      status TEXT NOT NULL DEFAULT 'In Progress',
      elapsed TEXT,
      linked_case TEXT,
      dispatch_time TEXT NOT NULL DEFAULT (datetime('now')),
      arrival_time TEXT,
      completion_time TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
      FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE SET NULL,
      FOREIGN KEY (vehicle_id) REFERENCES fleet(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_number TEXT UNIQUE NOT NULL,
      incident_id INTEGER,
      rescue_id INTEGER,
      rescue_op TEXT,
      species TEXT NOT NULL,
      location TEXT NOT NULL,
      outcome TEXT,
      disposition TEXT NOT NULL DEFAULT 'Closed',
      verified_by_officer TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE SET NULL,
      FOREIGN KEY (rescue_id) REFERENCES rescues(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS shelter_intake_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      intake_number TEXT UNIQUE NOT NULL,
      shelter_id INTEGER NOT NULL,
      incident_id INTEGER,
      rescue_id INTEGER,
      animal_species TEXT NOT NULL,
      stall_identifier TEXT NOT NULL,
      health_status_on_intake TEXT NOT NULL,
      intake_date TEXT NOT NULL DEFAULT (datetime('now')),
      exit_date TEXT,
      disposition TEXT DEFAULT 'In Care' CHECK (disposition IN ('In Care', 'Quarantined', 'Adopted', 'Reunited', 'Transferred to Vet ICU', 'Deceased')),
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (shelter_id) REFERENCES shelters(id) ON DELETE CASCADE,
      FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE SET NULL,
      FOREIGN KEY (rescue_id) REFERENCES rescues(id) ON DELETE SET NULL
    );
  `);

  ensureColumn("rescues", "incident_id", "INTEGER");
  ensureColumn("rescues", "team_id", "INTEGER");
  ensureColumn("rescues", "vehicle_id", "INTEGER");
  ensureColumn("rescues", "dispatch_time", "TEXT");
  ensureColumn("rescues", "arrival_time", "TEXT");
  ensureColumn("rescues", "completion_time", "TEXT");

  ensureColumn("ledger", "incident_id", "INTEGER");
  ensureColumn("ledger", "rescue_id", "INTEGER");
  ensureColumn("ledger", "verified_by_officer", "TEXT");

  /* =========================================================================
   * 6. VETERINARY CLINICAL REGISTRY & PRESCRIPTIONS & QUARANTINE
   * ========================================================================= */
  db.exec(`
    CREATE TABLE IF NOT EXISTS vet_patients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_uid TEXT UNIQUE NOT NULL,
      vet_facility_id INTEGER NOT NULL,
      incident_id INTEGER,
      species TEXT NOT NULL,
      breed TEXT,
      gender TEXT,
      estimated_age TEXT,
      weight_kg REAL,
      triage_level TEXT NOT NULL DEFAULT 'Priority II (Urgent/Surgery)' CHECK (triage_level IN ('Priority I (Immediate Trauma/Bleed)', 'Priority II (Urgent/Surgery)', 'Priority III (Sub-acute/Medical)', 'Priority IV (Stable/Observation)')),
      temperature_c REAL,
      heart_rate_bpm INTEGER,
      respiratory_rate INTEGER,
      mucosal_color TEXT,
      clinical_diagnosis TEXT NOT NULL,
      prognosis TEXT,
      current_ward_bed TEXT,
      admitted_at TEXT NOT NULL DEFAULT (datetime('now')),
      discharged_at TEXT,
      attending_vet_id INTEGER,
      attending_vet_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (vet_facility_id) REFERENCES vets(id) ON DELETE CASCADE,
      FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE SET NULL,
      FOREIGN KEY (attending_vet_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS vet_prescriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      prescription_uid TEXT UNIQUE NOT NULL,
      patient_id INTEGER NOT NULL,
      vet_id INTEGER NOT NULL,
      prescribed_by TEXT NOT NULL,
      drug_name TEXT NOT NULL,
      dosage TEXT NOT NULL,
      route TEXT NOT NULL CHECK (route IN ('IV', 'IM', 'SC', 'Oral', 'Topical', 'Inhalation')),
      frequency TEXT NOT NULL,
      duration_days INTEGER DEFAULT 5,
      administered_dose_count INTEGER DEFAULT 0,
      batch_number TEXT,
      special_instructions TEXT,
      vet_digital_signature TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES vet_patients(id) ON DELETE CASCADE,
      FOREIGN KEY (vet_id) REFERENCES vets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS quarantine_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quarantine_uid TEXT UNIQUE NOT NULL,
      patient_id INTEGER NOT NULL,
      vet_facility_id INTEGER NOT NULL,
      quarantine_reason TEXT NOT NULL CHECK (quarantine_reason IN ('Suspected Rabies Observation', 'Canine Parvovirus Protocol', 'Canine Distemper', 'Post-Op Surgical Trauma', 'FMD Livestock Isolation', 'Glanders/Equine')),
      stall_bed_id TEXT NOT NULL,
      days_quarantined INTEGER DEFAULT 1,
      max_quarantine_days INTEGER DEFAULT 14,
      daily_vitals_summary TEXT,
      quarantine_status TEXT NOT NULL DEFAULT 'Active' CHECK (quarantine_status IN ('Active', 'Observation Completed', 'Cleared', 'Failed / Deceased')),
      cleared_by_vet_name TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES vet_patients(id) ON DELETE CASCADE,
      FOREIGN KEY (vet_facility_id) REFERENCES vets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ot_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_uid TEXT UNIQUE NOT NULL,
      patient_id INTEGER NOT NULL,
      vet_facility_id INTEGER NOT NULL,
      procedure_name TEXT NOT NULL,
      ot_room TEXT NOT NULL,
      lead_surgeon TEXT NOT NULL,
      anesthetist TEXT,
      scheduled_start_time TEXT NOT NULL,
      actual_end_time TEXT,
      status TEXT NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Scheduled', 'In Prep', 'Under Anesthesia', 'In Surgery', 'Post-Op Recovery', 'Completed', 'Cancelled')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES vet_patients(id) ON DELETE CASCADE,
      FOREIGN KEY (vet_facility_id) REFERENCES vets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS drug_inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vet_facility_id INTEGER NOT NULL,
      item_name TEXT NOT NULL,
      category TEXT NOT NULL,
      stock_quantity INTEGER NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'vials',
      min_threshold INTEGER DEFAULT 10,
      batch_number TEXT,
      cold_chain_temp_c REAL DEFAULT 4.0,
      expiry_date TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (vet_facility_id) REFERENCES vets(id) ON DELETE CASCADE
    );
  `);

  /* =========================================================================
   * 7. CITIZEN LIVESTOCK HEALTH LOGS & ADVISORIES
   * ========================================================================= */
  db.exec(`
    CREATE TABLE IF NOT EXISTS citizen_livestock_health_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      animal_tag TEXT NOT NULL,
      species TEXT NOT NULL,
      breed TEXT,
      age TEXT,
      symptoms TEXT NOT NULL,
      milk_yield_liters REAL,
      temperature_f REAL,
      deworming_date TEXT,
      vaccination_status TEXT,
      client_platform TEXT NOT NULL DEFAULT 'mobile' CHECK (client_platform IN ('mobile', 'desktop')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS advisories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      severity TEXT NOT NULL DEFAULT 'Info' CHECK (severity IN ('Critical', 'Warning', 'Info', 'Routine')),
      target_audience TEXT DEFAULT 'All',
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );
  `);

  ensureColumn("advisories", "category", "TEXT NOT NULL DEFAULT 'General'");
  ensureColumn("advisories", "severity", "TEXT NOT NULL DEFAULT 'Info'");
  ensureColumn("advisories", "target_audience", "TEXT DEFAULT 'All'");

  /* =========================================================================
   * 8. GOVERNMENT STATUTORY ENFORCEMENT & DISEASE SURVEILLANCE
   * ========================================================================= */
  db.exec(`
    CREATE TABLE IF NOT EXISTS disease_surveillance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      outbreak_code TEXT UNIQUE NOT NULL,
      disease_name TEXT NOT NULL,
      district TEXT NOT NULL,
      risk_level TEXT NOT NULL CHECK (risk_level IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'CONTAINED')),
      confirmed_cases INTEGER DEFAULT 0,
      mortality_count INTEGER DEFAULT 0,
      quarantine_zone_active INTEGER DEFAULT 1,
      ring_vaccination_target INTEGER DEFAULT 1000,
      ring_vaccination_completed INTEGER DEFAULT 0,
      last_reported_date TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pca_enforcement (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      case_file_number TEXT UNIQUE NOT NULL,
      incident_id INTEGER,
      district TEXT NOT NULL,
      violation_clause TEXT NOT NULL,
      accused_party TEXT NOT NULL,
      investigating_officer TEXT NOT NULL,
      police_station TEXT,
      fir_number TEXT,
      animals_seized_count INTEGER DEFAULT 0,
      custody_facility_id INTEGER,
      prosecution_status TEXT NOT NULL DEFAULT 'Investigation Active' CHECK (prosecution_status IN ('Investigation Active', 'Charge-sheet Filed', 'Seized in Gaushala', 'Compounded with Fine', 'Convicted', 'Disposed')),
      hearing_date TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE SET NULL,
      FOREIGN KEY (custody_facility_id) REFERENCES shelters(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS municipal_statistics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      district TEXT NOT NULL,
      month_year TEXT NOT NULL,
      total_incidents_logged INTEGER DEFAULT 0,
      total_rescues_completed INTEGER DEFAULT 0,
      avg_response_minutes REAL DEFAULT 0,
      sterilization_abc_count INTEGER DEFAULT 0,
      anti_rabies_vaccinations INTEGER DEFAULT 0,
      active_mvd_units INTEGER DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(district, month_year)
    );
  `);

  /* =========================================================================
   * 9. FLOATING AI ASSISTANT CONVERSATION TELEMETRY (ANAYA & ARJUN)
   * ========================================================================= */
  db.exec(`
    CREATE TABLE IF NOT EXISTS ai_chat_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT UNIQUE NOT NULL,
      persona TEXT NOT NULL CHECK (persona IN ('Anaya', 'Arjun')),
      client_platform TEXT NOT NULL DEFAULT 'desktop' CHECK (client_platform IN ('mobile', 'desktop')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      sender TEXT NOT NULL CHECK (sender IN ('user', 'assistant')),
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (session_id) REFERENCES ai_chat_sessions(session_id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_ai_chat_messages_session ON ai_chat_messages(session_id);

    -- AI Photo Symptom Analyses (Arjun Visual Triage & First Aid)
    CREATE TABLE IF NOT EXISTS ai_symptom_analyses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      analysis_uid TEXT UNIQUE NOT NULL,
      session_id TEXT,
      persona TEXT NOT NULL DEFAULT 'Arjun' CHECK (persona IN ('Anaya', 'Arjun')),
      model_name TEXT NOT NULL DEFAULT 'Arjun_Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf',
      species TEXT NOT NULL DEFAULT 'Canine',
      symptoms_described TEXT,
      photo_url TEXT,
      photo_name TEXT,
      detected_conditions TEXT,
      urgency_level TEXT DEFAULT 'Priority II (Urgent)',
      first_aid_protocol TEXT,
      clinical_guidance TEXT,
      confidence_score REAL DEFAULT 0.94,
      client_platform TEXT NOT NULL DEFAULT 'desktop' CHECK (client_platform IN ('mobile', 'desktop')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- AI Medical File Reader Analyses (local OCR / PDF / TXT / DICOM evidence)
    CREATE TABLE IF NOT EXISTS ai_file_analyses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      analysis_uid TEXT UNIQUE NOT NULL,
      session_id TEXT,
      persona TEXT NOT NULL DEFAULT 'Anaya' CHECK (persona IN ('Anaya', 'Arjun')),
      species TEXT NOT NULL DEFAULT 'Not specified',
      urgency_level TEXT,
      decision_route TEXT,
      file_count INTEGER DEFAULT 0,
      file_names TEXT,
      report_markdown TEXT,
      client_platform TEXT NOT NULL DEFAULT 'desktop' CHECK (client_platform IN ('mobile', 'desktop')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- AI Chat Google Drive Synced Records (Time/Date based Cloud Storage)
    CREATE TABLE IF NOT EXISTS ai_chat_drive_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      persona TEXT NOT NULL,
      date_folder TEXT NOT NULL,
      file_name TEXT NOT NULL,
      drive_file_id TEXT,
      web_view_link TEXT,
      local_path TEXT,
      file_size INTEGER DEFAULT 0,
      message_count INTEGER DEFAULT 0,
      synced_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_ai_drive_session ON ai_chat_drive_records(session_id);
    CREATE INDEX IF NOT EXISTS idx_ai_drive_date ON ai_chat_drive_records(date_folder);
  `);

  /* =========================================================================
   * 10. GOOGLE DRIVE BACKEND & PER-CLIENT CONTENT SEPARATION
   * ========================================================================= */
  db.exec(`
    CREATE TABLE IF NOT EXISTS drive_folders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      path TEXT UNIQUE NOT NULL,
      drive_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS drive_files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      drive_id TEXT UNIQUE,
      folder_path TEXT NOT NULL,
      name TEXT NOT NULL,
      mime_type TEXT,
      size INTEGER DEFAULT 0,
      md5 TEXT,
      web_view_link TEXT,
      source TEXT NOT NULL DEFAULT 'local',
      local_path TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(folder_path, name)
    );

    CREATE TABLE IF NOT EXISTS content_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scope TEXT NOT NULL,
      client TEXT NOT NULL CHECK (client IN ('mobile', 'desktop')),
      section TEXT NOT NULL,
      title TEXT,
      body TEXT NOT NULL,
      drive_file_id TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(scope, client, section)
    );

    CREATE TABLE IF NOT EXISTS storage_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT NOT NULL,
      detail TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    /* =========================================================================
     * 11. PAGE CONTAINERS & CONTENT (SEPARATED TABLES FOR EVERY PAGE & COMPONENT)
     * ========================================================================= */
    CREATE TABLE IF NOT EXISTS page_containers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      page_name TEXT NOT NULL CHECK (page_name IN ('landing', 'citizen', 'veterinary', 'ngo', 'government')),
      client_platform TEXT NOT NULL CHECK (client_platform IN ('mobile', 'desktop', 'all')),
      container_slug TEXT NOT NULL,
      container_title TEXT NOT NULL,
      container_type TEXT NOT NULL,
      display_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      headline TEXT,
      subheading TEXT,
      badge_text TEXT,
      content_json TEXT NOT NULL,
      action_buttons_json TEXT,
      telemetry_metrics_json TEXT,
      metadata_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(page_name, client_platform, container_slug)
    );

    CREATE TABLE IF NOT EXISTS landing_page_containers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_platform TEXT NOT NULL CHECK (client_platform IN ('mobile', 'desktop', 'all')),
      container_slug TEXT NOT NULL,
      container_title TEXT NOT NULL,
      container_type TEXT NOT NULL,
      display_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      headline TEXT,
      subheading TEXT,
      badge_text TEXT,
      content_json TEXT NOT NULL,
      action_buttons_json TEXT,
      metadata_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(client_platform, container_slug)
    );

    CREATE TABLE IF NOT EXISTS citizen_page_containers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_platform TEXT NOT NULL CHECK (client_platform IN ('mobile', 'desktop', 'all')),
      container_slug TEXT NOT NULL,
      container_title TEXT NOT NULL,
      container_type TEXT NOT NULL,
      display_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      headline TEXT,
      subheading TEXT,
      badge_text TEXT,
      content_json TEXT NOT NULL,
      action_buttons_json TEXT,
      metadata_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(client_platform, container_slug)
    );

    CREATE TABLE IF NOT EXISTS veterinary_page_containers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_platform TEXT NOT NULL CHECK (client_platform IN ('mobile', 'desktop', 'all')),
      container_slug TEXT NOT NULL,
      container_title TEXT NOT NULL,
      container_type TEXT NOT NULL,
      display_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      headline TEXT,
      subheading TEXT,
      badge_text TEXT,
      content_json TEXT NOT NULL,
      action_buttons_json TEXT,
      metadata_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(client_platform, container_slug)
    );

    CREATE TABLE IF NOT EXISTS ngo_page_containers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_platform TEXT NOT NULL CHECK (client_platform IN ('mobile', 'desktop', 'all')),
      container_slug TEXT NOT NULL,
      container_title TEXT NOT NULL,
      container_type TEXT NOT NULL,
      display_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      headline TEXT,
      subheading TEXT,
      badge_text TEXT,
      content_json TEXT NOT NULL,
      action_buttons_json TEXT,
      metadata_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(client_platform, container_slug)
    );

    CREATE TABLE IF NOT EXISTS government_page_containers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_platform TEXT NOT NULL CHECK (client_platform IN ('mobile', 'desktop', 'all')),
      container_slug TEXT NOT NULL,
      container_title TEXT NOT NULL,
      container_type TEXT NOT NULL,
      display_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      headline TEXT,
      subheading TEXT,
      badge_text TEXT,
      content_json TEXT NOT NULL,
      action_buttons_json TEXT,
      metadata_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(client_platform, container_slug)
    );

    /* =========================================================================
     * 12. AUTOMATED EMAIL DISPATCH TELEMETRY & LOGS (Pashusahaya.in@gmail.com)
     * ========================================================================= */
    CREATE TABLE IF NOT EXISTS email_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender TEXT NOT NULL DEFAULT 'Pashusahaya.in@gmail.com',
      recipient TEXT NOT NULL,
      subject TEXT NOT NULL,
      template_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'failed', 'simulated')),
      error_message TEXT,
      reference_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  /* =========================================================================
   * 13. HIGH PERFORMANCE INDEXES FOR RELATIONAL FETCHING & PLATFORM FILTERING
   * ========================================================================= */
  db.exec(`
    -- Users & Sessions
    CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
    CREATE INDEX IF NOT EXISTS idx_device_sessions_user ON device_sessions(user_id, platform);
    CREATE INDEX IF NOT EXISTS idx_device_sessions_token ON device_sessions(token_hash);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_user_platform ON audit_logs(user_id, platform);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action, entity_type);

    -- Incidents (linking citizen, team, vehicle, vet, shelter, platform)
    CREATE INDEX IF NOT EXISTS idx_incidents_case_number ON incidents(case_number);
    CREATE INDEX IF NOT EXISTS idx_incidents_user ON incidents(user_id);
    CREATE INDEX IF NOT EXISTS idx_incidents_assigned_team ON incidents(assigned_team_id);
    CREATE INDEX IF NOT EXISTS idx_incidents_assigned_vehicle ON incidents(assigned_vehicle_id);
    CREATE INDEX IF NOT EXISTS idx_incidents_target_vet ON incidents(target_vet_id);
    CREATE INDEX IF NOT EXISTS idx_incidents_target_shelter ON incidents(target_shelter_id);
    CREATE INDEX IF NOT EXISTS idx_incidents_platform ON incidents(client_platform);
    CREATE INDEX IF NOT EXISTS idx_incidents_status_priority ON incidents(status, priority);
    CREATE INDEX IF NOT EXISTS idx_incidents_created ON incidents(created_at);

    -- Rescues & Fleet
    CREATE INDEX IF NOT EXISTS idx_rescues_number ON rescues(rescue_number);
    CREATE INDEX IF NOT EXISTS idx_rescues_incident ON rescues(incident_id);
    CREATE INDEX IF NOT EXISTS idx_rescues_team ON rescues(team_id);
    CREATE INDEX IF NOT EXISTS idx_rescues_vehicle ON rescues(vehicle_id);
    CREATE INDEX IF NOT EXISTS idx_rescues_status ON rescues(status);
    CREATE INDEX IF NOT EXISTS idx_fleet_vehicle_id ON fleet(vehicle_id);
    CREATE INDEX IF NOT EXISTS idx_fleet_status ON fleet(status);
    CREATE INDEX IF NOT EXISTS idx_teams_vehicle ON teams(assigned_vehicle_id);

    -- Veterinary Clinical Relational Indexes
    CREATE INDEX IF NOT EXISTS idx_vets_uid ON vets(uid);
    CREATE INDEX IF NOT EXISTS idx_vets_status ON vets(status);
    CREATE INDEX IF NOT EXISTS idx_vet_patients_uid ON vet_patients(patient_uid);
    CREATE INDEX IF NOT EXISTS idx_vet_patients_vet ON vet_patients(vet_facility_id);
    CREATE INDEX IF NOT EXISTS idx_vet_patients_incident ON vet_patients(incident_id);
    CREATE INDEX IF NOT EXISTS idx_vet_patients_triage ON vet_patients(triage_level);
    CREATE INDEX IF NOT EXISTS idx_prescriptions_patient ON vet_prescriptions(patient_id);
    CREATE INDEX IF NOT EXISTS idx_prescriptions_vet ON vet_prescriptions(vet_id);
    CREATE INDEX IF NOT EXISTS idx_quarantine_patient ON quarantine_records(patient_id);
    CREATE INDEX IF NOT EXISTS idx_quarantine_facility ON quarantine_records(vet_facility_id, quarantine_status);
    CREATE INDEX IF NOT EXISTS idx_ot_schedules_patient ON ot_schedules(patient_id);
    CREATE INDEX IF NOT EXISTS idx_ot_schedules_vet_status ON ot_schedules(vet_facility_id, status);
    CREATE INDEX IF NOT EXISTS idx_drug_inventory_vet ON drug_inventory(vet_facility_id, category);

    -- Shelters & Intake
    CREATE INDEX IF NOT EXISTS idx_shelter_intake_shelter ON shelter_intake_records(shelter_id);
    CREATE INDEX IF NOT EXISTS idx_shelter_intake_incident ON shelter_intake_records(incident_id);
    CREATE INDEX IF NOT EXISTS idx_shelter_intake_rescue ON shelter_intake_records(rescue_id);

    -- Government Surveillance & PCA
    CREATE INDEX IF NOT EXISTS idx_disease_district_risk ON disease_surveillance(district, risk_level);
    CREATE INDEX IF NOT EXISTS idx_pca_district_status ON pca_enforcement(district, prosecution_status);
    CREATE INDEX IF NOT EXISTS idx_muni_stats_district_month ON municipal_statistics(district, month_year);

    -- Ledger & Health Logs & Chat
    CREATE INDEX IF NOT EXISTS idx_ledger_report ON ledger(report_number);
    CREATE INDEX IF NOT EXISTS idx_ledger_incident ON ledger(incident_id);
    CREATE INDEX IF NOT EXISTS idx_ledger_rescue ON ledger(rescue_id);
    CREATE INDEX IF NOT EXISTS idx_livestock_user_platform ON citizen_livestock_health_logs(user_id, client_platform);
    CREATE INDEX IF NOT EXISTS idx_ai_messages_session ON ai_chat_messages(session_id);
    CREATE INDEX IF NOT EXISTS idx_ai_symptom_uid ON ai_symptom_analyses(analysis_uid);
    CREATE INDEX IF NOT EXISTS idx_ai_symptom_session ON ai_symptom_analyses(session_id);
    CREATE INDEX IF NOT EXISTS idx_ai_file_uid ON ai_file_analyses(analysis_uid);
    CREATE INDEX IF NOT EXISTS idx_ai_file_session ON ai_file_analyses(session_id);

    -- Storage
    CREATE INDEX IF NOT EXISTS idx_drive_files_folder ON drive_files(folder_path);
    CREATE INDEX IF NOT EXISTS idx_content_scope_client ON content_items(scope, client);

    -- Page Containers & Components (Separated by page and platform)
    CREATE INDEX IF NOT EXISTS idx_page_containers_page_platform ON page_containers(page_name, client_platform);
    CREATE INDEX IF NOT EXISTS idx_page_containers_slug ON page_containers(container_slug);
    CREATE INDEX IF NOT EXISTS idx_landing_containers_platform ON landing_page_containers(client_platform);
    CREATE INDEX IF NOT EXISTS idx_landing_containers_slug ON landing_page_containers(container_slug);
    CREATE INDEX IF NOT EXISTS idx_citizen_containers_platform ON citizen_page_containers(client_platform);
    CREATE INDEX IF NOT EXISTS idx_citizen_containers_slug ON citizen_page_containers(container_slug);
    CREATE INDEX IF NOT EXISTS idx_vet_containers_platform ON veterinary_page_containers(client_platform);
    CREATE INDEX IF NOT EXISTS idx_vet_containers_slug ON veterinary_page_containers(container_slug);
    CREATE INDEX IF NOT EXISTS idx_ngo_containers_platform ON ngo_page_containers(client_platform);
    CREATE INDEX IF NOT EXISTS idx_ngo_containers_slug ON ngo_page_containers(container_slug);
    CREATE INDEX IF NOT EXISTS idx_govt_containers_platform ON government_page_containers(client_platform);
    CREATE INDEX IF NOT EXISTS idx_govt_containers_slug ON government_page_containers(container_slug);

    -- Automated Email Logs
    CREATE INDEX IF NOT EXISTS idx_email_logs_recipient ON email_logs(recipient);
    CREATE INDEX IF NOT EXISTS idx_email_logs_status ON email_logs(status);
    CREATE INDEX IF NOT EXISTS idx_email_logs_created ON email_logs(created_at);

    -- Secure Email OTP Verifications (5-minute expiration)
    CREATE TABLE IF NOT EXISTS email_otp_verifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      otp_code TEXT NOT NULL,
      role TEXT DEFAULT 'Citizen',
      purpose TEXT DEFAULT 'SIGNUP_VERIFICATION',
      is_verified INTEGER DEFAULT 0,
      attempts INTEGER DEFAULT 0,
      max_attempts INTEGER DEFAULT 5,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_email_otp ON email_otp_verifications(email, otp_code);
    CREATE INDEX IF NOT EXISTS idx_email_otp_expires ON email_otp_verifications(expires_at);

    /* =========================================================================
     * 14. ENTERPRISE RELATIONAL VIEWS (Complex Query Simplification)
     * ========================================================================= */

    DROP VIEW IF EXISTS v_landing_telemetry;
    DROP VIEW IF EXISTS v_comprehensive_case_reports;
    DROP VIEW IF EXISTS v_ngo_operations_board;
    DROP VIEW IF EXISTS v_vet_hospital_dashboard;
    DROP VIEW IF EXISTS v_government_epidemiology_pca;

    -- View 1: Real-time Statewide Telemetry for Landing Page & Public Grid
    CREATE VIEW IF NOT EXISTS v_landing_telemetry AS
    SELECT 
      (SELECT COUNT(*) FROM rescues WHERE status = 'Completed') AS total_rescues_completed,
      (SELECT COUNT(*) FROM incidents WHERE status IN ('New', 'In Progress', 'Assigned', 'Dispatched')) AS active_emergencies,
      (SELECT COUNT(*) FROM incidents WHERE priority IN ('Critical', 'Emergency')) AS critical_cases,
      (SELECT COUNT(*) FROM teams WHERE status = 'Available') AS field_teams_ready,
      (SELECT COUNT(*) FROM fleet WHERE status IN ('Ready', 'En Route', 'At Location', 'In Transit', 'On Mission')) AS active_ambulances,
      (SELECT COUNT(*) FROM vets) AS registered_vets,
      (SELECT COUNT(*) FROM shelters WHERE shelter_type = 'Gaushala' OR name LIKE '%Gaushala%') AS gaushalas_monitored,
      ROUND(
        (SELECT COUNT(*) * 100.0 / MAX((SELECT COUNT(*) FROM rescues), 1) FROM rescues WHERE status = 'Completed'),
        1
      ) AS survival_rate_pct,
      (SELECT COUNT(*) FROM incidents WHERE client_platform = 'mobile') AS mobile_incident_count,
      (SELECT COUNT(*) FROM incidents WHERE client_platform = 'desktop') AS desktop_incident_count;

    -- View 2: Comprehensive Case Reports matching Incidents, Citizens, Teams, Fleet, Vets, Shelters, Rescues, Clinical Patients & Ledger
    CREATE VIEW IF NOT EXISTS v_comprehensive_case_reports AS
    SELECT 
      i.id AS incident_id,
      i.case_number,
      i.priority,
      i.species,
      i.species_type,
      i.location,
      i.landmark,
      i.pin_code,
      i.lat,
      i.lng,
      i.description,
      i.status AS incident_status,
      i.stage AS incident_stage,
      i.client_platform,
      i.reporter,
      i.reporter_phone,
      i.created_at AS incident_reported_at,
      i.updated_at AS incident_updated_at,
      -- Citizen Reporter User
      u.id AS reporter_user_id,
      u.name AS reporter_user_name,
      u.role AS reporter_user_role,
      -- Assigned Emergency Team
      t.id AS team_id,
      t.name AS team_name,
      t.role AS team_role,
      t.phone AS team_phone,
      t.status AS team_status,
      t.area AS team_area,
      -- Assigned Ambulance / Fleet
      f.id AS fleet_id,
      f.vehicle_id AS vehicle_code,
      f.type AS vehicle_type,
      f.driver AS driver_name,
      f.driver_phone,
      f.fuel_pct,
      f.lat AS vehicle_current_lat,
      f.lng AS vehicle_current_lng,
      -- Destination Veterinary Polyclinic
      v.id AS vet_facility_id,
      v.name AS vet_name,
      v.facility_type AS vet_facility_type,
      v.phone AS vet_phone,
      v.address AS vet_address,
      v.operating_hours AS vet_hours,
      -- Destination Shelter / Gaushala
      s.id AS shelter_id,
      s.name AS shelter_name,
      s.shelter_type,
      s.phone AS shelter_phone,
      s.slots AS shelter_slots,
      -- Linked Rescue Mission
      r.id AS rescue_id,
      r.rescue_number,
      r.status AS rescue_status,
      r.stage AS rescue_stage,
      r.elapsed AS rescue_elapsed,
      -- Linked Clinical Patient Admission
      vp.id AS vet_patient_id,
      vp.patient_uid,
      vp.triage_level AS vet_triage_level,
      vp.attending_vet_name,
      vp.clinical_diagnosis,
      vp.prognosis,
      vp.current_ward_bed,
      vp.admitted_at AS vet_admitted_at,
      vp.discharged_at AS vet_discharged_at,
      -- Linked PCA Statutory Enforcement
      pca.id AS pca_id,
      pca.case_file_number AS pca_case_code,
      pca.violation_clause AS pca_act_section,
      pca.prosecution_status AS pca_prosecution_status,
      -- Linked Financial / Activity Ledger
      l.id AS ledger_id,
      l.report_number AS ledger_report_number,
      l.outcome AS ledger_outcome,
      l.disposition AS ledger_disposition
    FROM incidents i
    LEFT JOIN users u ON i.user_id = u.id
    LEFT JOIN teams t ON i.assigned_team_id = t.id
    LEFT JOIN fleet f ON i.assigned_vehicle_id = f.id
    LEFT JOIN vets v ON i.target_vet_id = v.id
    LEFT JOIN shelters s ON i.target_shelter_id = s.id
    LEFT JOIN rescues r ON r.incident_id = i.id
    LEFT JOIN vet_patients vp ON vp.incident_id = i.id
    LEFT JOIN pca_enforcement pca ON pca.incident_id = i.id
    LEFT JOIN ledger l ON l.incident_id = i.id;

    -- View 3: NGO Operations Dispatch Board (Teams, Fleet GPS, Mission Progress)
    CREATE VIEW IF NOT EXISTS v_ngo_operations_board AS
    SELECT 
      t.id AS team_id,
      t.name AS team_name,
      t.role AS team_role,
      t.status AS team_status,
      t.phone AS team_phone,
      t.area AS team_area,
      f.id AS vehicle_id,
      f.vehicle_id AS vehicle_code,
      f.type AS vehicle_type,
      f.driver AS driver_name,
      f.driver_phone,
      f.fuel_pct,
      f.lat AS vehicle_lat,
      f.lng AS vehicle_lng,
      f.status AS vehicle_status,
      r.id AS active_rescue_id,
      r.rescue_number,
      r.status AS rescue_status,
      r.stage AS rescue_stage,
      i.id AS incident_id,
      i.case_number,
      i.priority AS incident_priority,
      i.species AS incident_species,
      i.location AS incident_location,
      i.client_platform AS platform
    FROM teams t
    LEFT JOIN fleet f ON t.assigned_vehicle_id = f.id
    LEFT JOIN rescues r ON r.team_id = t.id AND r.status NOT IN ('Completed', 'Cancelled')
    LEFT JOIN incidents i ON r.incident_id = i.id;

    -- View 4: Veterinary Hospital Clinical Grid (Triage, Surgery, Quarantine)
    CREATE VIEW IF NOT EXISTS v_vet_hospital_dashboard AS
    SELECT 
      vp.id AS patient_id,
      vp.patient_uid,
      vp.species,
      vp.triage_level,
      vp.clinical_diagnosis,
      vp.prognosis,
      vp.attending_vet_name,
      vp.current_ward_bed,
      vp.admitted_at,
      vp.discharged_at,
      v.id AS facility_id,
      v.name AS facility_name,
      v.facility_type,
      v.phone AS facility_phone,
      i.case_number AS originating_case,
      i.location AS rescue_origin_location,
      ot.id AS ot_schedule_id,
      ot.procedure_name,
      ot.scheduled_start_time,
      ot.status AS ot_status,
      qr.id AS quarantine_id,
      qr.quarantine_status,
      qr.stall_bed_id AS quarantine_ward
    FROM vet_patients vp
    LEFT JOIN vets v ON vp.vet_facility_id = v.id
    LEFT JOIN incidents i ON vp.incident_id = i.id
    LEFT JOIN ot_schedules ot ON ot.patient_id = vp.id
    LEFT JOIN quarantine_records qr ON qr.patient_id = vp.id;

    -- View 5: Government Epidemiology & Statutory Compliance View
    CREATE VIEW IF NOT EXISTS v_government_epidemiology_pca AS
    SELECT 
      ds.id AS surveillance_id,
      ds.district,
      ds.disease_name,
      ds.risk_level,
      ds.confirmed_cases,
      ds.mortality_count,
      ds.quarantine_zone_active,
      ds.last_reported_date,
      ms.total_incidents_logged,
      ms.total_rescues_completed,
      ms.sterilization_abc_count,
      ms.anti_rabies_vaccinations,
      pca.case_file_number AS pca_case_code,
      pca.violation_clause AS pca_act_section,
      pca.accused_party AS pca_accused,
      pca.prosecution_status AS pca_prosecution_status
    FROM disease_surveillance ds
    LEFT JOIN municipal_statistics ms ON ds.district = ms.district
    LEFT JOIN pca_enforcement pca ON ds.district = pca.district;

    /* =========================================================================
     * 15. AUTOMATED DATABASE TRIGGERS (Event-Driven Synchronization & Auditing)
     * ========================================================================= */

    -- Trigger 1: Automatically log status and priority transitions into audit_logs
    DROP TRIGGER IF EXISTS trg_incidents_audit_update;
    CREATE TRIGGER IF NOT EXISTS trg_incidents_audit_update
    AFTER UPDATE ON incidents
    FOR EACH ROW
    WHEN OLD.status != NEW.status OR OLD.priority != NEW.priority
    BEGIN
      INSERT INTO audit_logs (
        user_id, actor_name, action, entity_type, entity_id, platform, details, created_at
      )
      VALUES (
        NEW.user_id,
        COALESCE(NEW.reporter, 'System Event Engine'),
        'INCIDENT_STATUS_CHANGE',
        'INCIDENT',
        NEW.id,
        NEW.client_platform,
        'Status: ' || OLD.status || ' -> ' || NEW.status || ' | Priority: ' || OLD.priority || ' -> ' || NEW.priority,
        datetime('now')
      );
    END;

    -- Trigger 2: When rescue completes, automatically update incident to Resolved (Stage 4)
    DROP TRIGGER IF EXISTS trg_rescue_sync_incident_complete;
    CREATE TRIGGER IF NOT EXISTS trg_rescue_sync_incident_complete
    AFTER UPDATE OF status ON rescues
    FOR EACH ROW
    WHEN NEW.status = 'Completed' AND OLD.status != 'Completed'
    BEGIN
      UPDATE incidents 
      SET status = 'Resolved', stage = 4, updated_at = datetime('now')
      WHERE id = NEW.incident_id;

      INSERT INTO audit_logs (
        actor_name, action, entity_type, entity_id, platform, details, created_at
      )
      VALUES (
        'Rescue Trigger Engine',
        'RESCUE_COMPLETED_RESOLVED_INCIDENT',
        'RESCUE',
        NEW.id,
        'desktop',
        'Mission ' || NEW.rescue_number || ' completed. Automatically resolved incident #' || NEW.incident_id,
        datetime('now')
      );
    END;

    -- Trigger 3: When rescue is dispatched, automatically advance incident to In Progress (Stage 2)
    DROP TRIGGER IF EXISTS trg_rescue_sync_incident_dispatch;
    CREATE TRIGGER IF NOT EXISTS trg_rescue_sync_incident_dispatch
    AFTER UPDATE OF status ON rescues
    FOR EACH ROW
    WHEN NEW.status IN ('Dispatched', 'En Route', 'On Scene', 'In Transit') AND OLD.status = 'Pending'
    BEGIN
      UPDATE incidents 
      SET status = 'In Progress', stage = 2, updated_at = datetime('now')
      WHERE id = NEW.incident_id AND status = 'New';
    END;

    -- Trigger 4: When vet patient is discharged, log audit trail
    DROP TRIGGER IF EXISTS trg_vet_patients_discharge_audit;
    CREATE TRIGGER IF NOT EXISTS trg_vet_patients_discharge_audit
    AFTER UPDATE OF discharged_at ON vet_patients
    FOR EACH ROW
    WHEN OLD.discharged_at IS NULL AND NEW.discharged_at IS NOT NULL
    BEGIN
      INSERT INTO audit_logs (
        actor_name, action, entity_type, entity_id, platform, details, created_at
      )
      VALUES (
        COALESCE(NEW.attending_vet_name, 'Clinical Polyclinic'),
        'PATIENT_DISCHARGED',
        'VET_PATIENT',
        NEW.id,
        'desktop',
        'Patient UID ' || NEW.patient_uid || ' discharged. Prognosis: ' || COALESCE(NEW.prognosis, 'Recovered'),
        datetime('now')
      );
    END;

    -- Trigger 5: Audit device login session creation
    DROP TRIGGER IF EXISTS trg_device_session_audit;
    CREATE TRIGGER IF NOT EXISTS trg_device_session_audit
    AFTER INSERT ON device_sessions
    FOR EACH ROW
    BEGIN
      INSERT INTO audit_logs (
        user_id, actor_name, action, entity_type, entity_id, platform, details, created_at
      )
      VALUES (
        NEW.user_id,
        'Auth Subsystem',
        'DEVICE_SESSION_STARTED',
        'DEVICE_SESSION',
        NEW.id,
        NEW.platform,
        'New ' || NEW.platform || ' session registered. IP: ' || COALESCE(NEW.ip_address, '127.0.0.1'),
        datetime('now')
      );
    END;
  `);
}

module.exports = initSchema;
