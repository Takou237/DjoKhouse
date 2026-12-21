"use client";

import { FormEvent, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Crosshair, ImagePlus, Loader2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import {
  apiFetch,
  apiUpload,
  ApiError,
  PropertyItem,
  PropertyOwnershipType,
  PropertyStatus,
  PropertyType,
} from "@/lib/api";
import { CAMEROON_CITIES, CAMEROON_CITY_NAMES } from "@/lib/cameroon-locations";

export const PROPERTY_TYPES: PropertyType[] = [
  "land",
  "house",
  "building",
  "apartment",
  "commercial",
  "warehouse",
  "parking",
];

export const PROPERTY_STATUSES: PropertyStatus[] = [
  "available",
  "reserved",
  "rented",
  "for_sale",
  "sold",
  "under_construction",
  "maintenance",
  "archived",
];

export const AMENITY_KEYS = [
  { key: "eneo_prepaid", labelFr: "ENEO prépayé", labelEn: "ENEO prepaid" },
  { key: "eneo_postpaid", labelFr: "ENEO postpayé", labelEn: "ENEO postpaid" },
  { key: "camwater", labelFr: "CAMWATER", labelEn: "CAMWATER" },
  { key: "borehole", labelFr: "Forage", labelEn: "Borehole" },
  { key: "generator", labelFr: "Groupe électrogène", labelEn: "Generator" },
  { key: "parking", labelFr: "Parking", labelEn: "Parking" },
  { key: "security", labelFr: "Sécurité / Gardien", labelEn: "Security" },
  { key: "ac", labelFr: "Climatisation", labelEn: "Air conditioning" },
  { key: "furnished", labelFr: "Meublé", labelEn: "Furnished" },
] as const;

export function formatXaf(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "—";
  return `${new Intl.NumberFormat("fr-FR").format(amount)} FCFA`;
}

export function PropertyStatusBadge({ status }: { status: PropertyStatus }) {
  const t = useTranslations("properties.statuses");
  const variant =
    status === "available"
      ? "success"
      : status === "rented" || status === "for_sale"
        ? "brand"
        : status === "reserved" || status === "under_construction" || status === "maintenance"
          ? "warning"
          : status === "sold" || status === "archived"
            ? "neutral"
            : "neutral";

  return <Badge variant={variant}>{t(status)}</Badge>;
}

interface PropertyFormModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (property: PropertyItem) => void;
  initial?: PropertyItem | null;
  defaultParentId?: number | null;
  parentOptions?: Array<{ id: number; reference: string; name: string }>;
  locale: string;
}

const OTHER_DISTRICT = "__other__";

export function PropertyFormModal({
  open,
  onClose,
  onSaved,
  initial,
  defaultParentId = null,
  parentOptions = [],
  locale,
}: PropertyFormModalProps) {
  const t = useTranslations("properties");
  const isEdit = Boolean(initial);

  const initialCity =
    initial?.city && CAMEROON_CITIES[initial.city] ? initial.city : "Douala";
  const initialDistricts = CAMEROON_CITIES[initialCity] ?? [];
  const initialNeighborhood = initial?.neighborhood ?? "";
  const isInitialCustomDistrict =
    initialNeighborhood !== "" && !initialDistricts.includes(initialNeighborhood);

  const [name, setName] = useState(initial?.name ?? "");
  const [parentId, setParentId] = useState<string>(
    initial?.parent_id
      ? String(initial.parent_id)
      : defaultParentId
        ? String(defaultParentId)
        : "",
  );
  const [ownershipType, setOwnershipType] = useState<PropertyOwnershipType>(
    initial?.ownership_type ?? "own",
  );
  const [ownerName, setOwnerName] = useState(initial?.owner_name ?? "");
  const [propertyType, setPropertyType] = useState<PropertyType>(
    initial?.property_type ?? "apartment",
  );
  const [status, setStatus] = useState<PropertyStatus>(initial?.status ?? "available");
  const [city, setCity] = useState(initialCity);
  const [districtSelect, setDistrictSelect] = useState(
    isInitialCustomDistrict ? OTHER_DISTRICT : initialNeighborhood,
  );
  const [customDistrict, setCustomDistrict] = useState(
    isInitialCustomDistrict ? initialNeighborhood : "",
  );
  const [landmark, setLandmark] = useState(initial?.landmark ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [latitude, setLatitude] = useState(initial?.latitude?.toString() ?? "");
  const [longitude, setLongitude] = useState(initial?.longitude?.toString() ?? "");
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [areaSqm, setAreaSqm] = useState(initial?.area_sqm?.toString() ?? "");
  const [rooms, setRooms] = useState(initial?.rooms?.toString() ?? "");
  const [bedrooms, setBedrooms] = useState(initial?.bedrooms?.toString() ?? "");
  const [bathrooms, setBathrooms] = useState(initial?.bathrooms?.toString() ?? "");
  const [floor, setFloor] = useState(initial?.floor ?? "");
  const [referenceRent, setReferenceRent] = useState(
    initial?.reference_rent_xaf?.toString() ?? "",
  );
  const [advanceMonths, setAdvanceMonths] = useState(
    initial?.advance_months?.toString() ?? "",
  );
  const [depositAmount, setDepositAmount] = useState(
    initial?.deposit_amount_xaf?.toString() ?? "",
  );
  const [referenceSale, setReferenceSale] = useState(
    initial?.reference_sale_price_xaf?.toString() ?? "",
  );
  const [monthlyCharges, setMonthlyCharges] = useState(
    initial?.monthly_charges_xaf?.toString() ?? "",
  );
  const [landTitle, setLandTitle] = useState(initial?.land_title_number ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [amenities, setAmenities] = useState<Record<string, boolean>>(
    initial?.amenities ?? {},
  );
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(
    initial?.primary_photo_url ?? null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!photoPreview || !photoPreview.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(photoPreview);
  }, [photoPreview]);

  if (!open) return null;

  // Règles d'adaptation du formulaire selon le type de bien et le statut
  const showLandTitle = ["land", "house", "building", "warehouse"].includes(propertyType);
  const showRooms = ["house", "apartment", "building", "commercial"].includes(propertyType);
  const showBedroomsBathrooms = ["house", "apartment"].includes(propertyType);
  const showFloor = ["apartment", "commercial", "building"].includes(propertyType);
  const isForSale = status === "for_sale" || status === "sold";
  const isForRent = !isForSale;
  const districtOptions = CAMEROON_CITIES[city] ?? [];

  const filteredAmenities = AMENITY_KEYS.filter((item) => {
    if (propertyType === "land") {
      return ["borehole", "security"].includes(item.key);
    }
    if (propertyType === "parking") {
      return ["security", "eneo_prepaid", "eneo_postpaid"].includes(item.key);
    }
    if (["warehouse", "commercial"].includes(propertyType) && item.key === "furnished") {
      return false;
    }
    return true;
  });

  function handleLocateMe() {
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError(
        locale === "fr"
          ? "La géolocalisation n'est pas prise en charge par ce navigateur."
          : "Geolocation is not supported by this browser.",
      );
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? locale === "fr"
              ? "Autorisation GPS refusée. Activez la localisation dans le navigateur."
              : "Location permission denied."
            : locale === "fr"
              ? "Impossible de récupérer la position GPS."
              : "Unable to retrieve GPS position.",
        );
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const finalNeighborhood =
      districtSelect === OTHER_DISTRICT
        ? customDistrict.trim() || null
        : districtSelect.trim() || null;

    const payload = {
      parent_id: parentId ? Number(parentId) : null,
      name: name.trim(),
      ownership_type: ownershipType,
      owner_name: ownerName.trim() || null,
      property_type: propertyType,
      status,
      city: city.trim(),
      neighborhood: finalNeighborhood,
      landmark: landmark.trim() || null,
      address: address.trim() || null,
      latitude: latitude ? Number(latitude) : null,
      longitude: longitude ? Number(longitude) : null,
      area_sqm: areaSqm ? Number(areaSqm) : null,
      rooms: showRooms && rooms ? Number(rooms) : null,
      bedrooms: showBedroomsBathrooms && bedrooms ? Number(bedrooms) : null,
      bathrooms: showBedroomsBathrooms && bathrooms ? Number(bathrooms) : null,
      floor: showFloor && floor.trim() ? floor.trim() : null,
      reference_rent_xaf: isForRent && referenceRent ? Number(referenceRent) : null,
      advance_months: isForRent && advanceMonths ? Number(advanceMonths) : null,
      deposit_amount_xaf: isForRent && depositAmount ? Number(depositAmount) : null,
      monthly_charges_xaf: isForRent && monthlyCharges ? Number(monthlyCharges) : null,
      reference_sale_price_xaf: isForSale && referenceSale ? Number(referenceSale) : null,
      land_title_number: showLandTitle ? landTitle.trim() || null : null,
      description: description.trim() || null,
      amenities,
    };

    try {
      let saved = isEdit
        ? await apiFetch<PropertyItem>(`/properties/${initial!.id}`, {
            method: "PUT",
            body: JSON.stringify(payload),
          })
        : await apiFetch<PropertyItem>("/properties", {
            method: "POST",
            body: JSON.stringify(payload),
          });

      if (photoFile) {
        const fd = new FormData();
        fd.append("file", photoFile);
        fd.append("category", "photo");
        fd.append("title", saved.name);
        fd.append("is_primary", "1");
        try {
          await apiUpload(`/properties/${saved.id}/media`, fd);
          saved = await apiFetch<PropertyItem>(`/properties/${saved.id}`);
        } catch {
          // Ne pas bloquer la création du bien si l'upload photo échoue
        }
      }

      onSaved(saved);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'enregistrement.");
    } finally {
      setSubmitting(false);
    }
  }

  const toggleAmenity = (key: string) => {
    setAmenities((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-xl dark:border-gray-800 dark:bg-gray-900">
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 dark:border-gray-800">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            {isEdit ? t("editProperty") : defaultParentId ? t("addUnit") : t("newProperty")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {error && <Alert variant="error">{error}</Alert>}

          {/* Photo principale du bien */}
          <div className="flex flex-col gap-3 rounded-xl border border-dashed border-gray-200 bg-gray-50/70 p-4 sm:flex-row sm:items-center dark:border-gray-700 dark:bg-gray-800/40">
            <div className="flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
              {photoPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={photoPreview}
                  alt="Aperçu du bien"
                  className="h-full w-full object-cover"
                />
              ) : (
                <ImagePlus className="h-6 w-6 text-gray-400" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
                {locale === "fr" ? "Photo principale du bien" : "Main property photo"}
              </p>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                {locale === "fr"
                  ? "JPG, PNG ou WebP (max 10 Mo) — enregistrée dans le stockage privé."
                  : "JPG, PNG or WebP (max 10 MB) — stored securely."}
              </p>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setPhotoFile(file);
                  setPhotoPreview(
                    file ? URL.createObjectURL(file) : (initial?.primary_photo_url ?? null),
                  );
                }}
                className="mt-2 block w-full text-xs text-gray-600 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-brand-700 hover:file:bg-brand-100 dark:text-gray-300 dark:file:bg-brand-500/15 dark:file:text-brand-300"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Intitulé du bien *" : "Property name *"}
              </label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  locale === "fr" ? "Ex : Immeuble Bonapriso A" : "e.g. Bonapriso Building A"
                }
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Bien parent (optionnel)" : "Parent property (optional)"}
              </label>
              <select
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3.5 text-sm text-gray-800 focus:border-brand-400 focus:outline-none focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
              >
                <option value="">
                  {locale === "fr" ? "— Bien racine (Site / Immeuble) —" : "— Root property —"}
                </option>
                {parentOptions
                  .filter((p) => p.id !== initial?.id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.reference} — {p.name}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Type de bien *" : "Property type *"}
              </label>
              <select
                value={propertyType}
                onChange={(e) => setPropertyType(e.target.value as PropertyType)}
                className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3.5 text-sm text-gray-800 focus:border-brand-400 focus:outline-none focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
              >
                {PROPERTY_TYPES.map((pt) => (
                  <option key={pt} value={pt}>
                    {t(`types.${pt}`)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Mode de détention *" : "Ownership *"}
              </label>
              <select
                value={ownershipType}
                onChange={(e) => setOwnershipType(e.target.value as PropertyOwnershipType)}
                className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3.5 text-sm text-gray-800 focus:border-brand-400 focus:outline-none focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
              >
                <option value="own">{t("own")}</option>
                <option value="mandate">{t("mandate")}</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Statut *" : "Status *"}
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PropertyStatus)}
                className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3.5 text-sm text-gray-800 focus:border-brand-400 focus:outline-none focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
              >
                {PROPERTY_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {t(`statuses.${st}`)}
                  </option>
                ))}
              </select>
            </div>

            {ownershipType === "mandate" && (
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  {locale === "fr" ? "Propriétaire / Mandant" : "Owner / Landlord"}
                </label>
                <Input
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Ex : M. Kamga Jean"
                />
              </div>
            )}

            {/* Ville & Quartier en selects cascadés */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Ville *" : "City *"}
              </label>
              <select
                required
                value={city}
                onChange={(e) => {
                  setCity(e.target.value);
                  setDistrictSelect("");
                  setCustomDistrict("");
                }}
                className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3.5 text-sm text-gray-800 focus:border-brand-400 focus:outline-none focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
              >
                {CAMEROON_CITY_NAMES.map((cityName) => (
                  <option key={cityName} value={cityName}>
                    {cityName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Quartier" : "District"}
              </label>
              <select
                value={districtSelect}
                onChange={(e) => setDistrictSelect(e.target.value)}
                className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3.5 text-sm text-gray-800 focus:border-brand-400 focus:outline-none focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
              >
                <option value="">
                  {locale === "fr" ? "— Sélectionner un quartier —" : "— Select district —"}
                </option>
                {districtOptions.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
                <option value={OTHER_DISTRICT}>
                  {locale === "fr" ? "Autre quartier..." : "Other district..."}
                </option>
              </select>
            </div>

            {districtSelect === OTHER_DISTRICT && (
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  {locale === "fr" ? "Préciser le quartier" : "Specify district"}
                </label>
                <Input
                  value={customDistrict}
                  onChange={(e) => setCustomDistrict(e.target.value)}
                  placeholder={locale === "fr" ? "Nom du quartier..." : "District name..."}
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Repère local" : "Local landmark"}
              </label>
              <Input
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder="Face Carrefour..."
              />
            </div>

            {showLandTitle && (
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  {locale === "fr" ? "N° Titre foncier" : "Land title number"}
                </label>
                <Input
                  value={landTitle}
                  onChange={(e) => setLandTitle(e.target.value)}
                  placeholder="TF 12345/Wouri"
                />
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Adresse complète" : "Full address"}
              </label>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} />
            </div>

            {/* Coordonnées GPS avec bouton capture directe */}
            <div className="sm:col-span-2">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  {locale === "fr" ? "Coordonnées GPS" : "GPS coordinates"}
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleLocateMe}
                  disabled={locating}
                  className="h-8 gap-1.5 text-xs"
                >
                  {locating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Crosshair className="h-3.5 w-3.5 text-brand-600" />
                  )}
                  {locale === "fr" ? "Ma position GPS" : "Use my location"}
                </Button>
              </div>
              {gpsError && (
                <p className="mb-2 text-xs text-error-600 dark:text-error-400">{gpsError}</p>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  type="number"
                  step="any"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  placeholder="Latitude (ex: 4.0273)"
                />
                <Input
                  type="number"
                  step="any"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  placeholder="Longitude (ex: 9.7015)"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-gray-100 pt-4 dark:border-gray-800">
            <h3 className="mb-3 text-sm font-semibold text-gray-800 dark:text-white">
              {isForSale
                ? locale === "fr"
                  ? "Caractéristiques & prix de vente (FCFA)"
                  : "Specs & sale price (XAF)"
                : locale === "fr"
                  ? "Caractéristiques & conditions locatives (FCFA)"
                  : "Specs & rental terms (XAF)"}
            </h3>
            <div className="grid gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Surface (m²)" : "Area (m²)"}
                </label>
                <Input
                  type="number"
                  step="0.01"
                  value={areaSqm}
                  onChange={(e) => setAreaSqm(e.target.value)}
                />
              </div>
              {showRooms && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    {locale === "fr" ? "Pièces" : "Rooms"}
                  </label>
                  <Input
                    type="number"
                    value={rooms}
                    onChange={(e) => setRooms(e.target.value)}
                  />
                </div>
              )}
              {showBedroomsBathrooms && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Chambres" : "Bedrooms"}
                    </label>
                    <Input
                      type="number"
                      value={bedrooms}
                      onChange={(e) => setBedrooms(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Salles d'eau" : "Bathrooms"}
                    </label>
                    <Input
                      type="number"
                      value={bathrooms}
                      onChange={(e) => setBathrooms(e.target.value)}
                    />
                  </div>
                </>
              )}
              {showFloor && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    {locale === "fr" ? "Étage" : "Floor"}
                  </label>
                  <Input
                    value={floor}
                    onChange={(e) => setFloor(e.target.value)}
                    placeholder="R+2"
                  />
                </div>
              )}

              {isForRent ? (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Loyer mensuel (FCFA)" : "Monthly rent (XAF)"}
                    </label>
                    <Input
                      type="number"
                      min={0}
                      value={referenceRent}
                      onChange={(e) => setReferenceRent(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Mois d'avance" : "Advance months"}
                    </label>
                    <Input
                      type="number"
                      min={0}
                      max={60}
                      value={advanceMonths}
                      onChange={(e) => setAdvanceMonths(e.target.value)}
                      placeholder="Ex: 6"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Caution (FCFA)" : "Deposit (XAF)"}
                    </label>
                    <Input
                      type="number"
                      min={0}
                      value={depositAmount}
                      onChange={(e) => setDepositAmount(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Charges mens. (FCFA)" : "Monthly charges"}
                    </label>
                    <Input
                      type="number"
                      min={0}
                      value={monthlyCharges}
                      onChange={(e) => setMonthlyCharges(e.target.value)}
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    {locale === "fr" ? "Prix de vente (FCFA)" : "Sale price (XAF)"}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={referenceSale}
                    onChange={(e) => setReferenceSale(e.target.value)}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-gray-100 pt-4 dark:border-gray-800">
            <h3 className="mb-3 text-sm font-semibold text-gray-800 dark:text-white">
              {locale === "fr" ? "Équipements & réseaux" : "Amenities & utilities"}
            </h3>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {filteredAmenities.map((item) => {
                const active = Boolean(amenities[item.key]);
                return (
                  <label
                    key={item.key}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                      active
                        ? "border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-300"
                        : "border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => toggleAmenity(item.key)}
                      className="rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                    />
                    {locale === "fr" ? item.labelFr : item.labelEn}
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-transparent px-3.5 py-2.5 text-sm text-gray-800 focus:border-brand-400 focus:outline-none focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-gray-100 pt-4 dark:border-gray-800">
            <Button type="button" variant="outline" onClick={onClose}>
              {locale === "fr" ? "Annuler" : "Cancel"}
            </Button>
            <Button type="submit" isLoading={submitting}>
              {isEdit
                ? locale === "fr"
                  ? "Enregistrer"
                  : "Save changes"
                : locale === "fr"
                  ? "Créer le bien"
                  : "Create property"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
