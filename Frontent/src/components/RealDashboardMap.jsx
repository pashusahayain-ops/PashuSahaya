import { useEffect, useRef, useState, useCallback } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const REAL_TILES = {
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

const INCIDENT_COORDS = [
  { id: "#WB-KMC-2026-0891", lat: 22.5851, lng: 88.4052 }, // VIP Road Flyover
  { id: "#WB-KMC-2026-0887", lat: 22.4988, lng: 88.3184 }, // Behala Chowrasta
  { id: "#WB-KMC-2026-0882", lat: 22.5532, lng: 88.3488 }, // Maidan Police Track
  { id: "#WB-KMC-2026-0879", lat: 22.545, lng: 88.384 },   // Tangra Meat Market
  { id: "#WB-KMC-2026-0865", lat: 22.512, lng: 88.361 },   // Rabindra Sarovar
];

export default function RealDashboardMap({
  incidents = [],
  selectedIncidentIdx = 0,
  setSelectedIncidentIdx = () => {},
  onOpenFullscreen = () => {},
  addToast = () => {},
}) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const markerGroupRef = useRef(null);
  const [mapMode, setMapMode] = useState("satellite"); // default: real photographic satellite
  const [gpsLocked, setGpsLocked] = useState(false);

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
    });

    L.control.zoom({ position: "bottomright" }).addTo(map);

    const tileConf = REAL_TILES[mapMode];
    tileLayerRef.current = L.tileLayer(tileConf.url, {
      attribution: tileConf.attribution,
      subdomains: tileConf.subdomains || "abc",
      maxZoom: tileConf.maxZoom || 19,
    }).addTo(map);

    markerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    // Defer the initial size recalculation, but cancel the timers on unmount:
    // a pending invalidateSize() after map.remove() throws inside Leaflet.
    const settleTimers = [
      setTimeout(() => {
        if (mapRef.current === map && map.getContainer()) map.invalidateSize();
      }, 200),
      setTimeout(() => {
        if (mapRef.current === map && map.getContainer()) map.invalidateSize();
      }, 600),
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

  // Update Tile Layer on Mode Change
  useEffect(() => {
    if (!mapRef.current) return;
    if (tileLayerRef.current) {
      mapRef.current.removeLayer(tileLayerRef.current);
    }
    const tileConf = REAL_TILES[mapMode] || REAL_TILES.satellite;
    tileLayerRef.current = L.tileLayer(tileConf.url, {
      attribution: tileConf.attribution,
      subdomains: tileConf.subdomains || "abc",
      maxZoom: tileConf.maxZoom || 19,
    }).addTo(mapRef.current);
  }, [mapMode]);

  // Update Incident Markers
  useEffect(() => {
    const map = mapRef.current;
    const grp = markerGroupRef.current;
    if (!map || !grp) return;

    grp.clearLayers();

    incidents.forEach((inc, idx) => {
      const geo = INCIDENT_COORDS.find((c) => c.id === inc.id) || {
        lat: 22.56 + (idx - 2) * 0.02,
        lng: 88.36 + (idx - 2) * 0.02,
      };
      const isSelected = selectedIncidentIdx === idx;
      const isCritical = inc.priority === "Critical";
      const pinColor = isCritical ? "#ef4444" : inc.priority === "High" ? "#f59e0b" : "#10b981";
      const iconName =
        inc.speciesType === "Bovine" ? "cruelty_free" : inc.speciesType === "Canine" ? "pets" : "emergency";

      const iconHtml = `
        <div class="relative flex items-center justify-center cursor-pointer group" style="width: 38px; height: 38px;">
          <div class="absolute inset-0 rounded-full animate-ping opacity-60" style="background-color: ${pinColor};"></div>
          <div class="relative w-8 h-8 rounded-full flex items-center justify-center shadow-xl border-2 transition-transform duration-200 ${
            isSelected ? "scale-125 border-white ring-4 ring-emerald-400" : "border-stone-900 group-hover:scale-110"
          }" style="background-color: ${pinColor};">
            <span class="material-symbols-outlined text-white text-[18px]">${iconName}</span>
          </div>
        </div>
      `;

      const customIcon = L.divIcon({
        className: "leaflet-dashboard-marker",
        html: iconHtml,
        iconSize: [38, 38],
        iconAnchor: [19, 19],
      });

      const marker = L.marker([geo.lat, geo.lng], { icon: customIcon });
      marker.on("click", () => {
        setSelectedIncidentIdx(idx);
        map.flyTo([geo.lat, geo.lng], 14, { duration: 0.8 });
        addToast(`Real Map Focused: ${inc.id}`, `${inc.species} at ${inc.location}`, "info");
      });

      marker.bindPopup(`
        <div style="font-family: system-ui, sans-serif; min-width: 180px; padding: 2px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 3px;">
            <b style="color: #047857; font-size: 12px;">${inc.id}</b>
            <span style="font-size: 10px; font-weight: bold; background: ${pinColor}; color: white; padding: 1px 6px; border-radius: 99px;">${inc.priority}</span>
          </div>
          <div style="font-size: 11px; font-weight: 600; color: #1c1917;">${inc.species}</div>
          <div style="font-size: 10px; color: #57534e; margin-top: 2px;">📍 ${inc.location}</div>
        </div>
      `);

      grp.addLayer(marker);
    });
  }, [incidents, selectedIncidentIdx, setSelectedIncidentIdx, addToast]);

  const handleLockRealGps = useCallback(() => {
    if (!navigator.geolocation) {
      addToast("GPS Unavailable", "Browser geolocation is not supported.", "error");
      return;
    }
    addToast("Real GPS Locating", "Querying satellite position...", "info");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setGpsLocked(true);
        if (mapRef.current) {
          mapRef.current.flyTo([latitude, longitude], 15, { duration: 1.2 });
          const userIcon = L.divIcon({
            className: "leaflet-user-gps-marker",
            html: `
              <div class="relative flex items-center justify-center" style="width: 32px; height: 32px;">
                <div class="absolute inset-0 rounded-full bg-cyan-400 animate-ping opacity-75"></div>
                <div class="w-6 h-6 rounded-full bg-cyan-500 border-2 border-white shadow-xl flex items-center justify-center">
                  <span class="material-symbols-outlined text-white text-[14px]">my_location</span>
                </div>
              </div>
            `,
            iconSize: [32, 32],
            iconAnchor: [16, 16],
          });
          L.marker([latitude, longitude], { icon: userIcon })
            .addTo(mapRef.current)
            .bindPopup("<b>Your Real-Time Coordinates</b><br>GPS Fix Locked")
            .openPopup();
        }
        addToast("Real GPS Locked", `Lat: ${latitude.toFixed(4)}, Lng: ${longitude.toFixed(4)}`, "success");
      },
      (err) => {
        addToast("GPS Permission Denied", err.message, "error");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, [addToast]);

  return (
    <div className="relative w-full rounded-2xl overflow-hidden bg-stone-950 shadow-lg border border-stone-300 mt-3" style={{ height: "380px", minHeight: "380px" }}>
      {/* Real Leaflet Map Canvas */}
      <div
        ref={mapContainerRef}
        className="w-full h-full z-0"
        style={{ height: "380px", minHeight: "380px", width: "100%" }}
      />

      {/* Top-Left Telemetry HUD */}
      <div
        style={{ zIndex: 1000 }}
        className="absolute top-3 left-3 bg-stone-950/85 backdrop-blur-md text-emerald-300 font-mono text-[11px] px-3 py-1.5 rounded-xl border border-emerald-500/30 shadow-xl flex items-center gap-2 select-none pointer-events-none"
      >
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
        <span className="font-bold tracking-wider text-emerald-200">
          REAL MAP: {mapMode.toUpperCase()} | GEO: {currentInc.geo || "22.5851° N, 88.4052° E"}
        </span>
      </div>

      {/* Top-Right Controls: Real Satellite / Streets / Dark Toggle + GPS + Expand */}
      <div style={{ zIndex: 1000 }} className="absolute top-3 right-3 flex items-center gap-1.5">
        {/* Layer Mode Switcher */}
        <div className="flex items-center bg-stone-950/90 backdrop-blur-md rounded-xl p-0.5 border border-stone-700/80 shadow-xl text-[11px] font-bold">
          <button
            type="button"
            onClick={() => {
              setMapMode("satellite");
              addToast("Real Satellite Active", "Google Satellite Hybrid Imagery loaded.", "info");
            }}
            className={`px-2 py-1 rounded-lg flex items-center gap-1 transition-all ${
              mapMode === "satellite"
                ? "bg-emerald-600 text-white shadow font-bold"
                : "text-stone-300 hover:text-white"
            }`}
            title="Real Satellite Photographic Imagery (Google Hybrid)"
          >
            <span className="material-symbols-outlined text-[13px]">satellite_alt</span>
            <span>Satellite</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMapMode("streets");
              addToast("Real Street View", "OpenStreetMap Live Real Road Network.", "info");
            }}
            className={`px-2 py-1 rounded-lg flex items-center gap-1 transition-all ${
              mapMode === "streets"
                ? "bg-emerald-600 text-white shadow font-bold"
                : "text-stone-300 hover:text-white"
            }`}
            title="Real Road and Street View"
          >
            <span className="material-symbols-outlined text-[13px]">map</span>
            <span>Streets</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMapMode("dark");
              addToast("Tactical Night Radar", "Cyber Dark Matter GIS active.", "info");
            }}
            className={`px-2 py-1 rounded-lg flex items-center gap-1 transition-all ${
              mapMode === "dark"
                ? "bg-emerald-600 text-white shadow font-bold"
                : "text-stone-300 hover:text-white"
            }`}
            title="Tactical Dark Mode"
          >
            <span className="material-symbols-outlined text-[13px]">dark_mode</span>
            <span>Dark</span>
          </button>
        </div>

        {/* Lock Real GPS Button */}
        <button
          type="button"
          onClick={handleLockRealGps}
          className={`p-1.5 rounded-xl bg-stone-950/90 hover:bg-emerald-950 text-emerald-300 border border-emerald-500/40 backdrop-blur-md shadow-xl transition-all ${
            gpsLocked ? "ring-2 ring-emerald-400 text-emerald-400" : ""
          }`}
          title="Lock Real Browser GPS Position"
        >
          <span className="material-symbols-outlined text-[16px]">
            {gpsLocked ? "gps_fixed" : "my_location"}
          </span>
        </button>

        {/* Fullscreen Radar Transition */}
        <button
          type="button"
          onClick={onOpenFullscreen}
          className="px-2.5 py-1 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-[11px] shadow-lg flex items-center gap-1 transition-all border border-emerald-600"
          title="Open Fullscreen Tactical Radar"
        >
          <span>Full Radar</span>
          <span className="material-symbols-outlined text-[14px]">open_in_new</span>
        </button>
      </div>

      {/* Bottom Ticker Pill on Dashboard */}
      <div style={{ zIndex: 1000 }} className="absolute bottom-2 inset-x-3 bg-stone-950/85 backdrop-blur-md rounded-xl border border-emerald-500/30 px-3 py-1.5 flex items-center justify-between text-[11px] text-white">
        <div className="flex items-center gap-2 truncate">
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-600 text-white uppercase">
            {currentInc.priority}
          </span>
          <strong className="text-emerald-300">{currentInc.id}:</strong>
          <span className="text-stone-200 truncate">{currentInc.species} at {currentInc.location}</span>
        </div>
        <span className="text-emerald-400 font-mono text-[10px] shrink-0 font-bold ml-2">
          {currentInc.eta}
        </span>
      </div>
    </div>
  );
}
