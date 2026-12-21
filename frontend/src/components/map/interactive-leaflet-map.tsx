"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { MapMarkerItem } from "@/lib/api";
import { formatXaf } from "@/components/billing/billing-helpers";

export interface RouteInfo {
  distanceKm: number;
  durationMin: number;
  originLabel: string;
  destinationTitle: string;
}

interface InteractiveLeafletMapProps {
  locale: string;
  markers: MapMarkerItem[];
  selected: MapMarkerItem | null;
  routeTarget: MapMarkerItem | null;
  routeOrigin: { lat: number; lng: number; label: string } | null;
  onSelect: (marker: MapMarkerItem) => void;
  onRouteInfo: (info: RouteInfo | null) => void;
  onRouteError: (msg: string | null) => void;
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

function extractPolygonLatLngs(
  geojson: Record<string, unknown> | null | undefined,
): Array<[number, number]> | null {
  if (!geojson) return null;
  const coords = geojson.coordinates;
  if (!Array.isArray(coords) || !Array.isArray(coords[0])) return null;
  const ring = coords[0] as unknown[];
  const pts: Array<[number, number]> = [];
  for (const pair of ring) {
    if (Array.isArray(pair) && pair.length >= 2) {
      const lng = Number(pair[0]);
      const lat = Number(pair[1]);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        pts.push([lat, lng]);
      }
    }
  }
  return pts.length >= 3 ? pts : null;
}

export default function InteractiveLeafletMap({
  locale,
  markers,
  selected,
  routeTarget,
  routeOrigin,
  onSelect,
  onRouteInfo,
  onRouteError,
}: InteractiveLeafletMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [4.0511, 9.7085],
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      routeLayerRef.current = null;
    };
  }, []);

  // Render markers & polygons
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (markers.length === 0) return;

    const bounds = L.latLngBounds([]);

    for (const item of markers) {
      const pos: [number, number] = [item.latitude, item.longitude];
      bounds.extend(pos);

      const color = markerColor(item);
      const isSelected = selected?.kind === item.kind && selected?.id === item.id;

      const circle = L.circleMarker(pos, {
        radius: isSelected ? 12 : item.kind === "service" ? 10 : 8.5,
        fillColor: color,
        color: isSelected ? "#111827" : "#ffffff",
        weight: isSelected ? 3 : 2,
        opacity: 1,
        fillOpacity: 0.92,
      });

      const priceHtml =
        item.kind === "property" &&
        (item.reference_sale_price_xaf || item.reference_rent_xaf)
          ? `<div style="font-weight:700;color:#044a22;margin-top:4px">${escapeHtml(
              item.reference_sale_price_xaf
                ? formatXaf(item.reference_sale_price_xaf)
                : `${formatXaf(item.reference_rent_xaf ?? 0)} / mois`,
            )}</div>`
          : "";

      const propLink =
        item.kind === "property"
          ? `<a href="/${escapeHtml(locale)}/properties/${item.id}" style="color:#044a22;font-weight:600;text-decoration:underline">${
              locale === "fr" ? "Fiche bien" : "Details"
            }</a>`
          : "";

      circle.bindPopup(
        `<div style="font-family:system-ui,sans-serif;min-width:180px;line-height:1.4">
          <div style="font-weight:700;font-size:13px;color:#111827">${escapeHtml(item.title)}</div>
          <div style="font-size:11px;color:#6b7280">${escapeHtml(item.reference)} · ${escapeHtml(
            [item.district, item.city].filter(Boolean).join(", "),
          )}</div>
          ${item.area_sqm ? `<div style="font-size:11px;color:#374151;margin-top:2px">${item.area_sqm} m²</div>` : ""}
          ${priceHtml}
          ${propLink ? `<div style="margin-top:6px;font-size:11px">${propLink}</div>` : ""}
        </div>`,
      );

      circle.on("click", () => {
        onSelect(item);
      });

      circle.addTo(layer);

      const poly = extractPolygonLatLngs(item.parcel_geojson);
      if (poly) {
        L.polygon(poly, {
          color,
          weight: 2,
          fillColor: color,
          fillOpacity: 0.2,
        }).addTo(layer);
      }
    }

    if (!routeTarget) {
      if (markers.length === 1) {
        map.setView([markers[0].latitude, markers[0].longitude], 15);
      } else if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [44, 44], maxZoom: 15 });
      }
    }
  }, [markers, selected, locale, onSelect, routeTarget]);

  // Center on selected marker when no route is active
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selected || routeTarget) return;
    map.panTo([selected.latitude, selected.longitude]);
  }, [selected, routeTarget]);

  // Draw driving route directly on map using OSRM (free, no key needed)
  useEffect(() => {
    const map = mapRef.current;
    const routeLayer = routeLayerRef.current;
    if (!map || !routeLayer) return;

    routeLayer.clearLayers();
    if (!routeTarget || !routeOrigin) {
      onRouteInfo(null);
      return;
    }

    const controller = new AbortController();
    const url = `https://router.project-osrm.org/route/v1/driving/${routeOrigin.lng},${routeOrigin.lat};${routeTarget.longitude},${routeTarget.latitude}?overview=full&geometries=geojson`;

    fetch(url, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error("OSRM error");
        return res.json() as Promise<{
          routes?: Array<{
            distance: number;
            duration: number;
            geometry: { coordinates: Array<[number, number]> };
          }>;
        }>;
      })
      .then((json) => {
        const route = json.routes?.[0];
        if (!route || !route.geometry?.coordinates?.length) {
          throw new Error("No route found");
        }

        const latLngs: Array<[number, number]> = route.geometry.coordinates.map(
          ([lng, lat]) => [lat, lng],
        );

        // Origin marker
        L.circleMarker([routeOrigin.lat, routeOrigin.lng], {
          radius: 9,
          fillColor: "#2563eb",
          color: "#ffffff",
          weight: 2.5,
          fillOpacity: 1,
        })
          .bindTooltip(routeOrigin.label, { permanent: false, direction: "top" })
          .addTo(routeLayer);

        // Main route polyline
        const line = L.polyline(latLngs, {
          color: "#044a22",
          weight: 5,
          opacity: 0.9,
          lineJoin: "round",
        }).addTo(routeLayer);

        // Destination pulse marker
        L.circleMarker([routeTarget.latitude, routeTarget.longitude], {
          radius: 12,
          fillColor: "#dc2626",
          color: "#ffffff",
          weight: 3,
          fillOpacity: 0.95,
        })
          .bindTooltip(routeTarget.title, { permanent: false, direction: "top" })
          .addTo(routeLayer);

        map.fitBounds(line.getBounds(), { padding: [50, 50] });

        onRouteError(null);
        onRouteInfo({
          distanceKm: Math.round((route.distance / 1000) * 10) / 10,
          durationMin: Math.max(1, Math.round(route.duration / 60)),
          originLabel: routeOrigin.label,
          destinationTitle: routeTarget.title,
        });
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        // Fallback straight dashed line so user still sees direction on map
        const straight = L.polyline(
          [
            [routeOrigin.lat, routeOrigin.lng],
            [routeTarget.latitude, routeTarget.longitude],
          ],
          {
            color: "#d97706",
            weight: 3,
            dashArray: "8, 8",
          },
        ).addTo(routeLayer);
        map.fitBounds(straight.getBounds(), { padding: [50, 50] });
        onRouteError(
          locale === "fr"
            ? "Service de routage OSRM indisponible : tracé direct affiché."
            : "OSRM routing service unavailable: showing direct line.",
        );
      });

    return () => controller.abort();
  }, [routeTarget, routeOrigin, locale, onRouteInfo, onRouteError]);

  return (
    <div
      ref={containerRef}
      className="z-0 h-[460px] w-full bg-gray-100 dark:bg-gray-900"
    />
  );
}
