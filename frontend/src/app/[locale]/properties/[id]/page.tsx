"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  Archive,
  ArrowLeft,
  Building2,
  Clock,
  FileText,
  ImagePlus,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  apiFetch,
  apiUpload,
  ApiError,
  PropertyItem,
  PropertyMediaCategory,
  PropertyStatus,
  PropertyTimelineEvent,
} from "@/lib/api";
import {
  AMENITY_KEYS,
  formatXaf,
  PROPERTY_STATUSES,
  PropertyFormModal,
  PropertyStatusBadge,
} from "@/components/properties/property-helpers";

type TabKey = "overview" | "units" | "media" | "timeline";

const MEDIA_CATEGORIES: PropertyMediaCategory[] = [
  "photo",
  "plan",
  "land_title",
  "certificate",
  "urbanism",
  "diagnostic",
  "other",
];

export default function PropertyDetailPage() {
  const params = useParams<{ id: string }>();
  const propertyId = Number(params.id);
  const t = useTranslations("properties");
  const locale = useLocale();
  const { hasPermission } = useAuth();

  const canUpdate = hasPermission("properties.update");
  const canCreate = hasPermission("properties.create");
  const canArchive = hasPermission("properties.archive");
  const canRestore = hasPermission("properties.restore");

  const [tab, setTab] = useState<TabKey>("overview");
  const [property, setProperty] = useState<PropertyItem | null>(null);
  const [timeline, setTimeline] = useState<PropertyTimelineEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [addUnitOpen, setAddUnitOpen] = useState(false);

  // Status modal
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [newStatus, setNewStatus] = useState<PropertyStatus>("available");
  const [statusReason, setStatusReason] = useState("");

  // Archive modal
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [archiveReason, setArchiveReason] = useState("");

  // Media upload
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaCategory, setMediaCategory] = useState<PropertyMediaCategory>("photo");
  const [mediaTitle, setMediaTitle] = useState("");
  const [mediaPrimary, setMediaPrimary] = useState(false);
  const [uploading, setUploading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [detail, tl] = await Promise.all([
        apiFetch<PropertyItem>(`/properties/${propertyId}`),
        apiFetch<{ events: PropertyTimelineEvent[] }>(`/properties/${propertyId}/timeline`),
      ]);
      setProperty(detail);
      setNewStatus(detail.status);
      setTimeline(tl.events);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur de chargement.");
    } finally {
      setLoading(false);
    }
  }, [propertyId]);

  useEffect(() => {
    if (!Number.isFinite(propertyId)) return;
    const timer = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [propertyId, loadData]);

  async function handleStatusSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/properties/${propertyId}/status`, {
        method: "POST",
        body: JSON.stringify({ status: newStatus, reason: statusReason || null }),
      });
      setStatusModalOpen(false);
      setStatusReason("");
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur statut.");
    }
  }

  async function handleArchiveSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/properties/${propertyId}/archive`, {
        method: "POST",
        body: JSON.stringify({ reason: archiveReason }),
      });
      setArchiveModalOpen(false);
      setArchiveReason("");
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur archivage.");
    }
  }

  async function handleRestore() {
    try {
      await apiFetch(`/properties/${propertyId}/restore`, { method: "POST" });
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur restauration.");
    }
  }

  async function handleMediaUpload(e: FormEvent) {
    e.preventDefault();
    if (!mediaFile) return;
    setUploading(true);
    setError(null);
    const fd = new FormData();
    fd.append("file", mediaFile);
    fd.append("category", mediaCategory);
    if (mediaTitle.trim()) fd.append("title", mediaTitle.trim());
    fd.append("is_primary", mediaPrimary ? "1" : "0");

    try {
      await apiUpload(`/properties/${propertyId}/media`, fd);
      setMediaFile(null);
      setMediaTitle("");
      setMediaPrimary(false);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur upload.");
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteMedia(mediaId: number) {
    try {
      await apiFetch(`/properties/${propertyId}/media/${mediaId}`, { method: "DELETE" });
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur suppression.");
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <Link
          href={`/${locale}/properties`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-brand-600 dark:text-gray-400 dark:hover:text-brand-300"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("title")}
        </Link>

        {error && <Alert variant="error">{error}</Alert>}

        {loading || !property ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-12 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900">
            {locale === "fr" ? "Chargement..." : "Loading..."}
          </div>
        ) : (
          <>
            {/* Header card */}
            <div className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-6 lg:flex-row lg:items-center lg:justify-between dark:border-gray-800 dark:bg-gray-900">
              <div className="flex items-start gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
                  <Building2 className="h-7 w-7" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-brand-700 dark:text-brand-300">
                      {property.reference}
                    </span>
                    <PropertyStatusBadge status={property.status} />
                    <Badge variant="neutral">
                      {property.ownership_type === "own" ? t("own") : t("mandate")}
                    </Badge>
                    {property.deleted_at && <Badge variant="error">Archivé</Badge>}
                  </div>
                  <h1 className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">
                    {property.name}
                  </h1>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400">
                    <MapPin className="h-4 w-4" />
                    {[property.city, property.neighborhood, property.landmark]
                      .filter(Boolean)
                      .join(" • ")}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canUpdate && !property.deleted_at && (
                  <>
                    <Button variant="outline" size="sm" onClick={() => setStatusModalOpen(true)}>
                      {t("changeStatus")}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setEditOpen(true)} className="gap-1.5">
                      <Pencil className="h-3.5 w-3.5" />
                      {locale === "fr" ? "Modifier" : "Edit"}
                    </Button>
                  </>
                )}
                {canArchive && !property.deleted_at && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setArchiveModalOpen(true)}
                    className="gap-1.5 text-error-600 hover:bg-error-50 dark:text-error-400"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    {locale === "fr" ? "Archiver" : "Archive"}
                  </Button>
                )}
                {canRestore && property.deleted_at && (
                  <Button size="sm" onClick={() => void handleRestore()} className="gap-1.5">
                    <RotateCcw className="h-3.5 w-3.5" />
                    {locale === "fr" ? "Restaurer" : "Restore"}
                  </Button>
                )}
              </div>
            </div>

            {/* Segmented tabs */}
            <div className="inline-flex flex-wrap rounded-xl border border-gray-200 bg-white p-1 dark:border-gray-800 dark:bg-gray-900">
              {(
                [
                  { key: "overview", label: t("tabOverview") },
                  { key: "units", label: `${t("tabUnits")} (${property.children?.length ?? 0})` },
                  { key: "media", label: `${t("tabMedia")} (${property.media?.length ?? 0})` },
                  { key: "timeline", label: t("tabTimeline") },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                    tab === item.key
                      ? "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                      : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Tab bodies */}
            {tab === "overview" && (
              <div className="grid gap-6 lg:grid-cols-3">
                <div className="space-y-6 lg:col-span-2">
                  <div className="rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
                    <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                      {locale === "fr" ? "Informations principales" : "Key details"}
                    </h2>
                    <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                      <div>
                        <dt className="text-xs text-gray-500 dark:text-gray-400">Type</dt>
                        <dd className="mt-0.5 text-sm font-medium text-gray-900 dark:text-white">
                          {t(`types.${property.property_type}`)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-gray-500 dark:text-gray-400">
                          {locale === "fr" ? "Surface" : "Area"}
                        </dt>
                        <dd className="mt-0.5 text-sm font-medium text-gray-900 dark:text-white">
                          {property.area_sqm ? `${property.area_sqm} m²` : "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-gray-500 dark:text-gray-400">
                          {locale === "fr" ? "Pièces / Chambres / SDB" : "Rooms / Bed / Bath"}
                        </dt>
                        <dd className="mt-0.5 text-sm font-medium text-gray-900 dark:text-white">
                          {[property.rooms ?? "—", property.bedrooms ?? "—", property.bathrooms ?? "—"].join(" / ")}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-gray-500 dark:text-gray-400">
                          {locale === "fr" ? "Étage" : "Floor"}
                        </dt>
                        <dd className="mt-0.5 text-sm font-medium text-gray-900 dark:text-white">
                          {property.floor ?? "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-gray-500 dark:text-gray-400">
                          {locale === "fr" ? "Titre foncier" : "Land title"}
                        </dt>
                        <dd className="mt-0.5 text-sm font-medium text-gray-900 dark:text-white">
                          {property.land_title_number ?? "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-gray-500 dark:text-gray-400">
                          {locale === "fr" ? "Propriétaire / Mandant" : "Owner"}
                        </dt>
                        <dd className="mt-0.5 text-sm font-medium text-gray-900 dark:text-white">
                          {property.ownership_type === "own"
                            ? "DjoKhouse SARL"
                            : property.owner_name ?? "—"}
                        </dd>
                      </div>
                      {property.latitude !== null && property.longitude !== null && (
                        <div className="sm:col-span-2">
                          <dt className="text-xs text-gray-500 dark:text-gray-400">GPS</dt>
                          <dd className="mt-0.5 font-mono text-xs text-gray-700 dark:text-gray-300">
                            {property.latitude}, {property.longitude}
                          </dd>
                        </div>
                      )}
                    </dl>
                    {property.description && (
                      <p className="mt-5 border-t border-gray-100 pt-4 text-sm text-gray-600 dark:border-gray-800 dark:text-gray-300">
                        {property.description}
                      </p>
                    )}
                  </div>

                  <div className="rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
                    <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                      {locale === "fr" ? "Équipements & réseaux" : "Amenities"}
                    </h2>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {AMENITY_KEYS.map((item) => {
                        const active = Boolean(property.amenities?.[item.key]);
                        return (
                          <Badge key={item.key} variant={active ? "success" : "neutral"}>
                            {locale === "fr" ? item.labelFr : item.labelEn}
                          </Badge>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="space-y-6">
                  <div className="rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
                    <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                      {locale === "fr" ? "Valeurs de référence (XAF)" : "Reference values (XAF)"}
                    </h2>
                    <dl className="mt-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <dt className="text-sm text-gray-500 dark:text-gray-400">
                          {locale === "fr" ? "Loyer mensuel" : "Monthly rent"}
                        </dt>
                        <dd className="text-sm font-semibold text-gray-900 dark:text-white">
                          {formatXaf(property.reference_rent_xaf)}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between">
                        <dt className="text-sm text-gray-500 dark:text-gray-400">
                          {locale === "fr" ? "Charges" : "Charges"}
                        </dt>
                        <dd className="text-sm font-semibold text-gray-900 dark:text-white">
                          {formatXaf(property.monthly_charges_xaf)}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between border-t border-gray-100 pt-3 dark:border-gray-800">
                        <dt className="text-sm text-gray-500 dark:text-gray-400">
                          {locale === "fr" ? "Prix de vente" : "Sale price"}
                        </dt>
                        <dd className="text-sm font-semibold text-brand-700 dark:text-brand-300">
                          {formatXaf(property.reference_sale_price_xaf)}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
              </div>
            )}

            {tab === "units" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                    {t("tabUnits")}
                  </h2>
                  {canCreate && !property.deleted_at && (
                    <Button size="sm" onClick={() => setAddUnitOpen(true)} className="gap-1.5">
                      <Plus className="h-4 w-4" />
                      {t("addUnit")}
                    </Button>
                  )}
                </div>

                {(property.children?.length ?? 0) === 0 ? (
                  <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900">
                    {t("noUnits")}
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {property.children!.map((unit) => (
                      <Link
                        key={unit.id}
                        href={`/${locale}/properties/${unit.id}`}
                        className="rounded-2xl border border-gray-100 bg-white p-4 transition hover:border-brand-200 dark:border-gray-800 dark:bg-gray-900 dark:hover:border-brand-500/40"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-medium text-brand-700 dark:text-brand-300">
                            {unit.reference}
                          </span>
                          <PropertyStatusBadge status={unit.status} />
                        </div>
                        <p className="mt-1.5 font-semibold text-gray-900 dark:text-white">
                          {unit.name}
                        </p>
                        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                          {t(`types.${unit.property_type}`)}
                          {unit.floor ? ` · ${unit.floor}` : ""}
                          {unit.area_sqm ? ` · ${unit.area_sqm} m²` : ""}
                        </p>
                        <p className="mt-2 text-xs font-semibold text-gray-900 dark:text-white">
                          {formatXaf(unit.reference_rent_xaf)}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === "media" && (
              <div className="space-y-6">
                {canUpdate && !property.deleted_at && (
                  <form
                    onSubmit={handleMediaUpload}
                    className="grid gap-3 rounded-2xl border border-gray-100 bg-white p-5 sm:grid-cols-4 sm:items-end dark:border-gray-800 dark:bg-gray-900"
                  >
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                        {locale === "fr" ? "Catégorie" : "Category"}
                      </label>
                      <select
                        value={mediaCategory}
                        onChange={(e) => setMediaCategory(e.target.value as PropertyMediaCategory)}
                        className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                      >
                        {MEDIA_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {t(`mediaCategories.${c}`)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                        {locale === "fr" ? "Titre" : "Title"}
                      </label>
                      <Input
                        value={mediaTitle}
                        onChange={(e) => setMediaTitle(e.target.value)}
                        placeholder={locale === "fr" ? "Façade avant" : "Front facade"}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                        {locale === "fr" ? "Fichier (max 10 Mo)" : "File (max 10 MB)"}
                      </label>
                      <input
                        type="file"
                        required
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        onChange={(e) => setMediaFile(e.target.files?.[0] ?? null)}
                        className="block w-full text-xs text-gray-600 file:mr-2 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-xs file:font-medium file:text-brand-700 dark:text-gray-300"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      {mediaCategory === "photo" && (
                        <label className="flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300">
                          <input
                            type="checkbox"
                            checked={mediaPrimary}
                            onChange={(e) => setMediaPrimary(e.target.checked)}
                          />
                          {locale === "fr" ? "Principale" : "Primary"}
                        </label>
                      )}
                      <Button type="submit" isLoading={uploading} className="gap-1.5">
                        <ImagePlus className="h-4 w-4" />
                        {t("uploadMedia")}
                      </Button>
                    </div>
                  </form>
                )}

                {(property.media?.length ?? 0) === 0 ? (
                  <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900">
                    {t("noMedia")}
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {property.media!.map((m) => (
                      <div
                        key={m.id}
                        className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900"
                      >
                        {m.category === "photo" ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={m.url} alt={m.title ?? m.original_name} className="h-44 w-full object-cover" />
                        ) : (
                          <div className="flex h-44 items-center justify-center bg-gray-50 text-gray-400 dark:bg-gray-800">
                            <FileText className="h-12 w-12" />
                          </div>
                        )}
                        <div className="flex items-center justify-between p-4">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <Badge variant={m.is_primary ? "brand" : "neutral"}>
                                {t(`mediaCategories.${m.category}`)}
                              </Badge>
                              {m.is_primary && <Badge variant="success">★</Badge>}
                            </div>
                            <a
                              href={m.url}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-1 block truncate text-sm font-medium text-gray-900 hover:text-brand-600 dark:text-white"
                            >
                              {m.title ?? m.original_name}
                            </a>
                          </div>
                          {canUpdate && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteMedia(m.id)}
                              className="rounded-lg p-1.5 text-gray-400 hover:bg-error-50 hover:text-error-600"
                              aria-label="Delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === "timeline" && (
              <div className="rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
                <ol className="space-y-4">
                  {timeline.map((ev, idx) => (
                    <li key={`${ev.type}-${idx}`} className="flex gap-3">
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
                        <Clock className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1 border-b border-gray-100 pb-4 last:border-0 dark:border-gray-800">
                        <p className="text-sm font-medium text-gray-900 dark:text-white">
                          {ev.title}
                        </p>
                        {ev.description && (
                          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                            {ev.description}
                          </p>
                        )}
                        <p className="mt-1 text-xs text-gray-400">
                          {[ev.actor, ev.occurred_at ? new Date(ev.occurred_at).toLocaleString(locale) : null]
                            .filter(Boolean)
                            .join(" • ")}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </>
        )}
      </div>

      {property && (
        <>
          <PropertyFormModal
            open={editOpen}
            onClose={() => setEditOpen(false)}
            onSaved={() => void loadData()}
            initial={property}
            parentOptions={property.parent ? [property.parent] : []}
            locale={locale}
          />
          <PropertyFormModal
            open={addUnitOpen}
            onClose={() => setAddUnitOpen(false)}
            onSaved={() => void loadData()}
            defaultParentId={property.id}
            parentOptions={[{ id: property.id, reference: property.reference, name: property.name }]}
            locale={locale}
          />
        </>
      )}

      {statusModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleStatusSubmit}
            className="w-full max-w-md space-y-4 rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900"
          >
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              {t("changeStatus")}
            </h2>
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value as PropertyStatus)}
              className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3.5 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
            >
              {PROPERTY_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {t(`statuses.${st}`)}
                </option>
              ))}
            </select>
            <Input
              value={statusReason}
              onChange={(e) => setStatusReason(e.target.value)}
              placeholder={locale === "fr" ? "Motif (optionnel)" : "Reason (optional)"}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setStatusModalOpen(false)}>
                {locale === "fr" ? "Annuler" : "Cancel"}
              </Button>
              <Button type="submit">{locale === "fr" ? "Valider" : "Confirm"}</Button>
            </div>
          </form>
        </div>
      )}

      {archiveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleArchiveSubmit}
            className="w-full max-w-md space-y-4 rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900"
          >
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              {locale === "fr" ? "Archiver le bien (RG-04)" : "Archive property (RG-04)"}
            </h2>
            <Input
              required
              minLength={3}
              value={archiveReason}
              onChange={(e) => setArchiveReason(e.target.value)}
              placeholder={locale === "fr" ? "Motif obligatoire..." : "Mandatory reason..."}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setArchiveModalOpen(false)}>
                {locale === "fr" ? "Annuler" : "Cancel"}
              </Button>
              <Button type="submit">{locale === "fr" ? "Archiver" : "Archive"}</Button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
