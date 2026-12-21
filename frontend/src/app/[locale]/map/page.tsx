"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  Building2,
  Compass,
  ExternalLink,
  Layers,
  MapPin,
  Navigation,
  Plus,
  Route,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { formatXaf } from "@/components/billing/billing-helpers";
import type { RouteInfo } from "@/components/map/interactive-leaflet-map";
import { Alert } from "@/components/ui/alert";

const InteractiveLeafletMap = dynamic(
  () => import("@/components/map/interactive-leaflet-map"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[460px] w-full items-center justify-center bg-gray-100 text-sm text-gray-500 dark:bg-gray-900">
        Chargement de la carte...
      </div>
    ),
  },
);
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  apiFetch,
  type MapMarkerItem,
  type MapMarkersResponse,
} from "@/lib/api";
import { CAMEROON_CITY_NAMES } from "@/lib/cameroon-locations";
import { cn } from "@/lib/utils";

const STATUS_DOT: Record<string, string> = {
  available: "bg-success-500",
  reserved: "bg-warning-500",
  rented: "bg-brand-600",
  sold: "bg-error-500",
  for_sale: "bg-brand-500",
  under_construction: "bg-warning-600",
  active: "bg-brand-700",
};

const SERVICE_TYPE_LABELS: Record<string, { fr: string; en: string }> = {
  headquarters: { fr: "Siège social", en: "Headquarters" },
  agency: { fr: "Agence", en: "Agency" },
  sales_office: { fr: "Bureau commercial", en: "Sales office" },
  warehouse: { fr: "Entrepôt", en: "Warehouse" },
  partner_office: { fr: "Partenaire", en: "Partner office" },
};

export default function MapPage() {
  const locale = useLocale();
  const t = useTranslations();

  const [data, setData] = useState<MapMarkersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [ownershipFilter, setOwnershipFilter] = useState("");
  const [showServices, setShowServices] = useState(true);
  const [showZones, setShowZones] = useState(true);

  const [selected, setSelected] = useState<MapMarkerItem | null>(null);
  const [routeTarget, setRouteTarget] = useState<MapMarkerItem | null>(null);
  const [routeOrigin, setRouteOrigin] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [routeInfo, setRouteInfo] = useState<RouteInfo | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [routingLoading, setRoutingLoading] = useState(false);

  // Service modal
  const [modalOpen, setModalOpen] = useState(false);
  const [sName, setSName] = useState("");
  const [sType, setSType] = useState("agency");
  const [sCity, setSCity] = useState("Douala");
  const [sDistrict, setSDistrict] = useState("");
  const [sAddress, setSAddress] = useState("");
  const [sPhone, setSPhone] = useState("");
  const [sLat, setSLat] = useState("4.0511");
  const [sLng, setSLng] = useState("9.7085");
  const [saving, setSaving] = useState(false);

  const handleDrawRoute = useCallback(
    (target: MapMarkerItem) => {
      setRoutingLoading(true);
      setRouteError(null);
      setRouteTarget(target);

      const fallbackOrigin = {
        lat: 4.0511,
        lng: 9.7085,
        label: locale === "fr" ? "Douala (centre)" : "Douala (center)",
      };

      if (!navigator.geolocation) {
        setRouteOrigin(fallbackOrigin);
        setRoutingLoading(false);
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setRouteOrigin({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            label: locale === "fr" ? "Ma position GPS" : "My GPS position",
          });
          setRoutingLoading(false);
        },
        () => {
          setRouteOrigin(fallbackOrigin);
          setRoutingLoading(false);
        },
        { enableHighAccuracy: true, timeout: 6000 },
      );
    },
    [locale],
  );

  const clearRoute = useCallback(() => {
    setRouteTarget(null);
    setRouteOrigin(null);
    setRouteInfo(null);
    setRouteError(null);
  }, []);

  const loadMarkers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (cityFilter) qs.set("city", cityFilter);
      if (typeFilter) qs.set("property_type", typeFilter);
      if (statusFilter) qs.set("status", statusFilter);
      if (ownershipFilter) qs.set("ownership_type", ownershipFilter);
      qs.set("include_services", showServices ? "1" : "0");
      qs.set("include_zones", showZones ? "1" : "0");
      const res = await apiFetch<MapMarkersResponse>(`/map/markers?${qs.toString()}`);
      setData(res);
      if (res.markers.length > 0 && !selected) {
        setSelected(res.markers[0]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur de chargement");
    } finally {
      setLoading(false);
    }
  }, [search, cityFilter, typeFilter, statusFilter, ownershipFilter, showServices, showZones, selected]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadMarkers();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadMarkers]);

  function captureGps() {
    if (!navigator.geolocation) {
      setError(locale === "fr" ? "Géolocalisation non disponible." : "Geolocation unavailable.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSLat(pos.coords.latitude.toFixed(6));
        setSLng(pos.coords.longitude.toFixed(6));
      },
      () => {
        setError(locale === "fr" ? "Impossible de récupérer la position." : "Unable to get GPS position.");
      },
    );
  }

  async function handleSaveService(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch("/map/services", {
        method: "POST",
        body: JSON.stringify({
          name: sName.trim(),
          type: sType,
          city: sCity,
          district: sDistrict.trim() || null,
          address: sAddress.trim() || null,
          phone: sPhone.trim() || null,
          latitude: Number(sLat),
          longitude: Number(sLng),
        }),
      });
      setModalOpen(false);
      setSName("");
      setSDistrict("");
      setSAddress("");
      setSPhone("");
      setNotice(locale === "fr" ? "Point de service ajouté." : "Service location added.");
      await loadMarkers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteService(id: number) {
    if (!window.confirm(locale === "fr" ? "Supprimer ce point de service ?" : "Delete this service location?")) {
      return;
    }
    try {
      await apiFetch(`/map/services/${id}`, { method: "DELETE" });
      setSelected(null);
      await loadMarkers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    }
  }

  const markers = data?.markers ?? [];

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              {t("map.title")}
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {t("map.subtitle")}
            </p>
          </div>
          <Button onClick={() => setModalOpen(true)} className="gap-1.5">
            <Plus className="h-4 w-4" />
            {t("map.addService")}
          </Button>
        </div>

        {error && <Alert variant="error">{error}</Alert>}
        {notice && <Alert variant="success">{notice}</Alert>}

        {/* KPIs */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
            <p className="text-xs uppercase text-gray-500">{locale === "fr" ? "Biens géolocalisés" : "Mapped properties"}</p>
            <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">{data?.summary.properties_count ?? 0}</p>
          </div>
          <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
            <p className="text-xs uppercase text-gray-500">{locale === "fr" ? "Agences & services" : "Offices & services"}</p>
            <p className="mt-1 text-2xl font-bold text-brand-700 dark:text-brand-400">{data?.summary.services_count ?? 0}</p>
          </div>
          <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
            <p className="text-xs uppercase text-gray-500">{locale === "fr" ? "Zones commerciales" : "Commercial zones"}</p>
            <p className="mt-1 text-2xl font-bold text-success-600">{data?.summary.zones_count ?? 0}</p>
          </div>
          <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
            <p className="text-xs uppercase text-gray-500">{locale === "fr" ? "Biens sans GPS" : "Missing GPS"}</p>
            <p className="mt-1 text-2xl font-bold text-warning-600">{data?.summary.unmapped_properties_count ?? 0}</p>
          </div>
        </div>

        {/* Filters */}
        <div className="grid gap-3 rounded-2xl border border-gray-100 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6 dark:border-gray-800 dark:bg-gray-900">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-gray-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={locale === "fr" ? "Quartier, titre foncier, bien..." : "District, land title, property..."}
              className="pl-9"
            />
          </div>
          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
          >
            <option value="">{locale === "fr" ? "Toutes villes" : "All cities"}</option>
            {CAMEROON_CITY_NAMES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
          >
            <option value="">{locale === "fr" ? "Tous types" : "All types"}</option>
            <option value="land">{locale === "fr" ? "Terrain" : "Land"}</option>
            <option value="house">{locale === "fr" ? "Maison" : "House"}</option>
            <option value="building">{locale === "fr" ? "Immeuble" : "Building"}</option>
            <option value="apartment">{locale === "fr" ? "Appartement" : "Apartment"}</option>
            <option value="commercial">{locale === "fr" ? "Commercial" : "Commercial"}</option>
            <option value="warehouse">{locale === "fr" ? "Entrepôt" : "Warehouse"}</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
          >
            <option value="">{locale === "fr" ? "Tous statuts" : "All statuses"}</option>
            <option value="available">{locale === "fr" ? "Disponible" : "Available"}</option>
            <option value="reserved">{locale === "fr" ? "Réservé" : "Reserved"}</option>
            <option value="rented">{locale === "fr" ? "Loué" : "Rented"}</option>
            <option value="for_sale">{locale === "fr" ? "À vendre" : "For sale"}</option>
            <option value="sold">{locale === "fr" ? "Vendu" : "Sold"}</option>
            <option value="under_construction">{locale === "fr" ? "En chantier" : "Under construction"}</option>
          </select>
          <select
            value={ownershipFilter}
            onChange={(e) => setOwnershipFilter(e.target.value)}
            className="h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
          >
            <option value="">{locale === "fr" ? "Propre & Mandat" : "Owned & Managed"}</option>
            <option value="own">{locale === "fr" ? "Patrimoine propre" : "Owned"}</option>
            <option value="mandate">{locale === "fr" ? "Sous mandat" : "Mandate"}</option>
          </select>
          <div className="flex flex-wrap items-center gap-4 text-xs text-gray-600 sm:col-span-2 lg:col-span-6 dark:text-gray-300">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input type="checkbox" checked={showServices} onChange={(e) => setShowServices(e.target.checked)} />
              <Building2 className="h-3.5 w-3.5 text-brand-600" />
              {locale === "fr" ? "Afficher agences & services" : "Show offices & services"}
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input type="checkbox" checked={showZones} onChange={(e) => setShowZones(e.target.checked)} />
              <Layers className="h-3.5 w-3.5 text-success-600" />
              {locale === "fr" ? "Afficher zones commerciales" : "Show commercial zones"}
            </label>
            <span className="ml-auto rounded-full bg-success-50 px-2.5 py-0.5 text-[11px] font-medium text-success-700">
              {locale === "fr"
                ? "Carte interactive OpenStreetMap + Itinéraire intégré (OSRM)"
                : "Interactive OpenStreetMap + In-map routing (OSRM)"}
            </span>
          </div>
        </div>

        {/* Map + List */}
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Sidebar Markers List */}
          <div className="flex max-h-[600px] flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
            <div className="border-b border-gray-100 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:border-gray-800">
              {markers.length} {locale === "fr" ? "point(s) affiché(s)" : "marker(s)"}
            </div>
            <div className="flex-1 divide-y divide-gray-100 overflow-y-auto dark:divide-gray-800">
              {loading ? (
                <div className="p-6 text-center text-sm text-gray-500">{t("common.loading")}</div>
              ) : markers.length === 0 ? (
                <div className="p-6 text-center text-sm text-gray-500">
                  <MapPin className="mx-auto mb-2 h-7 w-7 text-gray-300" />
                  {locale === "fr" ? "Aucun point géolocalisé pour ces filtres." : "No geolocated markers found."}
                </div>
              ) : (
                markers.map((m) => {
                  const isActive = selected?.kind === m.kind && selected?.id === m.id;
                  return (
                    <button
                      key={`${m.kind}-${m.id}`}
                      type="button"
                      onClick={() => setSelected(m)}
                      className={cn(
                        "w-full p-4 text-left transition hover:bg-gray-50 dark:hover:bg-gray-800/50",
                        isActive && "bg-brand-50/60 dark:bg-brand-500/10",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", STATUS_DOT[m.status] ?? "bg-gray-400")} />
                          <span className="text-sm font-semibold text-gray-900 dark:text-white">{m.title}</span>
                        </div>
                        <Badge variant={m.kind === "service" ? "brand" : m.kind === "zone" ? "success" : "neutral"}>
                          {m.kind === "service" ? "Service" : m.kind === "zone" ? "Zone" : m.category}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-gray-500">
                        {m.reference} · {[m.district, m.city].filter(Boolean).join(", ") || "—"}
                      </p>
                      {m.kind === "property" && (m.reference_sale_price_xaf || m.reference_rent_xaf) && (
                        <p className="mt-1 font-mono text-xs font-semibold text-brand-700 dark:text-brand-300">
                          {m.reference_sale_price_xaf ? formatXaf(m.reference_sale_price_xaf) : `${formatXaf(m.reference_rent_xaf ?? 0)} / mois`}
                        </p>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Map Canvas + Selected Card */}
          <div className="space-y-4 lg:col-span-2">
            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-gray-100 shadow-xs dark:border-gray-800 dark:bg-gray-900">
              <InteractiveLeafletMap
                locale={locale}
                markers={markers}
                selected={selected}
                routeTarget={routeTarget}
                routeOrigin={routeOrigin}
                onSelect={setSelected}
                onRouteInfo={setRouteInfo}
                onRouteError={setRouteError}
              />
              {(routeInfo || routeError || routingLoading) && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-100 bg-brand-50 px-4 py-2.5 text-xs text-brand-900 dark:border-brand-500/20 dark:bg-brand-500/10 dark:text-brand-200">
                  <div className="flex items-center gap-2">
                    <Route className="h-4 w-4 text-brand-700 dark:text-brand-300" />
                    {routingLoading ? (
                      <span>{locale === "fr" ? "Calcul de l'itinéraire en cours..." : "Calculating route..."}</span>
                    ) : routeInfo ? (
                      <span>
                        <strong>{routeInfo.originLabel}</strong> → <strong>{routeInfo.destinationTitle}</strong> ·{" "}
                        <span className="font-mono font-bold">{routeInfo.distanceKm} km</span> ·{" "}
                        <span className="font-mono font-bold">~{routeInfo.durationMin} min</span>
                      </span>
                    ) : (
                      <span className="text-warning-700 dark:text-warning-400">{routeError}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={clearRoute}
                    className="rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-gray-700 shadow-xs hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-200"
                  >
                    {locale === "fr" ? "Effacer l'itinéraire" : "Clear route"}
                  </button>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-4 border-t border-gray-100 bg-white px-4 py-2 text-[11px] text-gray-600 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#16a34a]" />{locale === "fr" ? "Disponible" : "Available"}</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#d97706]" />{locale === "fr" ? "Réservé / Chantier" : "Reserved / Build"}</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#2563eb]" />{locale === "fr" ? "Loué / À vendre" : "Rented / For sale"}</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#dc2626]" />{locale === "fr" ? "Vendu" : "Sold"}</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#044a22]" />{locale === "fr" ? "Agence / Service" : "Office / Service"}</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#0d9488]" />{locale === "fr" ? "Zone commerciale" : "Zone"}</span>
              </div>
            </div>

            {selected && (
              <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-bold text-gray-900 dark:text-white">{selected.title}</h3>
                      <Badge variant={selected.kind === "service" ? "brand" : selected.kind === "zone" ? "success" : "neutral"}>
                        {selected.reference}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-gray-500">
                      {[selected.address, selected.district, selected.city].filter(Boolean).join(" · ") || "—"}
                    </p>
                    <p className="mt-1 font-mono text-xs text-gray-400">
                      GPS : {selected.latitude.toFixed(6)}, {selected.longitude.toFixed(6)}
                      {selected.area_sqm ? ` · ${selected.area_sqm} m²` : ""}
                      {selected.land_title_number ? ` · TF : ${selected.land_title_number}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={() => handleDrawRoute(selected)}
                      className="gap-1.5"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      {locale === "fr" ? "Tracer l'itinéraire" : "Show route"}
                    </Button>
                    {selected.kind === "property" && (
                      <Link
                        href={`/${locale}/properties/${selected.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        {locale === "fr" ? "Fiche bien" : "Property detail"}
                      </Link>
                    )}
                    {selected.kind === "service" && (
                      <Button size="sm" variant="outline" onClick={() => void handleDeleteService(selected.id)} className="gap-1 text-error-600">
                        <Trash2 className="h-3.5 w-3.5" />
                        {locale === "fr" ? "Supprimer" : "Delete"}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add Service Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl dark:bg-gray-900">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">{t("map.addService")}</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveService} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                  {locale === "fr" ? "Nom de l'agence / service *" : "Office / service name *"}
                </label>
                <Input required value={sName} onChange={(e) => setSName(e.target.value)} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">Type</label>
                  <select value={sType} onChange={(e) => setSType(e.target.value)} className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white">
                    {Object.entries(SERVICE_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{locale === "fr" ? v.fr : v.en}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">{locale === "fr" ? "Ville" : "City"}</label>
                  <select value={sCity} onChange={(e) => setSCity(e.target.value)} className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white">
                    {CAMEROON_CITY_NAMES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">{locale === "fr" ? "Quartier" : "District"}</label>
                  <Input value={sDistrict} onChange={(e) => setSDistrict(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">{locale === "fr" ? "Téléphone" : "Phone"}</label>
                  <Input value={sPhone} onChange={(e) => setSPhone(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium uppercase text-gray-500">{locale === "fr" ? "Adresse / Repère" : "Address / Landmark"}</label>
                <Input value={sAddress} onChange={(e) => setSAddress(e.target.value)} />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">Latitude *</label>
                  <Input required value={sLat} onChange={(e) => setSLat(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">Longitude *</label>
                  <Input required value={sLng} onChange={(e) => setSLng(e.target.value)} />
                </div>
                <div className="flex items-end">
                  <Button type="button" variant="outline" onClick={captureGps} className="w-full gap-1.5">
                    <Compass className="h-4 w-4" />
                    GPS
                  </Button>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  {locale === "fr" ? "Annuler" : "Cancel"}
                </Button>
                <Button type="submit" isLoading={saving}>
                  {locale === "fr" ? "Enregistrer" : "Save"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
