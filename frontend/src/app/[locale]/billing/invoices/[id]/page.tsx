"use client";

import { use, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Plus,
  Printer,
  X,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import {
  InvoiceStatusBadge,
  InvoiceValidationBadge,
  PAYMENT_METHOD_OPTIONS,
  formatBps,
  formatXaf,
  paymentMethodLabel,
} from "@/components/billing/billing-helpers";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  API_BASE_URL,
  apiFetch,
  type FinancialAccountItem,
  type InvoiceItem,
} from "@/lib/api";

export default function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const locale = useLocale();
  const [invoice, setInvoice] = useState<InvoiceItem | null>(null);
  const [accounts, setAccounts] = useState<FinancialAccountItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("cash");
  const [payAccountId, setPayAccountId] = useState("");
  const [payRef, setPayRef] = useState("");
  const [payComment, setPayComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [inv, accRes] = await Promise.all([
        apiFetch<InvoiceItem>(`/api/v1/invoices/${id}`),
        apiFetch<{ data: FinancialAccountItem[] }>(
          "/api/v1/treasury/accounts",
        ).catch(() => ({ data: [] })),
      ]);
      setInvoice(inv);
      setAccounts(accRes.data ?? []);
      if (inv.balance_due_xaf > 0) {
        setPayAmount(String(inv.balance_due_xaf));
      }
      if ((accRes.data ?? []).length > 0 && !payAccountId) {
        setPayAccountId(String(accRes.data[0].id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading invoice");
    } finally {
      setLoading(false);
    }
  }, [id, payAccountId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  async function handleValidate() {
    setError(null);
    try {
      const updated = await apiFetch<InvoiceItem>(
        `/api/v1/invoices/${id}/validate`,
        { method: "POST" },
      );
      setInvoice(updated);
      setFeedback(
        locale === "fr" ? "Facture validée avec succès." : "Invoice validated.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    }
  }

  async function handleReject() {
    const reason = window.prompt(
      locale === "fr" ? "Motif du rejet :" : "Rejection reason:",
    );
    if (!reason || reason.trim().length < 3) return;
    setError(null);
    try {
      const updated = await apiFetch<InvoiceItem>(
        `/api/v1/invoices/${id}/reject`,
        { method: "POST", body: JSON.stringify({ reason: reason.trim() }) },
      );
      setInvoice(updated);
      setFeedback(locale === "fr" ? "Facture rejetée." : "Invoice rejected.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    }
  }

  async function handleCancel() {
    const reason = window.prompt(
      locale === "fr" ? "Motif d'annulation :" : "Cancellation reason:",
    );
    if (!reason || reason.trim().length < 3) return;
    setError(null);
    try {
      const updated = await apiFetch<InvoiceItem>(
        `/api/v1/invoices/${id}/cancel`,
        { method: "POST", body: JSON.stringify({ reason: reason.trim() }) },
      );
      setInvoice(updated);
      setFeedback(locale === "fr" ? "Facture annulée." : "Invoice cancelled.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    }
  }

  async function handlePaymentSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{
        receipt_number: string;
        invoice: InvoiceItem;
      }>(`/api/v1/invoices/${id}/payments`, {
        method: "POST",
        body: JSON.stringify({
          amount_xaf: Math.round(Number(payAmount) || 0),
          payment_method: payMethod,
          treasury_account_id: payAccountId ? Number(payAccountId) : null,
          reference: payRef.trim() || null,
          comment: payComment.trim() || null,
          book_to_treasury: Boolean(payAccountId),
        }),
      });
      setInvoice(res.invoice);
      setPayOpen(false);
      setPayRef("");
      setPayComment("");
      setFeedback(
        locale === "fr"
          ? `Règlement enregistré — Reçu ${res.receipt_number}.`
          : `Payment recorded — Receipt ${res.receipt_number}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Link
              href={`/${locale}/billing`}
              className="rounded-lg border border-gray-200 bg-white p-2 text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                  {invoice?.reference ?? "..."}
                </h1>
                {invoice && (
                  <>
                    <InvoiceStatusBadge status={invoice.status} locale={locale} />
                    <InvoiceValidationBadge
                      status={invoice.validation_status}
                      locale={locale}
                    />
                  </>
                )}
              </div>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {invoice?.title}
              </p>
            </div>
          </div>

          {invoice && (
            <div className="flex flex-wrap gap-2">
              <a
                href={`${API_BASE_URL}/api/v1/invoices/${invoice.id}/pdf`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3.5 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
              >
                <Printer className="h-4 w-4" />
                PDF
              </a>
              {invoice.status !== "cancelled" && invoice.balance_due_xaf > 0 && (
                <Button onClick={() => setPayOpen(true)} className="gap-1.5">
                  <Plus className="h-4 w-4" />
                  {locale === "fr" ? "Encaisser" : "Record payment"}
                </Button>
              )}
              {invoice.status !== "cancelled" &&
                invoice.validation_status !== "validated" && (
                  <Button
                    variant="outline"
                    onClick={() => void handleValidate()}
                    className="gap-1.5 text-success-600"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {locale === "fr" ? "Valider" : "Validate"}
                  </Button>
                )}
              {invoice.status !== "cancelled" &&
                invoice.validation_status === "pending" && (
                  <Button
                    variant="outline"
                    onClick={() => void handleReject()}
                    className="gap-1.5 text-error-600"
                  >
                    <XCircle className="h-4 w-4" />
                    {locale === "fr" ? "Rejeter" : "Reject"}
                  </Button>
                )}
              {invoice.status !== "cancelled" && (
                <Button
                  variant="outline"
                  onClick={() => void handleCancel()}
                  className="gap-1.5 text-gray-600"
                >
                  <Ban className="h-4 w-4" />
                  {locale === "fr" ? "Annuler" : "Cancel"}
                </Button>
              )}
            </div>
          )}
        </div>

        {error && <Alert variant="error">{error}</Alert>}
        {feedback && <Alert variant="success">{feedback}</Alert>}
        {invoice?.rejection_reason && (
          <Alert variant="error">
            <strong>{locale === "fr" ? "Motif du rejet :" : "Rejection reason:"}</strong>{" "}
            {invoice.rejection_reason}
          </Alert>
        )}

        {loading || !invoice ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900">
            Loading...
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              {/* Items */}
              <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
                <div className="border-b border-gray-100 px-5 py-4 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                  {locale === "fr" ? "Détail des prestations" : "Line items"}
                </div>
                <table className="min-w-full divide-y divide-gray-100 text-sm dark:divide-gray-800">
                  <thead className="bg-gray-50 text-left text-xs font-medium text-gray-500 dark:bg-gray-800/60 dark:text-gray-400">
                    <tr>
                      <th className="px-5 py-3">{locale === "fr" ? "Désignation" : "Label"}</th>
                      <th className="px-5 py-3 text-right">{locale === "fr" ? "Qté" : "Qty"}</th>
                      <th className="px-5 py-3 text-right">{locale === "fr" ? "P.U." : "Unit"}</th>
                      <th className="px-5 py-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {(invoice.items ?? []).map((item, idx) => (
                      <tr key={item.id ?? idx}>
                        <td className="px-5 py-3">
                          <div className="font-medium text-gray-900 dark:text-white">
                            {item.label}
                          </div>
                          {item.description && (
                            <div className="text-xs text-gray-500">{item.description}</div>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right text-gray-600 dark:text-gray-300">
                          {item.quantity}
                        </td>
                        <td className="px-5 py-3 text-right text-gray-600 dark:text-gray-300">
                          {formatXaf(item.unit_price_xaf)}
                        </td>
                        <td className="px-5 py-3 text-right font-semibold text-gray-900 dark:text-white">
                          {formatXaf(item.line_total_xaf)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Payments */}
              <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
                <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-800">
                  <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    {locale === "fr" ? "Historique des règlements" : "Payment history"}
                  </span>
                </div>
                {(invoice.payments ?? []).length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-gray-500">
                    {locale === "fr"
                      ? "Aucun paiement enregistré pour cette facture."
                      : "No payments recorded yet."}
                  </p>
                ) : (
                  <table className="min-w-full divide-y divide-gray-100 text-sm dark:divide-gray-800">
                    <thead className="bg-gray-50 text-left text-xs font-medium text-gray-500 dark:bg-gray-800/60 dark:text-gray-400">
                      <tr>
                        <th className="px-5 py-3">{locale === "fr" ? "Reçu" : "Receipt"}</th>
                        <th className="px-5 py-3">Date</th>
                        <th className="px-5 py-3">{locale === "fr" ? "Mode" : "Method"}</th>
                        <th className="px-5 py-3 text-right">{locale === "fr" ? "Montant" : "Amount"}</th>
                        <th className="px-5 py-3 text-right">PDF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {(invoice.payments ?? []).map((p) => (
                        <tr key={p.id}>
                          <td className="px-5 py-3 font-mono text-xs font-semibold text-brand-700 dark:text-brand-300">
                            {p.receipt_number}
                          </td>
                          <td className="px-5 py-3 text-gray-600 dark:text-gray-300">
                            {p.received_at}
                          </td>
                          <td className="px-5 py-3 text-gray-600 dark:text-gray-300">
                            {paymentMethodLabel(p.payment_method, locale)}
                            {p.reference ? ` (${p.reference})` : ""}
                          </td>
                          <td className="px-5 py-3 text-right font-semibold text-success-600 dark:text-success-400">
                            {formatXaf(p.amount_xaf)}
                          </td>
                          <td className="px-5 py-3 text-right">
                            <a
                              href={`${API_BASE_URL}/api/v1/invoices/${invoice.id}/payments/${p.id}/receipt`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-brand-600 dark:hover:bg-gray-800"
                              title="Receipt PDF"
                            >
                              <Printer className="h-4 w-4" />
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {/* Right summary */}
            <div className="space-y-6">
              <div className="space-y-3 rounded-2xl border border-gray-100 bg-white p-5 text-sm dark:border-gray-800 dark:bg-gray-900">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  {locale === "fr" ? "Récapitulatif financier" : "Financial summary"}
                </h2>
                <div className="flex justify-between text-gray-600 dark:text-gray-300">
                  <span>HT</span>
                  <span>{formatXaf(invoice.subtotal_xaf)}</span>
                </div>
                {invoice.discount_xaf > 0 && (
                  <div className="flex justify-between text-gray-600 dark:text-gray-300">
                    <span>{locale === "fr" ? "Remise" : "Discount"}</span>
                    <span>- {formatXaf(invoice.discount_xaf)}</span>
                  </div>
                )}
                {invoice.apply_vat && (
                  <div className="flex justify-between text-gray-600 dark:text-gray-300">
                    <span>TVA ({formatBps(invoice.vat_rate_bps)})</span>
                    <span>+ {formatXaf(invoice.vat_amount_xaf)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-gray-100 pt-2 font-medium text-gray-900 dark:border-gray-800 dark:text-white">
                  <span>Total TTC</span>
                  <span>{formatXaf(invoice.total_ttc_xaf)}</span>
                </div>
                {invoice.apply_withholding && (
                  <div className="flex justify-between text-warning-600 dark:text-warning-400">
                    <span>
                      {locale === "fr" ? "Précompte" : "Withholding"} (
                      {formatBps(invoice.withholding_rate_bps)})
                    </span>
                    <span>- {formatXaf(invoice.withholding_amount_xaf)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-gray-100 pt-2 text-base font-bold text-gray-900 dark:border-gray-800 dark:text-white">
                  <span>{locale === "fr" ? "Net à payer" : "Net payable"}</span>
                  <span>{formatXaf(invoice.net_payable_xaf)}</span>
                </div>
                <div className="flex justify-between text-success-600 dark:text-success-400">
                  <span>{locale === "fr" ? "Déjà payé" : "Paid"}</span>
                  <span className="font-semibold">{formatXaf(invoice.amount_paid_xaf)}</span>
                </div>
                <div className="flex justify-between border-t border-gray-100 pt-2 text-base font-bold text-brand-700 dark:border-gray-800 dark:text-brand-300">
                  <span>{locale === "fr" ? "Reste dû" : "Balance due"}</span>
                  <span>{formatXaf(invoice.balance_due_xaf)}</span>
                </div>
              </div>

              <div className="space-y-2 rounded-2xl border border-gray-100 bg-white p-5 text-sm dark:border-gray-800 dark:bg-gray-900">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  {locale === "fr" ? "Client & Informations" : "Client & Info"}
                </h2>
                <p className="font-medium text-gray-900 dark:text-white">
                  {invoice.client_name || "—"}
                </p>
                {invoice.client_phone && (
                  <p className="text-gray-600 dark:text-gray-300">{invoice.client_phone}</p>
                )}
                {invoice.client_email && (
                  <p className="text-gray-600 dark:text-gray-300">{invoice.client_email}</p>
                )}
                <div className="border-t border-gray-100 pt-2 text-xs text-gray-500 dark:border-gray-800">
                  <div>
                    {locale === "fr" ? "Émise le" : "Issued"}: {invoice.invoice_date}
                  </div>
                  {invoice.due_date && (
                    <div>
                      {locale === "fr" ? "Échéance" : "Due"}: {invoice.due_date}
                    </div>
                  )}
                  {invoice.quote_reference && (
                    <div>
                      {locale === "fr" ? "Issue du devis" : "From quote"}:{" "}
                      <span className="font-mono">{invoice.quote_reference}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {payOpen && invoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-gray-100 bg-white shadow-xl dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-800">
              <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                {locale === "fr" ? "Enregistrer un règlement" : "Record payment"}
              </h3>
              <button
                type="button"
                onClick={() => setPayOpen(false)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handlePaymentSubmit} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                  {locale === "fr"
                    ? `Montant (max ${formatXaf(invoice.balance_due_xaf)})`
                    : `Amount (max ${formatXaf(invoice.balance_due_xaf)})`}
                </label>
                <Input
                  type="number"
                  required
                  min={1}
                  max={invoice.balance_due_xaf}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                  {locale === "fr" ? "Mode de paiement" : "Payment method"}
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                >
                  {PAYMENT_METHOD_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {locale === "fr" ? m.fr : m.en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                  {locale === "fr"
                    ? "Compte de trésorerie (comptabilisation auto)"
                    : "Treasury account (auto-booking)"}
                </label>
                <select
                  value={payAccountId}
                  onChange={(e) => setPayAccountId(e.target.value)}
                  className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                >
                  <option value="">
                    {locale === "fr" ? "— Ne pas comptabiliser —" : "— Do not book —"}
                  </option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                  {locale === "fr" ? "Référence Mobile Money / Banque" : "Transaction ref"}
                </label>
                <Input
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="Ex. MOMO-2026-..."
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium uppercase text-gray-500">
                  {locale === "fr" ? "Commentaire" : "Comment"}
                </label>
                <Input
                  value={payComment}
                  onChange={(e) => setPayComment(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPayOpen(false)}
                >
                  {locale === "fr" ? "Annuler" : "Cancel"}
                </Button>
                <Button type="submit" isLoading={submitting}>
                  {locale === "fr" ? "Enregistrer & émettre reçu" : "Save & issue receipt"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
