"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import * as maplibregl from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

export interface StoreLocationMapProps {
  latitude: number;
  longitude: number;
  deliveryRadiusKm?: number;
  onChange: (latitude: number, longitude: number) => void;
}

const ANGOLA_BOUNDS: [[number, number], [number, number]] = [
  [9.5, -20.1],
  [26.2, -2.3],
];

function buildCircleGeoJson(latitude: number, longitude: number, radiusKm: number): GeoJSON.Feature<GeoJSON.Polygon> {
  const steps = 64;
  const coordinates: [number, number][] = [];
  const earthRadiusKm = 6371;
  const latRad = (latitude * Math.PI) / 180;
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * 2 * Math.PI;
    const dLat = (radiusKm / earthRadiusKm) * Math.cos(angle) * (180 / Math.PI);
    const dLng = ((radiusKm / earthRadiusKm) * Math.sin(angle) * (180 / Math.PI)) / Math.max(Math.cos(latRad), 0.01);
    coordinates.push([longitude + dLng, latitude + dLat]);
  }
  return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [coordinates] } };
}

function buildStyle(sat: boolean): maplibregl.StyleSpecification {
  return {
    version: 8,
    sources: {
      "carto-light": {
        type: "raster",
        tiles: [
          "https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png",
          "https://b.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png",
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: "© OpenStreetMap © CARTO",
      },
      "esri-satellite": {
        type: "raster",
        tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
        tileSize: 256,
        maxzoom: 19,
        attribution: "Imagery © Esri",
      },
      "esri-roads": {
        type: "raster",
        tiles: ["https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}"],
        tileSize: 256,
        maxzoom: 19,
      },
      "esri-places": {
        type: "raster",
        tiles: ["https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"],
        tileSize: 256,
        maxzoom: 19,
      },
    },
    layers: [
      { id: "carto-light-layer", type: "raster", source: "carto-light", layout: { visibility: sat ? "none" : "visible" } },
      { id: "esri-satellite-layer", type: "raster", source: "esri-satellite", layout: { visibility: sat ? "visible" : "none" } },
      { id: "esri-roads-layer", type: "raster", source: "esri-roads", layout: { visibility: sat ? "visible" : "none" }, paint: { "raster-opacity": 0.78 } },
      { id: "esri-places-layer", type: "raster", source: "esri-places", layout: { visibility: sat ? "visible" : "none" }, paint: { "raster-opacity": 0.92 } },
    ],
  };
}

export default function StoreLocationMapGL({ latitude, longitude, deliveryRadiusKm, onChange }: StoreLocationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const programmaticRef = useRef(false);
  const cbRef = useRef(onChange);
  useEffect(() => {
    cbRef.current = onChange;
  }, [onChange]);

  const [sat, setSat] = useState(true);
  const [ready, setReady] = useState(false);
  const [locating, setLocating] = useState(false);
  const [live, setLive] = useState({ lat: latitude, lng: longitude });

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: buildStyle(true),
        center: [longitude, latitude],
        zoom: 15,
        minZoom: 5,
        maxZoom: 19,
        maxBounds: ANGOLA_BOUNDS,
        attributionControl: false,
      });
    } catch {
      return;
    }
    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-left");
    map.on("load", () => setReady(true));
    map.on("move", () => {
      const c = map.getCenter();
      setLive({ lat: c.lat, lng: c.lng });
    });
    map.on("moveend", () => {
      const c = map.getCenter();
      setLive({ lat: c.lat, lng: c.lng });
      if (programmaticRef.current) {
        programmaticRef.current = false;
        return;
      }
      cbRef.current(Number(c.lat.toFixed(6)), Number(c.lng.toFixed(6)));
    });
    map.on("click", (ev: maplibregl.MapMouseEvent) => {
      map.easeTo({ center: [ev.lngLat.lng, ev.lngLat.lat], duration: 240 });
    });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const c = map.getCenter();
    if (Math.abs(c.lat - latitude) > 0.0001 || Math.abs(c.lng - longitude) > 0.0001) {
      programmaticRef.current = true;
      map.flyTo({ center: [longitude, latitude], zoom: Math.max(map.getZoom(), 15), duration: 480 });
    }
  }, [latitude, longitude]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const toggle = (id: string, visible: boolean) => {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
    };
    toggle("carto-light-layer", !sat);
    toggle("esri-satellite-layer", sat);
    toggle("esri-roads-layer", sat);
    toggle("esri-places-layer", sat);
  }, [sat, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !deliveryRadiusKm || deliveryRadiusKm <= 0) return;
    const src = map.getSource("console-radius") as maplibregl.GeoJSONSource | undefined;
    const data = buildCircleGeoJson(live.lat, live.lng, deliveryRadiusKm);
    if (src) {
      src.setData(data);
    } else {
      map.addSource("console-radius", { type: "geojson", data });
      map.addLayer({ id: "console-radius-fill", type: "fill", source: "console-radius", paint: { "fill-color": "#d4af37", "fill-opacity": 0.1 } });
      map.addLayer({ id: "console-radius-line", type: "line", source: "console-radius", paint: { "line-color": "#d4af37", "line-width": 1.5, "line-dasharray": [3, 2] } });
    }
  }, [deliveryRadiusKm, live.lat, live.lng, ready]);

  function useGps() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        if (mapRef.current) {
          programmaticRef.current = true;
          mapRef.current.flyTo({ center: [lng, lat], zoom: 17, duration: 550 });
        }
        cbRef.current(lat, lng);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  return (
    <div style={{ position: "relative", width: "100%", height: 240, borderRadius: 10, overflow: "hidden", border: "1px solid var(--np-border)", background: "#14171c" }}>
      <div ref={containerRef} style={{ width: "100%", height: "100%" }} />
      <div
        aria-hidden
        style={{
          pointerEvents: "none",
          position: "absolute",
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -100%)",
          zIndex: 10,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        <div style={{ width: 26, height: 26, borderRadius: "50%", background: "#b83227", border: "2px solid #fff", boxShadow: "0 3px 10px rgba(0,0,0,0.45)" }} />
        <div style={{ width: 2, height: 8, background: "#fff" }} />
      </div>
      <div style={{ position: "absolute", top: 8, left: 8, zIndex: 20, display: "flex", gap: 4 }}>
        <button type="button" className="btn btn-sm" style={{ background: sat ? "#111827" : "rgba(17,24,39,0.7)", color: "#fff", border: "1px solid rgba(255,255,255,0.2)" }} onClick={() => setSat(true)}>
          Satélite
        </button>
        <button type="button" className="btn btn-sm" style={{ background: !sat ? "#111827" : "rgba(17,24,39,0.7)", color: "#fff", border: "1px solid rgba(255,255,255,0.2)" }} onClick={() => setSat(false)}>
          Mapa
        </button>
      </div>
      <div style={{ position: "absolute", top: 8, right: 8, zIndex: 20 }}>
        <button type="button" className="btn btn-sm" style={{ background: "#111827", color: "#fff", border: "1px solid rgba(255,255,255,0.2)" }} onClick={useGps} disabled={locating}>
          {locating ? "A localizar…" : "📍 GPS"}
        </button>
      </div>
      <div
        style={{
          pointerEvents: "none",
          position: "absolute",
          bottom: 8,
          left: 8,
          zIndex: 20,
          padding: "4px 8px",
          borderRadius: 6,
          background: "rgba(17,24,39,0.85)",
          color: "#f8fafc",
          fontSize: 11,
        }}
      >
        Arraste ou toque para posicionar a loja · {live.lat.toFixed(5)}, {live.lng.toFixed(5)}
        {deliveryRadiusKm ? ` · Raio ${deliveryRadiusKm} km` : ""}
      </div>
    </div>
  );
}
