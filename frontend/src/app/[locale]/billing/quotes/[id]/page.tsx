"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import {
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  Printer,
  Send,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import {
  QuoteStatusBadge,
  formatBps,
  formatXaf,
} from "@/components/billing/billing-helpers";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { API_BASE_URL, apiFetch, type QuoteItem } from "@/lib/api";

export default function QuoteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const locale = useLocale();
  const router = useRouter();
  const [quote, setQuote] = useState<QuoteItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [converting, setConverting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const q = await apiFetch<QuoteItem>(`/api/v1/quotes/${id}`);
      setQuote(q);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading quote");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  async function changeStatus(status: string) {
    setError(null);
    try {
      const updated = await apiFetch<QuoteItem>(
        `/api/v1/quotes/${id}/status`,
        { method: "POST", body: JSON.stringify({ status }) },
      );
      setQuote(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    }
  }

  async function handleConvert() {
    setConverting(true);
    setError(null);
    try {
      const res = await apiFetch<{ invoice_id: number }>(
        `/api/v1/quotes/${id}/convert`,
        { method: "POST" },
      );
      router.push(`/${locale}/billing/invoices/${res.invoice_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
      setConverting(false);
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
                  {quote?.reference ?? "..."}
                </h1>
                {quote && (
                  <QuoteStatusBadge status={quote.status} locale={locale} />
                )}
              </div>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {quote?.title}
              </p>
            </div>
          </div>

          {quote && (
            <div className="flex flex-wrap gap-2">
              <a
                href={`${API_BASE_URL}/api/v1/quotes/${quote.id}/pdf`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3.5 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
              >
                <Printer className="h-4 w-4" />
                PDF
              </a>
              {quote.status === "draft" && (
                <Button
                  variant="outline"
                  onClick={() => void changeStatus("sent")}
                  className="gap-1.5"
                >
                  <Send className="h-4 w-4" />
                  {locale === "fr" ? "Marquer envoyé" : "Mark sent"}
                </Button>
              )}
              {(quote.status === "draft" || quote.status === "sent") && (
                <>
                  <Button
                    variant="outline"
                    onClick={() => void changeStatus("accepted")}
                    className="gap-1.5 text-success-600"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {locale === "fr" ? "Accepté" : "Accept"}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => void changeStatus("rejected")}
                    className="gap-1.5 text-error-600"
                  >
                    <XCircle className="h-4 w-4" />
                    {locale === "fr" ? "Refusé" : "Reject"}
                  </Button>
                </>
              )}
              {quote.status !== "converted" ? (
                <Button
                  onClick={() => void handleConvert()}
                  isLoading={converting}
                  className="gap-1.5"
                >
                  <ArrowRightLeft className="h-4 w-4" />
                  {locale === "fr"
                    ? "Convertir en facture"
                    : "Convert to invoice"}
                </Button>
              ) : (
                quote.converted_invoice_id && (
                  <Link
                    href={`/${locale}/billing/invoices/${quote.converted_invoice_id}`}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white hover:bg-brand-700"
                  >
                    {locale === "fr" ? "Voir la facture" : "View invoice"}
                  </Link>
                )
              )}
            </div>
          )}
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        {loading || !quote ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900">
            Loading...
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white lg:col-span-2 dark:border-gray-800 dark:bg-gray-900">
              <div className="border-b border-gray-100 px-5 py-4 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                {locale === "fr" ? "Lignes du devis" : "Quote items"}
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
                  {(quote.items ?? []).map((item, idx) => (
                    <tr key={item.id ?? idx}>
                      <td className="px-5 py-3 font-medium text-gray-900 dark:text-white">
                        {item.label}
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

            <div className="space-y-3 rounded-2xl border border-gray-100 bg-white p-5 text-sm dark:border-gray-800 dark:bg-gray-900">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {locale === "fr" ? "Récapitulatif" : "Summary"}
              </h2>
              <div className="flex justify-between text-gray-600 dark:text-gray-300">
                <span>HT</span>
                <span>{formatXaf(quote.subtotal_xaf)}</span>
              </div>
              {quote.discount_xaf > 0 && (
                <div className="flex justify-between text-gray-600 dark:text-gray-300">
                  <span>{locale === "fr" ? "Remise" : "Discount"}</span>
                  <span>- {formatXaf(quote.discount_xaf)}</span>
                </div>
              )}
              {quote.apply_vat && (
                <div className="flex justify-between text-gray-600 dark:text-gray-300">
                  <span>TVA ({formatBps(quote.vat_rate_bps)})</span>
                  <span>+ {formatXaf(quote.vat_amount_xaf)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-gray-100 pt-2 font-medium text-gray-900 dark:border-gray-800 dark:text-white">
                <span>Total TTC</span>
                <span>{formatXaf(quote.total_ttc_xaf)}</span>
              </div>
              {quote.apply_withholding && (
                <div className="flex justify-between text-warning-600 dark:text-warning-400">
                  <span>
                    {locale === "fr" ? "Précompte" : "Withholding"} (
                    {formatBps(quote.withholding_rate_bps)})
                  </span>
                  <span>- {formatXaf(quote.withholding_amount_xaf)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-gray-100 pt-2 text-base font-bold text-brand-700 dark:border-gray-800 dark:text-brand-300">
                <span>{locale === "fr" ? "Net à payer" : "Net payable"}</span>
                <span>{formatXaf(quote.net_payable_xaf)}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
