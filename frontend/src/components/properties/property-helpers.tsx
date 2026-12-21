"use client";

import { FormEvent, useState } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import {
  apiFetch,
  ApiError,
  PropertyItem,
  PropertyOwnershipType,
  PropertyStatus,
  PropertyType,
} from "@/lib/api";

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

  const [name, setName] = useState(initial?.name ?? "");
  const [parentId, setParentId] = useState<string>(
    initial?.parent_id ? String(initial.parent_id) : defaultParentId ? String(defaultParentId) : "",
  );
  const [ownershipType, setOwnershipType] = useState<PropertyOwnershipType>(
    initial?.ownership_type ?? "own",
  );
  const [ownerName, setOwnerName] = useState(initial?.owner_name ?? "");
  const [propertyType, setPropertyType] = useState<PropertyType>(
    initial?.property_type ?? "apartment",
  );
  const [status, setStatus] = useState<PropertyStatus>(initial?.status ?? "available");
  const [city, setCity] = useState(initial?.city ?? "Douala");
  const [neighborhood, setNeighborhood] = useState(initial?.neighborhood ?? "");
  const [landmark, setLandmark] = useState(initial?.landmark ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [latitude, setLatitude] = useState(initial?.latitude?.toString() ?? "");
  const [longitude, setLongitude] = useState(initial?.longitude?.toString() ?? "");
  const [areaSqm, setAreaSqm] = useState(initial?.area_sqm?.toString() ?? "");
  const [rooms, setRooms] = useState(initial?.rooms?.toString() ?? "");
  const [bedrooms, setBedrooms] = useState(initial?.bedrooms?.toString() ?? "");
  const [bathrooms, setBathrooms] = useState(initial?.bathrooms?.toString() ?? "");
  const [floor, setFloor] = useState(initial?.floor ?? "");
  const [referenceRent, setReferenceRent] = useState(
    initial?.reference_rent_xaf?.toString() ?? "",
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
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const payload = {
      parent_id: parentId ? Number(parentId) : null,
      name: name.trim(),
      ownership_type: ownershipType,
      owner_name: ownerName.trim() || null,
      property_type: propertyType,
      status,
      city: city.trim(),
      neighborhood: neighborhood.trim() || null,
      landmark: landmark.trim() || null,
      address: address.trim() || null,
      latitude: latitude ? Number(latitude) : null,
      longitude: longitude ? Number(longitude) : null,
      area_sqm: areaSqm ? Number(areaSqm) : null,
      rooms: rooms ? Number(rooms) : null,
      bedrooms: bedrooms ? Number(bedrooms) : null,
      bathrooms: bathrooms ? Number(bathrooms) : null,
      floor: floor.trim() || null,
      reference_rent_xaf: referenceRent ? Number(referenceRent) : null,
      reference_sale_price_xaf: referenceSale ? Number(referenceSale) : null,
      monthly_charges_xaf: monthlyCharges ? Number(monthlyCharges) : null,
      land_title_number: landTitle.trim() || null,
      description: description.trim() || null,
      amenities,
    };

    try {
      const saved = isEdit
        ? await apiFetch<PropertyItem>(`/properties/${initial!.id}`, {
            method: "PUT",
            body: JSON.stringify(payload),
          })
        : await apiFetch<PropertyItem>("/properties", {
            method: "POST",
            body: JSON.stringify(payload),
          });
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

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {error && <Alert variant="error">{error}</Alert>}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Intitulé du bien *" : "Property name *"}
              </label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={locale === "fr" ? "Ex : Immeuble Bonapriso A" : "e.g. Bonapriso Building A"}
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
                <option value="">{locale === "fr" ? "— Bien racine (Site / Immeuble) —" : "— Root property —"}</option>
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

            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Ville *" : "City *"}
              </label>
              <Input required value={city} onChange={(e) => setCity(e.target.value)} placeholder="Douala" />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Quartier" : "District"}
              </label>
              <Input value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} placeholder="Bonapriso" />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Repère local" : "Local landmark"}
              </label>
              <Input value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="Face Carrefour..." />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "N° Titre foncier" : "Land title number"}
              </label>
              <Input value={landTitle} onChange={(e) => setLandTitle(e.target.value)} placeholder="TF 12345/Wouri" />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Adresse complète" : "Full address"}
              </label>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Latitude GPS
              </label>
              <Input type="number" step="any" value={latitude} onChange={(e) => setLatitude(e.target.value)} placeholder="4.0273" />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Longitude GPS
              </label>
              <Input type="number" step="any" value={longitude} onChange={(e) => setLongitude(e.target.value)} placeholder="9.7015" />
            </div>
          </div>

          <div className="border-t border-gray-100 pt-4 dark:border-gray-800">
            <h3 className="mb-3 text-sm font-semibold text-gray-800 dark:text-white">
              {locale === "fr" ? "Caractéristiques & valeurs (FCFA)" : "Specs & values (XAF)"}
            </h3>
            <div className="grid gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Surface (m²)" : "Area (m²)"}
                </label>
                <Input type="number" step="0.01" value={areaSqm} onChange={(e) => setAreaSqm(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Pièces" : "Rooms"}
                </label>
                <Input type="number" value={rooms} onChange={(e) => setRooms(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Chambres" : "Bedrooms"}
                </label>
                <Input type="number" value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Salles d'eau" : "Bathrooms"}
                </label>
                <Input type="number" value={bathrooms} onChange={(e) => setBathrooms(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Étage" : "Floor"}
                </label>
                <Input value={floor} onChange={(e) => setFloor(e.target.value)} placeholder="R+2" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Loyer réf. (FCFA)" : "Ref. rent (XAF)"}
                </label>
                <Input type="number" value={referenceRent} onChange={(e) => setReferenceRent(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Charges mens. (FCFA)" : "Monthly charges"}
                </label>
                <Input type="number" value={monthlyCharges} onChange={(e) => setMonthlyCharges(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {locale === "fr" ? "Prix vente (FCFA)" : "Sale price (XAF)"}
                </label>
                <Input type="number" value={referenceSale} onChange={(e) => setReferenceSale(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="border-t border-gray-100 pt-4 dark:border-gray-800">
            <h3 className="mb-3 text-sm font-semibold text-gray-800 dark:text-white">
              {locale === "fr" ? "Équipements & réseaux" : "Amenities & utilities"}
            </h3>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {AMENITY_KEYS.map((item) => {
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
