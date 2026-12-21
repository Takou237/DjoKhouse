"use client";

import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import {
  apiFetch,
  type ContractItem,
  type ContractStatus,
  type ContractTemplateItem,
  type ContractType,
} from "@/lib/api";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const CONTRACT_TYPES: ContractType[] = [
  "lease_furnished",
  "lease_unfurnished",
  "lease_commercial",
  "lease_seasonal",
  "management_mandate",
  "sale_mandate",
  "sale_agreement",
  "works_contract",
];

export const CONTRACT_STATUSES: ContractStatus[] = [
  "draft",
  "in_review",
  "validated",
  "active",
  "expired",
  "terminated",
];

export function formatXaf(amount: number): string {
  return `${Math.round(amount).toLocaleString("fr-FR")} FCFA`;
}

export function contractStatusVariant(
  status: ContractStatus,
): "neutral" | "brand" | "success" | "warning" | "error" {
  switch (status) {
    case "validated":
    case "active":
      return "success";
    case "in_review":
      return "brand";
    case "expired":
      return "warning";
    case "terminated":
      return "error";
    default:
      return "neutral";
  }
}

export function ContractStatusBadge({
  status,
  label,
}: {
  status: ContractStatus;
  label: string;
}) {
  return <Badge variant={contractStatusVariant(status)}>{label}</Badge>;
}

export function ContractCreateModal({
  open,
  locale,
  onClose,
  onCreated,
}: {
  open: boolean;
  locale: string;
  onClose: () => void;
  onCreated: (created: ContractItem) => void;
}) {
  const [docLocale, setDocLocale] = useState<"fr" | "en">(
    locale === "en" ? "en" : "fr",
  );
  const [templates, setTemplates] = useState<ContractTemplateItem[]>([]);
  const [properties, setProperties] = useState<
    Array<{
      id: number;
      name: string;
      reference: string;
      owner_id: number | null;
      owner_name: string | null;
      reference_rent_xaf: number | null;
      reference_sale_price_xaf: number | null;
      deposit_amount_xaf: number | null;
      advance_months: number | null;
    }>
  >([]);
  const [clients, setClients] = useState<
    Array<{ id: number; display_name: string; reference: string }>
  >([]);
  const [projects, setProjects] = useState<
    Array<{ id: number; title: string; reference: string }>
  >([]);

  const [templateId, setTemplateId] = useState("");
  const [type, setType] = useState<ContractType>("lease_furnished");
  const [title, setTitle] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [clientId, setClientId] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [guarantorId, setGuarantorId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [rentAmount, setRentAmount] = useState("0");
  const [advanceMonths, setAdvanceMonths] = useState("0");
  const [depositAmount, setDepositAmount] = useState("0");
  const [totalAmount, setTotalAmount] = useState("0");
  const [commissionPct, setCommissionPct] = useState("");
  const [specialClauses, setSpecialClauses] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    apiFetch<{ data: ContractTemplateItem[] }>(
      `/contract-templates?locale=${docLocale}`,
    )
      .then((r) => setTemplates(r.data ?? []))
      .catch(() => setTemplates([]));
  }, [open, docLocale]);

  useEffect(() => {
    if (!open) return;
    apiFetch<{
      data: Array<{
        id: number;
        name: string;
        reference: string;
        owner_id: number | null;
        owner_name: string | null;
        reference_rent_xaf: number | null;
        reference_sale_price_xaf: number | null;
        deposit_amount_xaf: number | null;
        advance_months: number | null;
      }>;
    }>("/properties?per_page=100")
      .then((r) => setProperties(r.data ?? []))
      .catch(() => {});
    apiFetch<{
      data: Array<{ id: number; display_name: string; reference: string }>;
    }>("/clients?per_page=100")
      .then((r) => setClients(r.data ?? []))
      .catch(() => {});
    apiFetch<{ data: Array<{ id: number; title: string; reference: string }> }>(
      "/projects?per_page=100",
    )
      .then((r) => setProjects(r.data ?? []))
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  function applyPropertyDefaults(propId: string, nextType: ContractType) {
    const prop = properties.find((p) => String(p.id) === propId);
    if (!prop) return;

    // Auto-remplir le propriétaire / vendeur / mandant
    if (prop.owner_id) {
      setOwnerId(String(prop.owner_id));
    } else if (prop.owner_name) {
      const normalized = prop.owner_name.trim().toLowerCase();
      const matched = clients.find(
        (c) => c.display_name.trim().toLowerCase() === normalized,
      );
      if (matched) {
        setOwnerId(String(matched.id));
      }
    }

    // Auto-remplir les montants connus du bien selon le type de contrat
    const nextIsLease = [
      "lease_furnished",
      "lease_unfurnished",
      "lease_commercial",
      "lease_seasonal",
    ].includes(nextType);
    const nextIsSale = ["sale_mandate", "sale_agreement"].includes(nextType);

    if (nextIsLease) {
      if (prop.reference_rent_xaf !== null && prop.reference_rent_xaf !== undefined) {
        setRentAmount(String(prop.reference_rent_xaf));
      }
      if (prop.advance_months !== null && prop.advance_months !== undefined) {
        setAdvanceMonths(String(prop.advance_months));
      }
      if (prop.deposit_amount_xaf !== null && prop.deposit_amount_xaf !== undefined) {
        setDepositAmount(String(prop.deposit_amount_xaf));
      }
    } else if (nextIsSale) {
      if (
        prop.reference_sale_price_xaf !== null &&
        prop.reference_sale_price_xaf !== undefined
      ) {
        setTotalAmount(String(prop.reference_sale_price_xaf));
      }
    }
  }

  // Adaptation des champs selon le modèle / type de contrat
  const selectedProperty = properties.find((p) => String(p.id) === propertyId) ?? null;
  const isLease = [
    "lease_furnished",
    "lease_unfurnished",
    "lease_commercial",
    "lease_seasonal",
  ].includes(type);
  const isMandate = ["management_mandate", "sale_mandate"].includes(type);
  const isSale = ["sale_mandate", "sale_agreement"].includes(type);
  const isWorks = type === "works_contract";

  const rentNum = Math.max(0, Number(rentAmount) || 0);
  const advNum = Math.max(0, Number(advanceMonths) || 0);
  const depNum = Math.max(0, Number(depositAmount) || 0);
  const leaseEntryTotal = rentNum * advNum + depNum;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const computedTotal = isLease
        ? Number(totalAmount) > 0
          ? Number(totalAmount)
          : leaseEntryTotal
        : Math.max(0, Number(totalAmount) || 0);

      const created = await apiFetch<ContractItem>("/contracts", {
        method: "POST",
        body: JSON.stringify({
          template_id: templateId ? Number(templateId) : null,
          locale: docLocale,
          type,
          title: title.trim(),
          property_id: propertyId ? Number(propertyId) : null,
          client_id: isMandate && type === "management_mandate"
            ? null
            : clientId
              ? Number(clientId)
              : null,
          owner_id: isWorks ? null : ownerId ? Number(ownerId) : null,
          guarantor_id: isLease && guarantorId ? Number(guarantorId) : null,
          project_id: isWorks && projectId ? Number(projectId) : null,
          start_date: startDate || null,
          end_date: endDate || null,
          rent_amount_xaf: isLease ? rentNum : 0,
          advance_months: isLease ? advNum : 0,
          deposit_amount_xaf: isLease ? depNum : 0,
          total_amount_xaf: computedTotal,
          commission_rate_bps:
            isMandate && commissionPct
              ? Math.round(Number(commissionPct) * 100)
              : null,
          special_clauses: specialClauses.trim() || null,
        }),
      });
      onCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-gray-100 bg-white p-6 shadow-xl dark:border-gray-800 dark:bg-gray-900">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            {locale === "fr" ? "Nouveau contrat" : "New contract"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <Alert variant="error" className="mb-4">
            {error}
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Langue du PDF" : "Document language"}
              </label>
              <select
                value={docLocale}
                onChange={(e) => {
                  setDocLocale(e.target.value as "fr" | "en");
                  setTemplateId("");
                }}
                className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
              >
                <option value="fr">Français (FR)</option>
                <option value="en">English (EN)</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Modèle de contrat" : "Contract template"}
              </label>
              <select
                value={templateId}
                onChange={(e) => {
                  const id = e.target.value;
                  setTemplateId(id);
                  const found = templates.find((tpl) => String(tpl.id) === id);
                  if (found) {
                    setType(found.type);
                    setTitle(found.name);
                    if (propertyId) {
                      applyPropertyDefaults(propertyId, found.type);
                    }
                  }
                }}
                className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
              >
                <option value="">
                  {locale === "fr" ? "— Choisir un modèle —" : "— Select template —"}
                </option>
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
              {locale === "fr" ? "Titre du contrat *" : "Contract title *"}
            </label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder={
                locale === "fr"
                  ? "Ex: Bail Appartement Bonapriso A1"
                  : "Ex: Bonapriso Apartment A1 Lease"
              }
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Bien immobilier" : "Property"}
              </label>
              <select
                value={propertyId}
                onChange={(e) => {
                  const id = e.target.value;
                  setPropertyId(id);
                  applyPropertyDefaults(id, type);
                }}
                className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
              >
                <option value="">—</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.reference})
                  </option>
                ))}
              </select>
            </div>

            {isWorks ? (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  {locale === "fr" ? "Projet lié" : "Project"}
                </label>
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                >
                  <option value="">—</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.reference})
                    </option>
                  ))}
                </select>
              </div>
            ) : type === "management_mandate" ? (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  {locale === "fr" ? "Mandant / Propriétaire" : "Owner"}
                </label>
                <select
                  value={ownerId}
                  onChange={(e) => setOwnerId(e.target.value)}
                  className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                >
                  <option value="">—</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.display_name} ({c.reference})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  {isSale
                    ? locale === "fr"
                      ? "Acheteur"
                      : "Buyer"
                    : locale === "fr"
                      ? "Locataire / Preneur"
                      : "Tenant"}
                </label>
                <select
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                >
                  <option value="">—</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.display_name} ({c.reference})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {isWorks && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Prestataire / Entrepreneur" : "Contractor"}
              </label>
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
              >
                <option value="">—</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.display_name} ({c.reference})
                  </option>
                ))}
              </select>
            </div>
          )}

          {isLease && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  {locale === "fr" ? "Mandant / Propriétaire" : "Owner"}
                </label>
                <select
                  value={ownerId}
                  onChange={(e) => setOwnerId(e.target.value)}
                  className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                >
                  <option value="">—</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.display_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  {locale === "fr" ? "Garant" : "Guarantor"}
                </label>
                <select
                  value={guarantorId}
                  onChange={(e) => setGuarantorId(e.target.value)}
                  className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                >
                  <option value="">—</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.display_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {isSale && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Vendeur / Propriétaire" : "Seller / Owner"}
              </label>
              <select
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
                className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
              >
                <option value="">—</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.display_name}
                  </option>
                ))}
              </select>
              {!ownerId && selectedProperty?.owner_name && (
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  {locale === "fr"
                    ? `Propriétaire indiqué sur le bien : ${selectedProperty.owner_name}`
                    : `Owner noted on property: ${selectedProperty.owner_name}`}
                </p>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Date de début" : "Start date"}
              </label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Date de fin" : "End date"}
              </label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>

          {/* Conditions financières adaptées */}
          {isLease && (
            <div className="space-y-3 rounded-xl border border-gray-100 bg-gray-50/70 p-4 dark:border-gray-800 dark:bg-gray-800/40">
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                    {locale === "fr" ? "Loyer mensuel (XAF)" : "Monthly rent (XAF)"}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={rentAmount}
                    onChange={(e) => setRentAmount(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                    {locale === "fr" ? "Mois d'avance" : "Advance months"}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={60}
                    value={advanceMonths}
                    onChange={(e) => setAdvanceMonths(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                    {locale === "fr" ? "Caution (XAF)" : "Deposit (XAF)"}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                  />
                </div>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {locale === "fr"
                  ? "Total à l'entrée estimé (avance + caution) : "
                  : "Estimated move-in total (advance + deposit): "}
                <strong className="font-mono text-gray-900 dark:text-white">
                  {formatXaf(leaseEntryTotal)}
                </strong>
              </p>
            </div>
          )}

          {(isSale || isWorks) && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  {isSale
                    ? locale === "fr"
                      ? "Prix de vente (XAF)"
                      : "Sale price (XAF)"
                    : locale === "fr"
                      ? "Montant du marché (XAF)"
                      : "Contract total (XAF)"}
                </label>
                <Input
                  type="number"
                  min={0}
                  value={totalAmount}
                  onChange={(e) => setTotalAmount(e.target.value)}
                />
              </div>
              {isMandate && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                    {locale === "fr" ? "Commission (%)" : "Commission (%)"}
                  </label>
                  <Input
                    type="number"
                    step="0.1"
                    min={0}
                    max={100}
                    value={commissionPct}
                    onChange={(e) => setCommissionPct(e.target.value)}
                    placeholder="5"
                  />
                </div>
              )}
            </div>
          )}

          {type === "management_mandate" && (
            <div className="sm:w-1/2">
              <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr"
                  ? "Honoraires de gestion (%)"
                  : "Management fee (%)"}
              </label>
              <Input
                type="number"
                step="0.1"
                min={0}
                max={100}
                value={commissionPct}
                onChange={(e) => setCommissionPct(e.target.value)}
                placeholder="10"
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
              {locale === "fr" ? "Clauses particulières" : "Special clauses"}
            </label>
            <textarea
              value={specialClauses}
              onChange={(e) => setSpecialClauses(e.target.value)}
              rows={3}
              className="w-full rounded-lg border border-gray-300 bg-transparent p-3 text-sm dark:border-gray-700 dark:bg-gray-900"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {locale === "fr" ? "Annuler" : "Cancel"}
            </Button>
            <Button type="submit" isLoading={submitting}>
              {locale === "fr"
                ? "Créer le brouillon & PDF"
                : "Create draft & PDF"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
