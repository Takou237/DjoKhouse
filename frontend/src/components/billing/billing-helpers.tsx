"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  apiFetch,
  type BillingLineItem,
  type ClientListResponse,
  type InvoiceItem,
  type InvoiceSource,
  type InvoiceStatus,
  type InvoiceValidationStatus,
  type PropertyListResponse,
  type QuoteItem,
  type QuoteStatus,
} from "@/lib/api";

export function formatXaf(value: number | null | undefined): string {
  const num = Math.round(Number(value ?? 0));
  return `${num.toLocaleString("fr-FR")} FCFA`;
}

export function formatBps(bps: number | null | undefined): string {
  if (!bps) return "0 %";
  return `${(bps / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;
}

export function InvoiceStatusBadge({
  status,
  locale,
}: {
  status: InvoiceStatus;
  locale: string;
}) {
  const labels: Record<InvoiceStatus, { fr: string; en: string }> = {
    unpaid: { fr: "Impayée", en: "Unpaid" },
    partial: { fr: "Partielle", en: "Partial" },
    paid: { fr: "Payée", en: "Paid" },
    cancelled: { fr: "Annulée", en: "Cancelled" },
  };
  const variant =
    status === "paid"
      ? "success"
      : status === "partial"
        ? "warning"
        : status === "cancelled"
          ? "neutral"
          : "error";
  return (
    <Badge variant={variant}>
      {locale === "fr" ? labels[status].fr : labels[status].en}
    </Badge>
  );
}

export function InvoiceValidationBadge({
  status,
  locale,
}: {
  status: InvoiceValidationStatus;
  locale: string;
}) {
  const labels: Record<InvoiceValidationStatus, { fr: string; en: string }> = {
    pending: { fr: "En attente", en: "Pending" },
    validated: { fr: "Validée", en: "Validated" },
    rejected: { fr: "Rejetée", en: "Rejected" },
  };
  const variant =
    status === "validated"
      ? "success"
      : status === "rejected"
        ? "error"
        : "warning";
  return (
    <Badge variant={variant}>
      {locale === "fr" ? labels[status].fr : labels[status].en}
    </Badge>
  );
}

export function QuoteStatusBadge({
  status,
  locale,
}: {
  status: QuoteStatus;
  locale: string;
}) {
  const labels: Record<QuoteStatus, { fr: string; en: string }> = {
    draft: { fr: "Brouillon", en: "Draft" },
    sent: { fr: "Envoyé", en: "Sent" },
    accepted: { fr: "Accepté", en: "Accepted" },
    rejected: { fr: "Refusé", en: "Rejected" },
    converted: { fr: "Converti", en: "Converted" },
    expired: { fr: "Expiré", en: "Expired" },
  };
  const variant =
    status === "accepted" || status === "converted"
      ? "success"
      : status === "sent"
        ? "brand"
        : status === "rejected"
          ? "error"
          : "neutral";
  return (
    <Badge variant={variant}>
      {locale === "fr" ? labels[status].fr : labels[status].en}
    </Badge>
  );
}

export const PAYMENT_METHOD_OPTIONS = [
  { value: "cash", fr: "Espèces", en: "Cash" },
  { value: "mtn_momo", fr: "MTN Mobile Money", en: "MTN Mobile Money" },
  { value: "orange_money", fr: "Orange Money", en: "Orange Money" },
  { value: "bank_transfer", fr: "Virement bancaire", en: "Bank transfer" },
  { value: "check", fr: "Chèque", en: "Check" },
  { value: "card", fr: "Carte bancaire", en: "Card" },
  { value: "other", fr: "Autre", en: "Other" },
];

export function paymentMethodLabel(method: string, locale: string): string {
  const found = PAYMENT_METHOD_OPTIONS.find((m) => m.value === method);
  if (!found) return method;
  return locale === "fr" ? found.fr : found.en;
}

interface TaxRateRow {
  code: string;
  rate_bps: number;
  is_active: boolean;
}

export function BillingDocumentModal({
  mode,
  locale,
  onClose,
  onSaved,
}: {
  mode: "invoice" | "quote";
  locale: string;
  onClose: () => void;
  onSaved: (created: InvoiceItem | QuoteItem) => void;
}) {
  const isInvoice = mode === "invoice";
  const today = new Date().toISOString().slice(0, 10);

  const [title, setTitle] = useState("");
  const [docLocale, setDocLocale] = useState<"fr" | "en">(
    locale === "en" ? "en" : "fr",
  );
  const [source, setSource] = useState<InvoiceSource>("in_person");
  const [clientId, setClientId] = useState<string>("");
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [propertyId, setPropertyId] = useState<string>("");
  const [issueDate, setIssueDate] = useState(today);
  const [dueDate, setDueDate] = useState("");
  const [discountXaf, setDiscountXaf] = useState("0");
  const [applyVat, setApplyVat] = useState(true);
  const [applyWithholding, setApplyWithholding] = useState(false);
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<BillingLineItem[]>([
    { label: "", description: "", unit_price_xaf: 0, quantity: 1 },
  ]);

  const [clients, setClients] = useState<
    Array<{ id: number; display_name: string; phone: string | null; email: string | null }>
  >([]);
  const [properties, setProperties] = useState<
    Array<{ id: number; reference: string; name: string }>
  >([]);
  const [vatBps, setVatBps] = useState(1925);
  const [withholdingBps, setWithholdingBps] = useState(1000);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [cliRes, propRes, taxRes] = await Promise.all([
          apiFetch<ClientListResponse>("/api/v1/clients?per_page=100"),
          apiFetch<PropertyListResponse>("/api/v1/properties?per_page=100"),
          apiFetch<{ data?: TaxRateRow[]; tax_rates?: TaxRateRow[] }>(
            "/api/v1/tax-rates",
          ),
        ]);
        setClients(
          cliRes.data.map((c) => ({
            id: c.id,
            display_name: c.display_name,
            phone: c.phone,
            email: c.email,
          })),
        );
        setProperties(
          propRes.data.map((p) => ({
            id: p.id,
            reference: p.reference,
            name: p.name,
          })),
        );
        const rates = taxRes.data ?? taxRes.tax_rates ?? [];
        const vat = rates.find((r) => r.code === "vat" && r.is_active);
        const wh = rates.find(
          (r) =>
            (r.code === "withholding_rent" || r.code === "withholding") &&
            r.is_active,
        );
        if (vat) setVatBps(Number(vat.rate_bps));
        if (wh) setWithholdingBps(Number(wh.rate_bps));
      } catch {
        // Defaults remain usable if dropdown fetch fails
      }
    })();
  }, []);

  const preview = useMemo(() => {
    const subtotal = items.reduce(
      (sum, item) =>
        sum + Math.max(0, Number(item.unit_price_xaf) || 0) * Math.max(1, Number(item.quantity) || 1),
      0,
    );
    const discount = Math.max(0, Math.min(Number(discountXaf) || 0, subtotal));
    const taxable = Math.max(0, subtotal - discount);
    const vat = applyVat ? Math.round((taxable * vatBps) / 10000) : 0;
    const wh = applyWithholding
      ? Math.round((taxable * withholdingBps) / 10000)
      : 0;
    const ttc = taxable + vat;
    const net = Math.max(0, ttc - wh);
    return { subtotal, discount, taxable, vat, wh, ttc, net };
  }, [items, discountXaf, applyVat, applyWithholding, vatBps, withholdingBps]);

  function handleClientSelect(idStr: string) {
    setClientId(idStr);
    const found = clients.find((c) => String(c.id) === idStr);
    if (found) {
      setClientName(found.display_name);
      setClientPhone(found.phone ?? "");
      setClientEmail(found.email ?? "");
    }
  }

  function updateItem(idx: number, patch: Partial<BillingLineItem>) {
    setItems((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)),
    );
  }

  function addItem() {
    setItems((prev) => [
      ...prev,
      { label: "", description: "", unit_price_xaf: 0, quantity: 1 },
    ]);
  }

  function removeItem(idx: number) {
    setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const validItems = items.filter((i) => i.label.trim().length > 0);
    if (validItems.length === 0) {
      setError(
        locale === "fr"
          ? "Ajoutez au moins une ligne avec un libellé."
          : "Add at least one line item with a label.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        locale: docLocale,
        title: title.trim(),
        ...(isInvoice ? { source } : {}),
        client_id: clientId ? Number(clientId) : null,
        client_name: clientName.trim() || null,
        client_phone: clientPhone.trim() || null,
        client_email: clientEmail.trim() || null,
        property_id: propertyId ? Number(propertyId) : null,
        ...(isInvoice
          ? { invoice_date: issueDate, due_date: dueDate || null }
          : { issue_date: issueDate, valid_until: dueDate || null }),
        discount_xaf: Math.max(0, Number(discountXaf) || 0),
        apply_vat: applyVat,
        apply_withholding: applyWithholding,
        notes: notes.trim() || null,
        items: validItems.map((i) => ({
          label: i.label.trim(),
          description: i.description?.trim() || null,
          unit_price_xaf: Math.max(0, Math.round(Number(i.unit_price_xaf) || 0)),
          quantity: Math.max(1, Math.round(Number(i.quantity) || 1)),
        })),
      };

      const endpoint = isInvoice ? "/api/v1/invoices" : "/api/v1/quotes";
      const created = await apiFetch<InvoiceItem | QuoteItem>(endpoint, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      onSaved(created);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : locale === "fr"
            ? "Erreur lors de l'enregistrement."
            : "Error while saving.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-gray-900/50 p-4 backdrop-blur-xs">
      <div className="my-6 w-full max-w-4xl rounded-2xl border border-gray-100 bg-white shadow-xl dark:border-gray-800 dark:bg-gray-900">
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 dark:border-gray-800">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              {isInvoice
                ? locale === "fr"
                  ? "Nouvelle facture"
                  : "New invoice"
                : locale === "fr"
                  ? "Nouveau devis"
                  : "New quote"}
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {locale === "fr"
                ? "Calcul automatique en entiers FCFA (TVA & précompte depuis les taux en vigueur)."
                : "Automatic integer XAF computation (VAT & withholding from active rates)."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 p-6">
          {error && <Alert variant="error">{error}</Alert>}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {locale === "fr" ? "Objet / Libellé *" : "Title / Subject *"}
              </label>
              <Input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  locale === "fr"
                    ? "Ex. Loyer commercial Bonanjo — Janvier 2027"
                    : "e.g. Commercial rent Bonanjo — Jan 2027"
                }
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {locale === "fr" ? "Langue du PDF" : "PDF language"}
              </label>
              <select
                value={docLocale}
                onChange={(e) => setDocLocale(e.target.value === "en" ? "en" : "fr")}
                className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              >
                <option value="fr">Français</option>
                <option value="en">English</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {locale === "fr" ? "Client / Prospect" : "Client / Prospect"}
              </label>
              <select
                value={clientId}
                onChange={(e) => handleClientSelect(e.target.value)}
                className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              >
                <option value="">
                  {locale === "fr" ? "— Saisie libre —" : "— Free entry —"}
                </option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.display_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {locale === "fr" ? "Nom affiché" : "Display name"}
              </label>
              <Input
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Nom du client"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {locale === "fr" ? "Téléphone" : "Phone"}
              </label>
              <Input
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="+237 6XX XXX XXX"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {locale === "fr" ? "Bien lié" : "Property"}
              </label>
              <select
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              >
                <option value="">—</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.reference} — {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {locale === "fr" ? "Date d'émission" : "Issue date"}
              </label>
              <Input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {isInvoice
                  ? locale === "fr"
                    ? "Échéance"
                    : "Due date"
                  : locale === "fr"
                    ? "Valable jusqu'au"
                    : "Valid until"}
              </label>
              <Input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
            {isInvoice && (
              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  {locale === "fr" ? "Origine" : "Source"}
                </label>
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value as InvoiceSource)}
                  className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                >
                  <option value="in_person">
                    {locale === "fr" ? "Bureau" : "In person"}
                  </option>
                  <option value="commercial_online">
                    {locale === "fr" ? "Commercial terrain" : "Field sales"}
                  </option>
                  <option value="client_self">
                    {locale === "fr" ? "Client direct" : "Client self"}
                  </option>
                </select>
              </div>
            )}
          </div>

          {/* Line items */}
          <div className="space-y-3 rounded-xl border border-gray-100 bg-gray-50/70 p-4 dark:border-gray-800 dark:bg-gray-800/40">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
                {locale === "fr" ? "Lignes de facturation" : "Line items"}
              </h3>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addItem}
                className="gap-1"
              >
                <Plus className="h-3.5 w-3.5" />
                {locale === "fr" ? "Ajouter une ligne" : "Add line"}
              </Button>
            </div>

            {items.map((row, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-lg border border-gray-200 bg-white p-3 md:grid-cols-12 dark:border-gray-700 dark:bg-gray-900"
              >
                <div className="md:col-span-5">
                  <Input
                    required
                    value={row.label}
                    onChange={(e) => updateItem(idx, { label: e.target.value })}
                    placeholder={
                      locale === "fr" ? "Désignation *" : "Description *"
                    }
                  />
                </div>
                <div className="md:col-span-2">
                  <Input
                    type="number"
                    min={1}
                    value={row.quantity}
                    onChange={(e) =>
                      updateItem(idx, {
                        quantity: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    placeholder="Qté"
                  />
                </div>
                <div className="md:col-span-3">
                  <Input
                    type="number"
                    min={0}
                    value={row.unit_price_xaf}
                    onChange={(e) =>
                      updateItem(idx, {
                        unit_price_xaf: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    placeholder="Prix unit. (FCFA)"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 md:col-span-2">
                  <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                    {formatXaf(
                      (Number(row.unit_price_xaf) || 0) *
                        (Number(row.quantity) || 1),
                    )}
                  </span>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      className="rounded p-1 text-error-500 hover:bg-error-50 dark:hover:bg-error-500/15"
                      aria-label="Remove line"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Tax & summary */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  {locale === "fr" ? "Remise (FCFA)" : "Discount (XAF)"}
                </label>
                <Input
                  type="number"
                  min={0}
                  value={discountXaf}
                  onChange={(e) => setDiscountXaf(e.target.value)}
                />
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
                <input
                  type="checkbox"
                  checked={applyVat}
                  onChange={(e) => setApplyVat(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                />
                {locale === "fr"
                  ? `Appliquer la TVA (${formatBps(vatBps)})`
                  : `Apply VAT (${formatBps(vatBps)})`}
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
                <input
                  type="checkbox"
                  checked={applyWithholding}
                  onChange={(e) => setApplyWithholding(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                />
                {locale === "fr"
                  ? `Appliquer le précompte loyer (${formatBps(withholdingBps)})`
                  : `Apply rent withholding (${formatBps(withholdingBps)})`}
              </label>
              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  {locale === "fr" ? "Notes / Conditions" : "Notes / Terms"}
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                />
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-gray-100 bg-gray-50 p-4 text-sm dark:border-gray-800 dark:bg-gray-800/50">
              <div className="flex justify-between text-gray-600 dark:text-gray-300">
                <span>{locale === "fr" ? "Sous-total HT" : "Subtotal excl. tax"}</span>
                <span className="font-medium">{formatXaf(preview.subtotal)}</span>
              </div>
              {preview.discount > 0 && (
                <div className="flex justify-between text-gray-600 dark:text-gray-300">
                  <span>{locale === "fr" ? "Remise" : "Discount"}</span>
                  <span>- {formatXaf(preview.discount)}</span>
                </div>
              )}
              {applyVat && (
                <div className="flex justify-between text-gray-600 dark:text-gray-300">
                  <span>TVA ({formatBps(vatBps)})</span>
                  <span>+ {formatXaf(preview.vat)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-gray-200 pt-2 font-medium text-gray-900 dark:border-gray-700 dark:text-white">
                <span>Total TTC</span>
                <span>{formatXaf(preview.ttc)}</span>
              </div>
              {applyWithholding && (
                <div className="flex justify-between text-warning-600 dark:text-warning-400">
                  <span>
                    {locale === "fr"
                      ? `Précompte (${formatBps(withholdingBps)})`
                      : `Withholding (${formatBps(withholdingBps)})`}
                  </span>
                  <span>- {formatXaf(preview.wh)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-gray-200 pt-2 text-base font-bold text-brand-700 dark:border-gray-700 dark:text-brand-300">
                <span>{locale === "fr" ? "Net à payer" : "Net payable"}</span>
                <span>{formatXaf(preview.net)}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-gray-100 pt-4 dark:border-gray-800">
            <Button type="button" variant="outline" onClick={onClose}>
              {locale === "fr" ? "Annuler" : "Cancel"}
            </Button>
            <Button type="submit" isLoading={submitting}>
              {isInvoice
                ? locale === "fr"
                  ? "Créer la facture"
                  : "Create invoice"
                : locale === "fr"
                  ? "Créer le devis"
                  : "Create quote"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
