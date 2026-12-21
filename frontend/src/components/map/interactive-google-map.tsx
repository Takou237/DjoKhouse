"use client";

import { useEffect, useRef, useState } from "react";
import type { MapMarkerItem } from "@/lib/api";
import { formatXaf } from "@/components/billing/billing-helpers";

interface InteractiveGoogleMapProps {
  apiKey: string;
  locale: string;
  markers: MapMarkerItem[];
  selected: MapMarkerItem | null;
  onSelect: (marker: MapMarkerItem) => void;
}

interface GoogleMapsApi {
  maps: {
    Map: new (el: HTMLElement, opts: Record<string, unknown>) => GoogleMapInstance;
    Marker: new (opts: Record<string, unknown>) => GoogleMarkerInstance;
    Polygon: new (opts: Record<string, unknown>) => GooglePolygonInstance;
    InfoWindow: new (opts?: Record<string, unknown>) => GoogleInfoWindowInstance;
    LatLngBounds: new () => GoogleBoundsInstance;
    SymbolPath: { CIRCLE: number };
  };
}

interface GoogleMapInstance {
  panTo: (pos: { lat: number; lng: number }) => void;
  setZoom: (zoom: number) => void;
  fitBounds: (bounds: GoogleBoundsInstance, padding?: number) => void;
  getZoom: () => number | undefined;
}

interface GoogleMarkerInstance {
  setMap: (map: GoogleMapInstance | null) => void;
  addListener: (event: string, cb: () => void) => void;
}

interface GooglePolygonInstance {
  setMap: (map: GoogleMapInstance | null) => void;
}

interface GoogleInfoWindowInstance {
  setContent: (html: string) => void;
  open: (opts: { anchor: GoogleMarkerInstance; map: GoogleMapInstance }) => void;
  close: () => void;
}

interface GoogleBoundsInstance {
  extend: (pos: { lat: number; lng: number }) => void;
}

function getGoogle(): GoogleMapsApi | undefined {
  return (window as unknown as { google?: GoogleMapsApi }).google;
}

function markerColor(m: MapMarkerItem): string {
  if (m.kind === "service") return "#044a22";
  if (m.kind === "zone") return "#0d9488";
  switch (m.status) {
    case "available":
      return "#16a34a";
    case "reserved":
    case "under_construction":
      return "#d97706";
    case "rented":
    case "for_sale":
      return "#2563eb";
    case "sold":
      return "#dc2626";
    default:
      return "#475569";
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function loadGoogleMapsScript(apiKey: string): Promise<GoogleMapsApi> {
  const existing = getGoogle();
  if (existing?.maps?.Map) {
    return Promise.resolve(existing);
  }

  return new Promise((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-djokhouse-gmaps="1"]',
    );
    if (existingScript) {
      existingScript.addEventListener("load", () => {
        const g = getGoogle();
        if (g?.maps?.Map) resolve(g);
        else reject(new Error("Google Maps unavailable"));
      });
      existingScript.addEventListener("error", () => reject(new Error("Google Maps load error")));
      return;
    }

    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`;
    script.async = true;
    script.defer = true;
    script.dataset.djokhouseGmaps = "1";
    script.onload = () => {
      const g = getGoogle();
      if (g?.maps?.Map) resolve(g);
      else reject(new Error("Google Maps unavailable"));
    };
    script.onerror = () => reject(new Error("Google Maps load error"));
    document.head.appendChild(script);
  });
}

function extractPolygonPaths(geojson: Record<string, unknown> | null | undefined): Array<{ lat: number; lng: number }> | null {
  if (!geojson) return null;
  const coords = geojson.coordinates;
  if (!Array.isArray(coords) || !Array.isArray(coords[0])) return null;
  const ring = coords[0] as unknown[];
  const pts: Array<{ lat: number; lng: number }> = [];
  for (const pair of ring) {
    if (Array.isArray(pair) && pair.length >= 2) {
      const lng = Number(pair[0]);
      const lat = Number(pair[1]);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        pts.push({ lat, lng });
      }
    }
  }
  return pts.length >= 3 ? pts : null;
}

export function InteractiveGoogleMap({
  apiKey,
  locale,
  markers,
  selected,
  onSelect,
}: InteractiveGoogleMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<GoogleMapInstance | null>(null);
  const markerObjsRef = useRef<GoogleMarkerInstance[]>([]);
  const polygonObjsRef = useRef<GooglePolygonInstance[]>([]);
  const infoWindowRef = useRef<GoogleInfoWindowInstance | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadGoogleMapsScript(apiKey)
      .then((g) => {
        if (!active || !containerRef.current) return;
        if (!mapRef.current) {
          mapRef.current = new g.maps.Map(containerRef.current, {
            center: { lat: 4.0511, lng: 9.7085 },
            zoom: 12,
            mapTypeControl: true,
            streetViewControl: false,
            fullscreenControl: true,
          });
          infoWindowRef.current = new g.maps.InfoWindow();
        }
        setReady(true);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [apiKey]);

  useEffect(() => {
    if (!ready || !mapRef.current) return;
    const g = getGoogle();
    if (!g?.maps) return;

    // Clean previous markers and polygons
    for (const m of markerObjsRef.current) m.setMap(null);
    markerObjsRef.current = [];
    for (const p of polygonObjsRef.current) p.setMap(null);
    polygonObjsRef.current = [];

    if (markers.length === 0) return;

    const bounds = new g.maps.LatLngBounds();

    for (const item of markers) {
      const pos = { lat: item.latitude, lng: item.longitude };
      bounds.extend(pos);

      const color = markerColor(item);
      const marker = new g.maps.Marker({
        position: pos,
        map: mapRef.current,
        title: item.title,
        icon: {
          path: g.maps.SymbolPath.CIRCLE,
          fillColor: color,
          fillOpacity: 0.95,
          strokeColor: "#ffffff",
          strokeWeight: 2,
          scale: item.kind === "service" ? 11 : item.kind === "zone" ? 10 : 8.5,
        },
      });

      marker.addListener("click", () => {
        onSelect(item);
        const priceHtml =
          item.kind === "property" && (item.reference_sale_price_xaf || item.reference_rent_xaf)
            ? `<div style="font-weight:700;color:#044a22;margin-top:4px">${escapeHtml(
                item.reference_sale_price_xaf
                  ? formatXaf(item.reference_sale_price_xaf)
                  : `${formatXaf(item.reference_rent_xaf ?? 0)} / mois`,
              )}</div>`
            : "";
        const propLink =
          item.kind === "property"
            ? `<a href="/${escapeHtml(locale)}/properties/${item.id}" style="color:#044a22;font-weight:600;margin-right:10px;text-decoration:underline">${
                locale === "fr" ? "Fiche bien" : "Details"
              }</a>`
            : "";
        const dirLink = `<a href="https://www.google.com/maps/dir/?api=1&destination=${item.latitude},${item.longitude}" target="_blank" rel="noreferrer" style="color:#2563eb;font-weight:600;text-decoration:underline">${
          locale === "fr" ? "Itinéraire" : "Directions"
        }</a>`;

        infoWindowRef.current?.setContent(
          `<div style="font-family:system-ui,sans-serif;min-width:190px;line-height:1.4">
            <div style="font-weight:700;font-size:13px;color:#111827">${escapeHtml(item.title)}</div>
            <div style="font-size:11px;color:#6b7280">${escapeHtml(item.reference)} · ${escapeHtml(
              [item.district, item.city].filter(Boolean).join(", "),
            )}</div>
            ${item.area_sqm ? `<div style="font-size:11px;color:#374151;margin-top:2px">${item.area_sqm} m²</div>` : ""}
            ${priceHtml}
            <div style="margin-top:6px;font-size:11px">${propLink}${dirLink}</div>
          </div>`,
        );
        if (mapRef.current) {
          infoWindowRef.current?.open({ anchor: marker, map: mapRef.current });
        }
      });

      markerObjsRef.current.push(marker);

      const polyPath = extractPolygonPaths(item.parcel_geojson);
      if (polyPath) {
        const polygon = new g.maps.Polygon({
          paths: polyPath,
          strokeColor: color,
          strokeOpacity: 0.9,
          strokeWeight: 2,
          fillColor: color,
          fillOpacity: 0.22,
          map: mapRef.current,
        });
        polygonObjsRef.current.push(polygon);
      }
    }

    if (markers.length === 1) {
      mapRef.current.panTo({ lat: markers[0].latitude, lng: markers[0].longitude });
      mapRef.current.setZoom(15);
    } else {
      mapRef.current.fitBounds(bounds, 48);
    }
  }, [ready, markers, locale, onSelect]);

  useEffect(() => {
    if (!ready || !mapRef.current || !selected) return;
    mapRef.current.panTo({ lat: selected.latitude, lng: selected.longitude });
    const z = mapRef.current.getZoom() ?? 12;
    if (z < 14) mapRef.current.setZoom(15);
  }, [ready, selected]);

  if (failed) {
    const focusLat = selected?.latitude ?? 4.0511;
    const focusLng = selected?.longitude ?? 9.7085;
    return (
      <div className="relative">
        <iframe
          title="Google Maps DjoKhouse"
          src={`https://maps.google.com/maps?q=${focusLat},${focusLng}&z=${selected ? 15 : 12}&output=embed`}
          className="h-[460px] w-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
        <div className="bg-warning-50 px-4 py-2 text-xs text-warning-800">
          {locale === "fr"
            ? "Mode aperçu de secours : vérifiez que « Maps JavaScript API » est activée et autorisée pour localhost:3000 dans Google Cloud Console."
            : "Fallback preview mode: ensure 'Maps JavaScript API' is enabled and allowed for localhost:3000 in Google Cloud Console."}
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[460px] w-full bg-gray-100 dark:bg-gray-900">
      <div ref={containerRef} className="h-full w-full" />
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-100/80 text-sm text-gray-500 dark:bg-gray-900/80">
          {locale === "fr" ? "Chargement de Google Maps..." : "Loading Google Maps..."}
        </div>
      )}
    </div>
  );
}
