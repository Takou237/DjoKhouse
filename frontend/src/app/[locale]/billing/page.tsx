"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  Clock,
  Eye,
  FileText,
  Plus,
  Printer,
  ReceiptText,
  Search,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import {
  BillingDocumentModal,
  InvoiceStatusBadge,
  InvoiceValidationBadge,
  QuoteStatusBadge,
  formatXaf,
} from "@/components/billing/billing-helpers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  API_BASE_URL,
  apiFetch,
  type InvoiceItem,
  type InvoiceListResponse,
  type QuoteItem,
  type QuoteListResponse,
} from "@/lib/api";
import { cn } from "@/lib/utils";

type BillingTab = "invoices" | "quotes" | "pending";

export default function BillingPage() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();

  const [tab, setTab] = useState<BillingTab>("invoices");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [quotes, setQuotes] = useState<QuoteItem[]>([]);
  const [summary, setSummary] = useState<InvoiceListResponse["summary"]>({
    total_invoiced_xaf: 0,
    total_paid_xaf: 0,
    total_due_xaf: 0,
    pending_validation_count: 0,
    unpaid_count: 0,
  });
  const [modalMode, setModalMode] = useState<"invoice" | "quote" | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (tab === "quotes") {
        if (statusFilter) qs.set("status", statusFilter);
        const res = await apiFetch<QuoteListResponse>(
          `/api/v1/quotes?${qs.toString()}`,
        );
        setQuotes(res.data);
      } else {
        if (tab === "pending") qs.set("validation_status", "pending");
        if (statusFilter) qs.set("status", statusFilter);
        const res = await apiFetch<InvoiceListResponse>(
          `/api/v1/invoices?${qs.toString()}`,
        );
        setInvoices(res.data);
        setSummary(res.summary);
      }
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [tab, search, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadData]);

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              {t("billing.title")}
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {t("billing.subtitle")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => setModalMode("quote")}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" />
              {t("billing.newQuote")}
            </Button>
            <Button
              onClick={() => setModalMode("invoice")}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" />
              {t("billing.newInvoice")}
            </Button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {t("billing.kpiInvoiced")}
              </span>
              <span className="rounded-lg bg-brand-50 p-2 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
                <ReceiptText className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-xl font-bold text-gray-900 dark:text-white">
              {formatXaf(summary.total_invoiced_xaf)}
            </p>
          </div>
          <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {t("billing.kpiPaid")}
              </span>
              <span className="rounded-lg bg-success-50 p-2 text-success-600 dark:bg-success-500/15 dark:text-success-400">
                <Wallet className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-xl font-bold text-success-600 dark:text-success-400">
              {formatXaf(summary.total_paid_xaf)}
            </p>
          </div>
          <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {t("billing.kpiDue")}
              </span>
              <span className="rounded-lg bg-error-50 p-2 text-error-600 dark:bg-error-500/15 dark:text-error-400">
                <FileText className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-xl font-bold text-error-600 dark:text-error-400">
              {formatXaf(summary.total_due_xaf)}
            </p>
          </div>
          <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {t("billing.kpiPending")}
              </span>
              <span className="rounded-lg bg-warning-50 p-2 text-warning-600 dark:bg-warning-500/15 dark:text-warning-400">
                <Clock className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-xl font-bold text-gray-900 dark:text-white">
              {summary.pending_validation_count}
            </p>
          </div>
        </div>

        {/* Segmented pill tabs (PEKEGNO style) */}
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-800">
          {(
            [
              { id: "invoices", label: t("billing.tabInvoices") },
              { id: "quotes", label: t("billing.tabQuotes") },
              {
                id: "pending",
                label: `${t("billing.tabPending")} (${summary.pending_validation_count})`,
              },
            ] as Array<{ id: BillingTab; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setStatusFilter("");
              }}
              className={cn(
                "rounded-lg px-4 py-2 text-sm font-medium transition",
                tab === item.id
                  ? "bg-white text-gray-900 shadow-xs dark:bg-gray-900 dark:text-white"
                  : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-4 sm:flex-row sm:items-center dark:border-gray-800 dark:bg-gray-900">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                locale === "fr"
                  ? "Rechercher réf, objet, client, téléphone..."
                  : "Search ref, title, client, phone..."
              }
              className="pl-9"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
          >
            <option value="">
              {locale === "fr" ? "Tous les statuts" : "All statuses"}
            </option>
            {tab === "quotes" ? (
              <>
                <option value="draft">{locale === "fr" ? "Brouillon" : "Draft"}</option>
                <option value="sent">{locale === "fr" ? "Envoyé" : "Sent"}</option>
                <option value="accepted">{locale === "fr" ? "Accepté" : "Accepted"}</option>
                <option value="rejected">{locale === "fr" ? "Refusé" : "Rejected"}</option>
                <option value="converted">{locale === "fr" ? "Converti" : "Converted"}</option>
              </>
            ) : (
              <>
                <option value="unpaid">{locale === "fr" ? "Impayée" : "Unpaid"}</option>
                <option value="partial">{locale === "fr" ? "Partielle" : "Partial"}</option>
                <option value="paid">{locale === "fr" ? "Payée" : "Paid"}</option>
                <option value="cancelled">{locale === "fr" ? "Annulée" : "Cancelled"}</option>
              </>
            )}
          </select>
        </div>

        {/* Table */}
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
          <div className="overflow-x-auto">
            {tab === "quotes" ? (
              <table className="min-w-full divide-y divide-gray-100 text-sm dark:divide-gray-800">
                <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500 dark:bg-gray-800/60 dark:text-gray-400">
                  <tr>
                    <th className="px-4 py-3">{locale === "fr" ? "Référence" : "Ref"}</th>
                    <th className="px-4 py-3">{locale === "fr" ? "Client / Objet" : "Client / Subject"}</th>
                    <th className="px-4 py-3">{locale === "fr" ? "Date" : "Date"}</th>
                    <th className="px-4 py-3 text-right">{locale === "fr" ? "Net à payer" : "Net payable"}</th>
                    <th className="px-4 py-3">{locale === "fr" ? "Statut" : "Status"}</th>
                    <th className="px-4 py-3 text-right">{t("common.actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-gray-500">
                        {t("common.loading")}
                      </td>
                    </tr>
                  ) : quotes.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-gray-500">
                        {locale === "fr" ? "Aucun devis trouvé." : "No quotes found."}
                      </td>
                    </tr>
                  ) : (
                    quotes.map((q) => (
                      <tr key={q.id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-brand-700 dark:text-brand-300">
                          <Link href={`/${locale}/billing/quotes/${q.id}`} className="hover:underline">
                            {q.reference}
                          </Link>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-gray-900 dark:text-white">{q.title}</div>
                          <div className="text-xs text-gray-500 dark:text-gray-400">
                            {q.client_name || "—"}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-gray-600 dark:text-gray-300">
                          {q.issue_date || "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-gray-900 dark:text-white">
                          {formatXaf(q.net_payable_xaf)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <QuoteStatusBadge status={q.status} locale={locale} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Link
                              href={`/${locale}/billing/quotes/${q.id}`}
                              className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-gray-800"
                              title="View"
                            >
                              <Eye className="h-4 w-4" />
                            </Link>
                            <a
                              href={`${API_BASE_URL}/api/v1/quotes/${q.id}/pdf`}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-brand-600 dark:hover:bg-gray-800"
                              title="PDF"
                            >
                              <Printer className="h-4 w-4" />
                            </a>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : (
              <table className="min-w-full divide-y divide-gray-100 text-sm dark:divide-gray-800">
                <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500 dark:bg-gray-800/60 dark:text-gray-400">
                  <tr>
                    <th className="px-4 py-3">{locale === "fr" ? "Référence" : "Ref"}</th>
                    <th className="px-4 py-3">{locale === "fr" ? "Client / Objet" : "Client / Subject"}</th>
                    <th className="px-4 py-3">{locale === "fr" ? "Date" : "Date"}</th>
                    <th className="px-4 py-3 text-right">{locale === "fr" ? "Net / Payé" : "Net / Paid"}</th>
                    <th className="px-4 py-3">{locale === "fr" ? "Paiement" : "Payment"}</th>
                    <th className="px-4 py-3">{locale === "fr" ? "Validation" : "Validation"}</th>
                    <th className="px-4 py-3 text-right">{t("common.actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-gray-500">
                        {t("common.loading")}
                      </td>
                    </tr>
                  ) : invoices.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-gray-500">
                        {locale === "fr" ? "Aucune facture trouvée." : "No invoices found."}
                      </td>
                    </tr>
                  ) : (
                    invoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-brand-700 dark:text-brand-300">
                          <Link href={`/${locale}/billing/invoices/${inv.id}`} className="hover:underline">
                            {inv.reference}
                          </Link>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-gray-900 dark:text-white">{inv.title}</div>
                          <div className="text-xs text-gray-500 dark:text-gray-400">
                            {inv.client_name || "—"}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-gray-600 dark:text-gray-300">
                          {inv.invoice_date || "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="font-semibold text-gray-900 dark:text-white">
                            {formatXaf(inv.net_payable_xaf)}
                          </div>
                          <div className="text-xs text-gray-500 dark:text-gray-400">
                            {formatXaf(inv.amount_paid_xaf)}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <InvoiceStatusBadge status={inv.status} locale={locale} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <InvoiceValidationBadge status={inv.validation_status} locale={locale} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Link
                              href={`/${locale}/billing/invoices/${inv.id}`}
                              className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-gray-800"
                              title="View"
                            >
                              <Eye className="h-4 w-4" />
                            </Link>
                            <a
                              href={`${API_BASE_URL}/api/v1/invoices/${inv.id}/pdf`}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-brand-600 dark:hover:bg-gray-800"
                              title="PDF"
                            >
                              <Printer className="h-4 w-4" />
                            </a>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {modalMode && (
        <BillingDocumentModal
          mode={modalMode}
          locale={locale}
          onClose={() => setModalMode(null)}
          onSaved={(created) => {
            setModalMode(null);
            if (modalMode === "invoice") {
              router.push(`/${locale}/billing/invoices/${created.id}`);
            } else {
              router.push(`/${locale}/billing/quotes/${created.id}`);
            }
          }}
        />
      )}
    </AppShell>
  );
}
