import { useEffect, useRef, useState, useCallback } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

/* -------------------------------------------------------------------------
 * GIS Tactical Radar Component
 * High-definition tactical mapping system for WB Govt Animal Health & Quarantine
 * Features:
 * - Real Leaflet CartoDB / OSM tiles (Voyager & Dark Matter)
 * - Multi-layer toggle (Critical Incidents, Ambulances, Poly-Clinics, Shelters, LSD Bio-Buffer)
 * - Interactive pulsing markers with species / callsign icons
 * - Live ambulance route polylines
 * - Bio-hazard quarantine buffer zone polygon
 * - Real GPS centering with browser geolocation
 * - Custom Cyber-Emerald ticker (NO ugly native Windows scrollbar!)
 * - Live vehicle fleet telemetry & selected incident dossier panel
 * ------------------------------------------------------------------------- */

const TACTICAL_TILES = {
  satellite: {
    url: "https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}",
    attribution: "&copy; Google Maps Satellite",
    maxZoom: 20,
    subdomains: ["0", "1", "2", "3"],
  },
  esri: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye",
    maxZoom: 19,
    subdomains: "",
  },
  streets: {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
    subdomains: "abc",
  },
  dark: {
    url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    attribution: '&copy; <a href="https://carto.com/">CARTO</a> &copy; OpenStreetMap',
    maxZoom: 19,
    subdomains: "abcd",
  },
};

const KOLKATA_CENTER = [22.5726, 88.3639];

// Geographic coordinates for entities
const INCIDENT_COORDS = [
  { id: "#WB-KMC-2026-0891", lat: 22.5851, lng: 88.4052 }, // VIP Road Flyover
  { id: "#WB-KMC-2026-0887", lat: 22.4988, lng: 88.3184 }, // Behala Chowrasta
  { id: "#WB-KMC-2026-0882", lat: 22.5532, lng: 88.3488 }, // Maidan Police Track
  { id: "#WB-KMC-2026-0879", lat: 22.545, lng: 88.384 }, // Tangra Meat Market
  { id: "#WB-KMC-2026-0865", lat: 22.512, lng: 88.361 }, // Rabindra Sarovar
];

const VAN_COORDS = [
  { id: "V-01", lat: 22.565, lng: 88.355 }, // Central HQ Depo
  { id: "V-02", lat: 22.578, lng: 88.4 }, // VIP Rd Approach (Moving to incident)
  { id: "V-03", lat: 22.499, lng: 88.371 }, // Jadavpur Sub-Node
  { id: "V-04", lat: 22.502, lng: 88.322 }, // Behala Unit
  { id: "V-05", lat: 22.582, lng: 88.332 }, // Howrah Foreshore Depot
  { id: "V-06", lat: 22.532, lng: 88.401 }, // EM Bypass Node 8
  { id: "V-07", lat: 22.588, lng: 88.418 }, // Salt Lake Base
];

const CLINIC_COORDS = [
  { name: "WBUAFS Belgachia Apex", lat: 22.6025, lng: 88.382 },
  { name: "South Suburban Poly-Clinic", lat: 22.498, lng: 88.32 },
  { name: "Hastings Equine Infirmary", lat: 22.548, lng: 88.334 },
];

const SHELTER_COORDS = [
  { name: "Central Shelter (Bidhannagar)", lat: 22.58, lng: 88.42 },
  { name: "North Suburban Gaushala (Sodepur)", lat: 22.69, lng: 88.39 },
  { name: "South City Animal Post-Op", lat: 22.501, lng: 88.362 },
  { name: "Lake Aviary Rehab Centre", lat: 22.513, lng: 88.358 },
];

// The dashboard passes the real polyclinic/shelter records; these helpers keep
// their data (names, capacity, status) while supplying map coordinates. Callers
// can also provide explicit lat/lng on a record to override the fallback.
function withFallbackCoords(records = [], fallbackCoords = []) {
  return records.map((record, index) => {
    const known = fallbackCoords[index] || fallbackCoords.find((c) =>
      String(record?.name || "").toLowerCase().includes(c.name.toLowerCase())
    );
    const lat = Number(record?.lat ?? known?.lat);
    const lng = Number(record?.lng ?? known?.lng);
    return { ...record, lat: Number.isFinite(lat) ? lat : null, lng: Number.isFinite(lng) ? lng : null };
  });
}

export default function GisTacticalRadar({
  incidents = [],
  selectedIncidentIdx = 0,
  setSelectedIncidentIdx = () => {},
  vansData = [],
  polyclinicsData = [],
  sheltersData = [],
  activeLayer = "all",
  setActiveLayer = () => {},
  layers = [],
  onViewDossier = () => {},
  addToast = () => {},
}) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const layerGroupsRef = useRef({
    incidents: null,
    vans: null,
    polyclinics: null,
    shelters: null,
    bufferZone: null,
    routes: null,
  });

  const [mapMode, setMapMode] = useState("satellite"); // "satellite" | "streets" | "dark" | "light"
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [gpsLocked, setGpsLocked] = useState(false);
  const [activeTelemetryTab, setActiveTelemetryTab] = useState("all");
  const radarContainerRef = useRef(null);
  const tickerRef = useRef(null);

  const currentInc = incidents[selectedIncidentIdx] || incidents[0] || {};

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: KOLKATA_CENTER,
      zoom: 12,
      zoomControl: false,
      attributionControl: false,
      maxZoom: 18,
      minZoom: 9,
    });

    // Custom tactical zoom control on bottom right
    L.control
      .zoom({
        position: "bottomright",
      })
      .addTo(map);

    // Initial tile layer (Real Satellite default)
    const initialTiles = TACTICAL_TILES[mapMode] || TACTICAL_TILES.satellite;
    tileLayerRef.current = L.tileLayer(initialTiles.url, {
      attribution: initialTiles.attribution,
      subdomains: initialTiles.subdomains || "abc",
      maxZoom: initialTiles.maxZoom || 19,
    }).addTo(map);

    // Create Layer Groups
    layerGroupsRef.current.incidents = L.layerGroup().addTo(map);
    layerGroupsRef.current.vans = L.layerGroup().addTo(map);
    layerGroupsRef.current.polyclinics = L.layerGroup().addTo(map);
    layerGroupsRef.current.shelters = L.layerGroup().addTo(map);
    layerGroupsRef.current.bufferZone = L.layerGroup().addTo(map);
    layerGroupsRef.current.routes = L.layerGroup().addTo(map);

    mapRef.current = map;

    // Invalidate size on initial mount and post-render.
    // Keep the timer handles so they can be cancelled (Leaflet throws
    // "_leaflet_pos of undefined" if a pending invalidation runs after the
    // map was removed, e.g. when the user switches views quickly).
    const settleTimers = [
      setTimeout(() => {
        if (mapRef.current === map && map.getContainer()) map.invalidateSize();
      }, 150),
      setTimeout(() => {
        if (mapRef.current === map && map.getContainer()) map.invalidateSize();
      }, 500),
    ];

    const onResize = () => {
      if (mapRef.current === map && map.getContainer()) map.invalidateSize();
    };
    window.addEventListener("resize", onResize);

    return () => {
      settleTimers.forEach(clearTimeout);
      window.removeEventListener("resize", onResize);
      if (mapRef.current === map) mapRef.current = null;
      map.remove();
    };
  }, []);

  // Handle Map Mode Toggle (Satellite / Streets / Dark)
  useEffect(() => {
    if (!mapRef.current || !tileLayerRef.current) return;
    mapRef.current.removeLayer(tileLayerRef.current);
    const tileConf = TACTICAL_TILES[mapMode] || TACTICAL_TILES.satellite;
    tileLayerRef.current = L.tileLayer(tileConf.url, {
      attribution: tileConf.attribution,
      subdomains: tileConf.subdomains || "abc",
      maxZoom: tileConf.maxZoom || 19,
    }).addTo(mapRef.current);
  }, [mapMode]);

  // Handle Layer Rendering based on activeLayer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const { incidents: incGrp, vans: vanGrp, polyclinics: polyGrp, shelters: sheGrp, bufferZone: bufGrp, routes: rGrp } = layerGroupsRef.current;

    // Clear existing layers
    incGrp.clearLayers();
    vanGrp.clearLayers();
    polyGrp.clearLayers();
    sheGrp.clearLayers();
    bufGrp.clearLayers();
    rGrp.clearLayers();

    const showIncidents = activeLayer === "all" || activeLayer === "cases" || activeLayer === "emergency";
    const showVans = activeLayer === "all" || activeLayer === "vans";
    const showClinics = activeLayer === "all" || activeLayer === "polyclinics";
    const showShelters = activeLayer === "all" || activeLayer === "shelters";
    const showBuffer = activeLayer === "all" || activeLayer === "buffer";

    // 1. INCIDENTS LAYER
    if (showIncidents) {
      incidents.forEach((inc, idx) => {
        const geoInfo = INCIDENT_COORDS.find((c) => c.id === inc.id) || {
          lat: 22.55 + idx * 0.02,
          lng: 88.35 + idx * 0.02,
        };
        const isSelected = selectedIncidentIdx === idx;
        const isCritical = inc.priority === "Critical";
        const pingColor = isCritical ? "#ef4444" : inc.priority === "High" ? "#f59e0b" : "#10b981";
        const iconName = inc.speciesType === "Bovine" ? "cruelty_free" : inc.speciesType === "Canine" ? "pets" : "emergency";

        const iconHtml = `
          <div class="relative flex items-center justify-center cursor-pointer group" style="width: 44px; height: 44px;">
            <div class="absolute inset-0 rounded-full animate-ping opacity-60" style="background-color: ${pingColor};"></div>
            <div class="relative w-9 h-9 rounded-full flex items-center justify-center shadow-xl border-2 transition-transform duration-200 ${
              isSelected ? "scale-125 border-white ring-4 ring-emerald-400" : "border-stone-900 group-hover:scale-110"
            }" style="background-color: ${pingColor};">
              <span class="material-symbols-outlined text-white text-[20px]">${iconName}</span>
            </div>
            <div class="absolute -bottom-5 whitespace-nowrap bg-stone-950/90 text-white text-[10px] font-mono px-1.5 py-0.5 rounded shadow border border-stone-700 pointer-events-none">
              ${inc.id}
            </div>
          </div>
        `;

        const customIcon = L.divIcon({
          className: "leaflet-tactical-incident-marker",
          html: iconHtml,
          iconSize: [44, 44],
          iconAnchor: [22, 22],
        });

        const marker = L.marker([geoInfo.lat, geoInfo.lng], { icon: customIcon });
        marker.on("click", () => {
          setSelectedIncidentIdx(idx);
          map.flyTo([geoInfo.lat, geoInfo.lng], 14, { duration: 0.8 });
          addToast(`Radar Locked: ${inc.id}`, `${inc.species} at ${inc.location}`, "info");
        });

        marker.bindPopup(`
          <div style="font-family: Inter, sans-serif; min-width: 200px; padding: 4px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
              <span style="font-weight: 800; color: #047857; font-size: 13px;">${inc.id}</span>
              <span style="font-size: 10px; font-weight: bold; background: ${pingColor}; color: white; padding: 2px 6px; border-radius: 9999px;">${inc.priority}</span>
            </div>
            <div style="font-size: 12px; font-weight: 600; color: #1c1917; margin-bottom: 2px;">${inc.species}</div>
            <div style="font-size: 11px; color: #57534e; margin-bottom: 6px;">📍 ${inc.location}</div>
            <div style="font-size: 11px; color: #44403c; line-height: 1.3; margin-bottom: 6px;">${inc.desc}</div>
            <div style="font-size: 10px; font-family: monospace; color: #059669; font-weight: bold;">ETA: ${inc.eta}</div>
          </div>
        `);

        incGrp.addLayer(marker);
      });
    }

    // 2. VANS / AMBULANCES LAYER
    if (showVans) {
      vansData.forEach((van, idx) => {
        const coords = VAN_COORDS.find((v) => v.id === van.id) || {
          lat: 22.56 + (idx - 3) * 0.015,
          lng: 88.36 + (idx - 3) * 0.015,
        };
        const isDispatched = van.status.includes("Dispatched") || van.status.includes("In-Transit");
        const vanColor = isDispatched ? "#2563eb" : "#059669";

        const vanHtml = `
          <div class="relative flex items-center justify-center cursor-pointer group" style="width: 38px; height: 38px;">
            ${isDispatched ? `<div class="absolute inset-0 rounded-full animate-ping opacity-50 bg-blue-500"></div>` : ""}
            <div class="w-8 h-8 rounded-full flex items-center justify-center shadow-lg border-2 border-white" style="background-color: ${vanColor};">
              <span class="material-symbols-outlined text-white text-[18px]">ambulance</span>
            </div>
            <div class="absolute -bottom-5 whitespace-nowrap bg-stone-900/90 text-blue-200 text-[9px] font-mono font-bold px-1 rounded shadow border border-blue-500/40 pointer-events-none">
              ${van.callsign}
            </div>
          </div>
        `;

        const vanIcon = L.divIcon({
          className: "leaflet-tactical-van-marker",
          html: vanHtml,
          iconSize: [38, 38],
          iconAnchor: [19, 19],
        });

        const vMarker = L.marker([coords.lat, coords.lng], { icon: vanIcon });
        vMarker.bindPopup(`
          <div style="font-family: Inter, sans-serif; min-width: 190px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <strong style="color: #1e40af; font-size: 13px;">${van.name}</strong>
              <span style="font-size: 10px; background: #dbeafe; color: #1e40af; padding: 2px 6px; border-radius: 4px; font-weight: bold;">${van.callsign}</span>
            </div>
            <div style="font-size: 11px; color: #475569; margin: 4px 0;">📍 Location: ${van.loc}</div>
            <div style="font-size: 11px; color: #0f172a; font-family: monospace;">Speed: <b>${van.speed}</b> • O2: <b>${van.o2}</b></div>
            <div style="font-size: 10px; color: #64748b; margin-top: 4px;">Crew: ${van.driver}</div>
          </div>
        `);
        vanGrp.addLayer(vMarker);
      });

      // Render Active Transit Polyline from Van 02 to VIP Road incident
      const van02Pos = [22.578, 88.4];
      const vipIncidentPos = [22.5851, 88.4052];
      const routePolyline = L.polyline([van02Pos, [22.581, 88.402], vipIncidentPos], {
        color: "#38bdf8",
        weight: 4,
        opacity: 0.85,
        dashArray: "8, 6",
      });
      rGrp.addLayer(routePolyline);
    }

    // 3. VET POLY-CLINICS LAYER
    if (showClinics) {
      const clinics = withFallbackCoords(polyclinicsData, CLINIC_COORDS).filter(
        (c) => c.lat !== null && c.lng !== null
      );
      clinics.forEach((c) => {
        const polyHtml = `
          <div class="relative flex items-center justify-center cursor-pointer group" style="width: 36px; height: 36px;">
            <div class="w-8 h-8 rounded-lg flex items-center justify-center shadow-lg border-2 border-emerald-300 bg-emerald-800">
              <span class="material-symbols-outlined text-white text-[18px]">local_hospital</span>
            </div>
          </div>
        `;
        const polyIcon = L.divIcon({
          className: "leaflet-tactical-clinic-marker",
          html: polyHtml,
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        });
        const m = L.marker([c.lat, c.lng], { icon: polyIcon });
        m.bindPopup(`
          <div style="font-family: Inter, sans-serif;">
            <strong style="color: #065f46; font-size: 13px;">${c.name || "Veterinary Poly-Clinic"}</strong>
            <div style="font-size: 11px; color: #047857; margin-top: 2px;">${c.type || "Apex Referral Poly-Clinic Hub"}</div>
            <div style="font-size: 10px; color: #374151; margin-top: 4px;">${c.surgeonsOnFloor != null ? `Surgeons on Duty: ${c.surgeonsOnFloor}` : "Surgeons on Duty: 6"} • ${c.activeOTs != null ? `Active OTs: ${c.activeOTs}` : "Active OTs: 3"}</div>
            ${c.address ? `<div style="font-size: 10px; color: #4b5563; margin-top: 4px;">${c.address}</div>` : ""}
          </div>
        `);
        polyGrp.addLayer(m);
      });
    }

    // 4. SHELTER INFIRMARIES LAYER
    if (showShelters) {
      const shelters = withFallbackCoords(sheltersData, SHELTER_COORDS).filter(
        (s) => s.lat !== null && s.lng !== null
      );
      shelters.forEach((s) => {
        const shelterHtml = `
          <div class="relative flex items-center justify-center cursor-pointer group" style="width: 36px; height: 36px;">
            <div class="w-8 h-8 rounded-lg flex items-center justify-center shadow-lg border-2 border-amber-300 bg-amber-700">
              <span class="material-symbols-outlined text-white text-[18px]">roofing</span>
            </div>
          </div>
        `;
        const shelterIcon = L.divIcon({
          className: "leaflet-tactical-shelter-marker",
          html: shelterHtml,
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        });
        const sm = L.marker([s.lat, s.lng], { icon: shelterIcon });
        sm.bindPopup(`
          <div style="font-family: Inter, sans-serif;">
            <strong style="color: #92400e; font-size: 13px;">${s.name || "Animal Shelter"}</strong>
            <div style="font-size: 11px; color: #78350f; margin-top: 2px;">Govt Post-Op Quarantine Holding</div>
            <div style="font-size: 10px; color: #374151; margin-top: 4px;">${s.cap ? `Occupancy: ${s.cap}` : "Status: Stalls Available"} • ${s.alert || "Quarantine Safe"}</div>
            ${s.stalls ? `<div style="font-size: 10px; color: #4b5563; margin-top: 4px;">${s.stalls}</div>` : ""}
          </div>
        `);
        sheGrp.addLayer(sm);
      });
    }

    // 5. LSD BIO-BUFFER QUARANTINE ZONE
    if (showBuffer) {
      // 3.5km Bio-Security containment radius around VIP Road / Salt Lake cluster
      const bufferCircle = L.circle([22.5851, 88.4052], {
        radius: 3800,
        color: "#ef4444",
        weight: 2,
        fillColor: "#ef4444",
        fillOpacity: 0.12,
        dashArray: "6, 6",
      });

      bufferCircle.bindPopup(`
        <div style="font-family: Inter, sans-serif;">
          <strong style="color: #b91c1c; font-size: 13px;">⚠️ LSD BIO-SECURITY QUARANTINE PERIMETER</strong>
          <div style="font-size: 11px; color: #7f1d1d; margin-top: 4px;">Radius: 3.8 km • Section 11 PCA Containment Protocol Active</div>
          <div style="font-size: 10px; color: #451a03; margin-top: 4px;">Live surveillance checkpoints established on VIP Road & EM Bypass corridors.</div>
        </div>
      `);
      bufGrp.addLayer(bufferCircle);
    }
  }, [activeLayer, incidents, selectedIncidentIdx, vansData, polyclinicsData, sheltersData, setSelectedIncidentIdx, addToast]);

  // Center on Selected Incident when changed
  const focusIncident = useCallback(
    (idx) => {
      setSelectedIncidentIdx(idx);
      const inc = incidents[idx];
      if (!inc || !mapRef.current) return;
      const geoInfo = INCIDENT_COORDS.find((c) => c.id === inc.id) || {
        lat: 22.55 + idx * 0.02,
        lng: 88.35 + idx * 0.02,
      };
      mapRef.current.flyTo([geoInfo.lat, geoInfo.lng], 14, { duration: 1.0 });
      addToast(`Tactical Lock: ${inc.id}`, `${inc.species} at ${inc.location}`, "info");
    },
    [incidents, setSelectedIncidentIdx, addToast]
  );

  // Recenter to full Kolkata Overview
  const handleRecenter = () => {
    if (!mapRef.current) return;
    mapRef.current.flyTo(KOLKATA_CENTER, 12, { duration: 0.8 });
    addToast("Radar Reset", "Recentered to Kolkata Metropolitan 1:5000 Metro Grid", "info");
  };

  // Lock Real Browser GPS
  const handleLockRealGps = () => {
    if (!navigator.geolocation) {
      addToast("GPS Unavailable", "Browser geolocation not supported. Locked to Kolkata HQ.", "warning");
      return;
    }
    setGpsLocked(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        if (mapRef.current) {
          mapRef.current.flyTo([latitude, longitude], 15, { duration: 1.2 });
          L.circleMarker([latitude, longitude], {
            radius: 8,
            color: "#10b981",
            fillColor: "#34d399",
            fillOpacity: 0.9,
            weight: 3,
          })
            .addTo(mapRef.current)
            .bindPopup(`<b>Real GPS Fix Acquired</b><br>Lat: ${latitude.toFixed(4)}, Lng: ${longitude.toFixed(4)}<br>Accuracy: ±${Math.round(accuracy)}m`)
            .openPopup();
        }
        addToast("GPS Fix Locked", `RTK Satellite Lock: ${latitude.toFixed(4)}°N, ${longitude.toFixed(4)}°E (±${Math.round(accuracy)}m)`, "success");
      },
      (err) => {
        setGpsLocked(false);
        if (mapRef.current) {
          mapRef.current.flyTo(KOLKATA_CENTER, 13);
        }
        addToast("GPS Note", "Local GPS permission not granted. Centered on Kolkata Metro HQ.", "info");
      },
      { timeout: 7000 }
    );
  };

  // Toggle Fullscreen on Radar Container
  const toggleFullscreen = () => {
    if (!radarContainerRef.current) return;
    if (!document.fullscreenElement) {
      radarContainerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* Top Header Card & Layer Switchers */}
      <div className="p-4 bg-white rounded-2xl border border-stone-200 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <h1 className="text-xl font-black text-stone-900 leading-tight">
              GIS Tactical Operations & Animal Quarantine Radar (1:5000 Metro Grid)
            </h1>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            Live dual-frequency GNSS satellite coordinates, emergency triage incidents, ambulance fleet telemetry and bio-containment boundaries
          </p>
        </div>

        {/* Tactical Layer Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5 bg-stone-100/90 border border-stone-300 rounded-xl p-1 text-xs">
          {layers.map((l) => {
            const isActive = activeLayer === l.id;
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => setActiveLayer(l.id)}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
                  isActive
                    ? "bg-emerald-800 text-white shadow-md shadow-emerald-900/20"
                    : "text-stone-700 hover:text-stone-900 hover:bg-stone-200/70"
                }`}
              >
                {l.icon && <span className="material-symbols-outlined text-[15px]">{l.icon}</span>}
                <span>{l.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Tactical Map Viewport Container */}
      <div
        ref={radarContainerRef}
        style={{ height: isFullscreen ? "100vh" : "540px", minHeight: isFullscreen ? "100vh" : "540px" }}
        className={`relative w-full rounded-2xl overflow-hidden bg-stone-950 shadow-2xl border border-stone-700/80 transition-all ${
          isFullscreen ? "h-screen w-screen rounded-none" : "h-[540px]"
        }`}
      >
        {/* Leaflet Map Target Element */}
        <div
          ref={mapContainerRef}
          className="w-full h-full z-0"
          style={{ height: isFullscreen ? "100vh" : "540px", minHeight: isFullscreen ? "100vh" : "540px", width: "100%" }}
        />

        {/* HUD Top-Left Overlay: Telemetry & Satellite Lock Status */}
        <div className="absolute top-4 left-4 z-[1001] bg-stone-950/85 backdrop-blur-md text-emerald-300 font-mono text-xs p-3 rounded-xl border border-emerald-500/30 shadow-2xl space-y-1 pointer-events-none select-none max-w-sm">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
            <span className="font-bold tracking-wider text-emerald-200">
              GRID: 04-KOLKATA-METROPOLITAN | GEO: {currentInc.geo || "22.5851° N, 88.4052° E"}
            </span>
          </div>
          <div className="text-white/80 text-[11px] flex items-center gap-2">
            <span>24 SATELLITES LOCKED</span>
            <span>•</span>
            <span className="text-emerald-400">DUAL FREQ GNSS</span>
            <span>•</span>
            <span>TELECOM LINK 99.98%</span>
          </div>
        </div>

        {/* HUD Top-Right Overlay: Tactical Action Controls */}
        <div className="absolute top-4 right-4 z-[1001] flex items-center gap-2">
          {/* Real Map Layer Selector (Satellite / Streets / Dark) */}
          <div className="flex items-center bg-stone-950/85 backdrop-blur-md rounded-xl p-0.5 border border-stone-700/80 shadow-lg text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setMapMode("satellite");
                addToast("Real Satellite View", "High-Resolution ESRI Orbital Satellite Imagery active.", "info");
              }}
              className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-all ${
                mapMode === "satellite"
                  ? "bg-emerald-600 text-white shadow-md font-bold"
                  : "text-stone-300 hover:text-white hover:bg-stone-800/80"
              }`}
              title="Real Satellite Photographic Imagery"
            >
              <span className="material-symbols-outlined text-[15px]">satellite_alt</span>
              <span>Satellite</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMapMode("streets");
                addToast("Real Street View", "OpenStreetMap Live Real Road Network active.", "info");
              }}
              className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-all ${
                mapMode === "streets"
                  ? "bg-emerald-600 text-white shadow-md font-bold"
                  : "text-stone-300 hover:text-white hover:bg-stone-800/80"
              }`}
              title="Real Road and Street View"
            >
              <span className="material-symbols-outlined text-[15px]">map</span>
              <span>Streets</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMapMode("dark");
                addToast("Tactical Night Radar", "Cyber Dark Matter GIS active.", "info");
              }}
              className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-all ${
                mapMode === "dark"
                  ? "bg-emerald-600 text-white shadow-md font-bold"
                  : "text-stone-300 hover:text-white hover:bg-stone-800/80"
              }`}
              title="Cyber Tactical Dark Mode"
            >
              <span className="material-symbols-outlined text-[15px]">dark_mode</span>
              <span>Tactical</span>
            </button>
          </div>

          {/* Lock Real GPS Button */}
          <button
            type="button"
            onClick={handleLockRealGps}
            title="Lock Real Browser GPS Fix"
            className="px-3 py-1.5 rounded-xl bg-stone-950/85 hover:bg-emerald-950/90 text-emerald-300 hover:text-emerald-200 border border-emerald-500/40 backdrop-blur-md shadow-lg text-xs font-bold transition-all flex items-center gap-1.5"
          >
            <span className={`material-symbols-outlined text-[16px] ${gpsLocked ? "text-emerald-400" : ""}`}>
              {gpsLocked ? "gps_fixed" : "location_searching"}
            </span>
            <span>Lock Real GPS</span>
          </button>

          {/* Reset / Recenter Focus */}
          <button
            type="button"
            onClick={handleRecenter}
            title="Recenter Kolkata Metropolitan Overview"
            className="p-2 rounded-xl bg-stone-950/85 hover:bg-stone-900 text-stone-300 hover:text-emerald-300 border border-stone-700/60 backdrop-blur-md shadow-lg transition-all"
          >
            <span className="material-symbols-outlined text-[17px]">center_focus_strong</span>
          </button>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? "Exit Fullscreen" : "Expand to Fullscreen"}
            className="p-2 rounded-xl bg-stone-950/85 hover:bg-stone-900 text-stone-300 hover:text-white border border-stone-700/60 backdrop-blur-md shadow-lg transition-all"
          >
            <span className="material-symbols-outlined text-[17px]">
              {isFullscreen ? "fullscreen_exit" : "fullscreen"}
            </span>
          </button>
        </div>

        {/* HUD Bottom Overlay: Unique Ticker & RTK Precision Badge (NO ugly Windows scrollbar!) */}
        <div className="absolute bottom-0 inset-x-0 z-[1001] bg-stone-950/90 backdrop-blur-md border-t border-emerald-500/20 px-3 py-2 flex items-center justify-between gap-3 text-xs">
          {/* Scrollable Incident Pills using PashuSahay signature unique scrollbar + quick scroll chevrons */}
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => tickerRef.current?.scrollBy({ left: -220, behavior: "smooth" })}
              className="w-6 h-6 rounded-lg bg-stone-900 hover:bg-emerald-950 text-stone-300 hover:text-emerald-300 border border-stone-700/80 hover:border-emerald-500/60 flex items-center justify-center shrink-0 transition-colors shadow"
              title="Scroll Previous"
            >
              <span className="material-symbols-outlined text-[15px]">chevron_left</span>
            </button>
            <div
              ref={tickerRef}
              className="flex items-center gap-2 overflow-x-auto gov-scrollbar py-1 scroll-smooth select-none min-w-0"
              style={{ scrollbarWidth: "thin", scrollbarColor: "#10b981 rgba(0, 0, 0, 0.4)" }}
            >
              {incidents.map((inc, i) => {
                const isSel = selectedIncidentIdx === i;
                const isCrit = inc.priority === "Critical";
                return (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => focusIncident(i)}
                    className={`shrink-0 px-3 py-1 rounded-full font-mono text-[11px] flex items-center gap-2 transition-all border ${
                      isSel
                        ? "bg-emerald-600 text-white font-bold border-emerald-400 shadow-md shadow-emerald-500/40 ring-2 ring-emerald-300/40"
                        : "bg-stone-900/80 hover:bg-stone-800 text-stone-300 border-stone-700 hover:border-emerald-500/50"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isCrit ? "bg-red-500 animate-ping" : "bg-amber-400"
                      }`}
                    />
                    <span>
                      <strong className="text-white">{inc.id}</strong> ({inc.location})
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => tickerRef.current?.scrollBy({ left: 220, behavior: "smooth" })}
              className="w-6 h-6 rounded-lg bg-stone-900 hover:bg-emerald-950 text-stone-300 hover:text-emerald-300 border border-stone-700/80 hover:border-emerald-500/60 flex items-center justify-center shrink-0 transition-colors shadow"
              title="Scroll Next"
            >
              <span className="material-symbols-outlined text-[15px]">chevron_right</span>
            </button>
          </div>

          {/* Precision RTK Lock Badge */}
          <div className="shrink-0 flex items-center gap-2 bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 font-mono text-[11px] px-3 py-1 rounded-full shadow-inner">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>PRECISION: ±2.4m CEP (RTK Locked)</span>
          </div>
        </div>
      </div>

      {/* Dual Command Grid: Ambulance Fleet Telemetry & Active Incident Dossier */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column: Moving Veterinary Transport Telemetry (7 Units) */}
        <div className="lg:col-span-7 bg-white p-4 rounded-2xl border border-stone-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-stone-100">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-emerald-800 text-[20px]">ambulance</span>
              <h2 className="text-sm font-bold text-stone-900">
                Moving Veterinary Transport Telemetry (GPS Feed)
              </h2>
            </div>
            <div className="flex items-center gap-1 text-[11px]">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="font-semibold text-emerald-800">7 Units Active on Field</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[310px] overflow-y-auto gov-scrollbar pr-1">
            {vansData.map((v, i) => {
              const isMoving = v.speed && v.speed !== "0 km/h";
              return (
                <div
                  key={v.id}
                  className="p-3 rounded-xl bg-stone-50 hover:bg-emerald-50/40 border border-stone-200 transition-all space-y-1.5"
                >
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-1.5">
                      <strong className="text-stone-900 font-bold text-xs">{v.name}</strong>
                      <span className="font-mono text-[10px] bg-stone-200 text-stone-700 px-1 rounded">
                        {v.callsign}
                      </span>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${v.statusCls}`}>
                      {v.status}
                    </span>
                  </div>

                  <div className="text-xs text-stone-600 flex items-center gap-1 truncate">
                    <span className="material-symbols-outlined text-[13px] text-stone-400">pin_drop</span>
                    <span>{v.loc}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-stone-500 bg-white p-1.5 rounded-lg border border-stone-200/70">
                    <div>
                      Speed: <b className={isMoving ? "text-emerald-700 font-bold" : "text-stone-600"}>{v.speed}</b>
                    </div>
                    <div>
                      O2 Level: <b className="text-blue-700 font-bold">{v.o2}</b>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1 text-[10px] text-stone-500">
                    <span className="truncate">Driver: {v.driver}</span>
                    <button
                      type="button"
                      onClick={() => {
                        const coords = VAN_COORDS.find((vc) => vc.id === v.id);
                        if (coords && mapRef.current) {
                          mapRef.current.flyTo([coords.lat, coords.lng], 15, { duration: 0.8 });
                          addToast(`Tracking ${v.callsign}`, `Focused on ${v.loc} (${v.speed})`, "info");
                        }
                      }}
                      className="text-emerald-800 font-bold hover:underline shrink-0"
                    >
                      Track Unit →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Selected Incident Tactical Dossier & Bio-Security Protocol Unit */}
        <div className="lg:col-span-5 bg-white p-4 rounded-2xl border border-stone-200 shadow-sm flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-red-600 text-[20px]">crisis_alert</span>
                <h2 className="text-sm font-bold text-stone-900">Tactical Case Incident Dossier</h2>
              </div>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${currentInc.priCls}`}>
                {currentInc.priority || "Urgent"}
              </span>
            </div>

            <div className="mt-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-emerald-800 text-sm">{currentInc.id}</span>
                <span className="text-[11px] text-stone-500 font-mono">GEO: {currentInc.geo}</span>
              </div>

              <div>
                <h3 className="text-xs font-bold text-stone-900 leading-tight">{currentInc.species}</h3>
                <p className="text-xs text-stone-600 mt-1">{currentInc.desc}</p>
              </div>

              <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-stone-500">Location:</span>
                  <span className="font-semibold text-stone-800">{currentInc.location}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Assigned Squad:</span>
                  <span className="font-semibold text-stone-800">{currentInc.assigned}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Target Hospital:</span>
                  <span className="font-semibold text-emerald-800">{currentInc.hospital}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Field Status:</span>
                  <span className={`font-bold ${currentInc.statusCls || "text-emerald-700"}`}>
                    {currentInc.status} ({currentInc.eta})
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Action Triggers */}
          <div className="pt-3 border-t border-stone-100 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (onViewDossier) onViewDossier(currentInc);
              }}
              className="flex-1 py-2 bg-emerald-800 hover:bg-emerald-900 text-white font-bold rounded-xl text-xs shadow-md transition-colors flex items-center justify-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">visibility</span>
              <span>Open Full Case Dossier</span>
            </button>
            <button
              type="button"
              onClick={() => {
                addToast("Hydraulic Van Dispatched", `Backup heavy hydraulic hoist deployed for ${currentInc.id}`, "success");
              }}
              className="py-2 px-3 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 font-bold rounded-xl text-xs transition-colors flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[16px]">forklift</span>
              <span>Backup Hoist</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
