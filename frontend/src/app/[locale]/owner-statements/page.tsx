"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useLocale } from "next-intl";
import {
  CheckCircle2,
  FileDown,
  Landmark,
  Plus,
  ShieldCheck,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  apiFetch,
  ApiError,
  type FinancialAccountItem,
  type OwnerBalanceItem,
  type OwnerStatementItem,
} from "@/lib/api";
import { formatXaf } from "@/lib/utils";

type TabKey = "balances" | "statements";

interface PreviewResult {
  gross_rent_collected_xaf: number;
  management_fee_bps: number;
  management_fee_xaf: number;
  expenses_deducted_xaf: number;
  withholdings_xaf: number;
  net_payable_xaf: number;
}

export default function OwnerStatementsPage() {
  const locale = useLocale() === "en" ? "en" : "fr";
  const { hasPermission } = useAuth();
  const canCreate = hasPermission("mandants.create");
  const canValidate = hasPermission("mandants.validate");
  const canArchive = hasPermission("mandants.update");

  const [tab, setTab] = useState<TabKey>("balances");
  const [balances, setBalances] = useState<OwnerBalanceItem[]>([]);
  const [totals, setTotals] = useState({
    gross_rent_xaf: 0,
    expenses_xaf: 0,
    payouts_xaf: 0,
    net_balance_xaf: 0,
  });
  const [statements, setStatements] = useState<OwnerStatementItem[]>([]);
  const [accounts, setAccounts] = useState<FinancialAccountItem[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create CRG modal
  const [modalOpen, setModalOpen] = useState(false);
  const [ownerId, setOwnerId] = useState("");
  const [periodStart, setPeriodStart] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [periodEnd, setPeriodEnd] = useState(() => {
    const d = new Date();
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    return `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, "0")}-${String(last.getDate()).padStart(2, "0")}`;
  });
  const [periodLabel, setPeriodLabel] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [feePercent, setFeePercent] = useState("10");
  const [withholdings, setWithholdings] = useState("0");
  const [notes, setNotes] = useState("");
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [busy, setBusy] = useState(false);

  async function loadAll() {
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
      const [balRes, stRes] = await Promise.all([
        apiFetch<{
          data: OwnerBalanceItem[];
          totals: {
            gross_rent_xaf: number;
            expenses_xaf: number;
            payouts_xaf: number;
            net_balance_xaf: number;
          };
        }>("/owner-statements/balances"),
        apiFetch<{ data: OwnerStatementItem[] }>(`/owner-statements${qs}`),
      ]);
      setBalances(balRes.data);
      setTotals(balRes.totals);
      setStatements(stRes.data);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : locale === "fr"
            ? "Impossible de charger les fonds mandants."
            : "Failed to load owner funds.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadAll();
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  useEffect(() => {
    apiFetch<{ data?: FinancialAccountItem[] } | FinancialAccountItem[]>("/treasury/accounts")
      .then((res) => setAccounts(Array.isArray(res) ? res : (res.data ?? [])))
      .catch(() => {
        // non-blocking
      });
  }, []);

  function openCreateForOwner(o?: OwnerBalanceItem) {
    setOwnerId(o ? String(o.owner_id) : balances[0] ? String(balances[0].owner_id) : "");
    setFeePercent(o ? String(o.management_fee_bps / 100) : "10");
    setWithholdings("0");
    setNotes("");
    setPreview(null);
    setError(null);
    setModalOpen(true);
  }

  async function runPreview() {
    if (!ownerId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<PreviewResult>("/owner-statements/preview", {
        method: "POST",
        body: JSON.stringify({
          owner_id: Number(ownerId),
          period_start: periodStart,
          period_end: periodEnd,
          management_fee_bps: Math.round(Number(feePercent || 0) * 100),
          withholdings_xaf: Number(withholdings || 0),
        }),
      });
      setPreview(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!ownerId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch("/owner-statements", {
        method: "POST",
        body: JSON.stringify({
          owner_id: Number(ownerId),
          period_start: periodStart,
          period_end: periodEnd,
          period_label: periodLabel.trim() || periodStart.slice(0, 7),
          locale,
          management_fee_bps: Math.round(Number(feePercent || 0) * 100),
          withholdings_xaf: Number(withholdings || 0),
          notes: notes.trim() || null,
        }),
      });
      setModalOpen(false);
      setTab("statements");
      setNotice(
        locale === "fr"
          ? "CRG brouillon généré avec succès."
          : "Draft owner statement created successfully.",
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  async function handleValidate(s: OwnerStatementItem) {
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/owner-statements/${s.id}/validate`, {
        method: "POST",
        body: JSON.stringify({ account_id: accounts[0]?.id ?? null }),
      });
      setNotice(
        locale === "fr"
          ? `CRG ${s.reference} validé (commission enregistrée en fonds propres et PDF cacheté).`
          : `Statement ${s.reference} validated (fee booked and PDF stamped).`,
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Error");
    }
  }

  async function handlePay(s: OwnerStatementItem) {
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/owner-statements/${s.id}/pay`, {
        method: "POST",
        body: JSON.stringify({
          account_id: accounts[0]?.id ?? null,
          payment_method: accounts[0]?.type === "bank" ? "bank_transfer" : "cash",
        }),
      });
      setNotice(
        locale === "fr"
          ? `Reversement ${formatXaf(s.net_payable_xaf)} enregistré pour ${s.reference}.`
          : `Payout ${formatXaf(s.net_payable_xaf)} recorded for ${s.reference}.`,
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Error");
    }
  }

  async function handleArchive(s: OwnerStatementItem) {
    const reason = window.prompt(
      locale === "fr"
        ? `Motif d'archivage du CRG ${s.reference} :`
        : `Reason for archiving ${s.reference}:`,
      locale === "fr" ? "Erreur de période" : "Period correction",
    );
    if (!reason || reason.trim().length < 3) return;
    await apiFetch(`/owner-statements/${s.id}/archive`, {
      method: "POST",
      body: JSON.stringify({ reason: reason.trim() }),
    });
    await loadAll();
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              {locale === "fr"
                ? "Fonds mandants & CRG propriétaires"
                : "Owner Funds & Management Statements (CRG)"}
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {locale === "fr"
                ? "Séparation stricte fonds propres / mandants, calcul Net à reverser et PDF officiels."
                : "Strict separation of own vs. owner funds, net payout calculation and official PDFs."}
            </p>
          </div>
          {canCreate && (
            <Button onClick={() => openCreateForOwner()} className="gap-2">
              <Plus className="h-4 w-4" />
              {locale === "fr" ? "Nouveau CRG" : "New CRG"}
            </Button>
          )}
        </div>

        {/* KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: locale === "fr" ? "Loyers mandants encaissés" : "Gross rent collected",
              value: formatXaf(totals.gross_rent_xaf, locale),
              icon: Landmark,
              tone: "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300",
            },
            {
              label: locale === "fr" ? "Dépenses imputées" : "Deducted expenses",
              value: formatXaf(totals.expenses_xaf, locale),
              icon: Wallet,
              tone: "bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-warning-300",
            },
            {
              label: locale === "fr" ? "Déjà reversé" : "Already paid out",
              value: formatXaf(totals.payouts_xaf, locale),
              icon: CheckCircle2,
              tone: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
            },
            {
              label: locale === "fr" ? "Solde net à reverser" : "Net payable balance",
              value: formatXaf(totals.net_balance_xaf, locale),
              icon: ShieldCheck,
              tone: "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-300",
            },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div
                key={kpi.label}
                className="flex items-center gap-4 rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
              >
                <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${kpi.tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    {kpi.label}
                  </p>
                  <p className="mt-0.5 text-lg font-bold text-gray-900 dark:text-white">
                    {kpi.value}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-gray-200 bg-white p-1 dark:border-gray-800 dark:bg-gray-900">
            <button
              type="button"
              onClick={() => setTab("balances")}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                tab === "balances"
                  ? "bg-brand-600 text-white"
                  : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
              }`}
            >
              {locale === "fr" ? "Balances propriétaires" : "Owner balances"}
            </button>
            <button
              type="button"
              onClick={() => setTab("statements")}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                tab === "statements"
                  ? "bg-brand-600 text-white"
                  : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
              }`}
            >
              {locale === "fr" ? "Historique CRG" : "CRG history"}
            </button>
          </div>

          {tab === "statements" && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
            >
              <option value="">{locale === "fr" ? "Tous les statuts" : "All statuses"}</option>
              <option value="draft">{locale === "fr" ? "Brouillon" : "Draft"}</option>
              <option value="validated">{locale === "fr" ? "Validé" : "Validated"}</option>
              <option value="paid">{locale === "fr" ? "Payé" : "Paid"}</option>
            </select>
          )}
        </div>

        {error && <Alert variant="error">{error}</Alert>}
        {notice && <Alert variant="success">{notice}</Alert>}

        {tab === "balances" ? (
          <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-100 bg-gray-50/70 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:border-gray-800 dark:bg-gray-950/50 dark:text-gray-400">
                  <tr>
                    <th className="px-5 py-3.5">{locale === "fr" ? "Propriétaire" : "Owner"}</th>
                    <th className="px-4 py-3.5 text-right">{locale === "fr" ? "Loyers encaissés" : "Gross rent"}</th>
                    <th className="px-4 py-3.5 text-right">{locale === "fr" ? "Honoraires" : "Fees"}</th>
                    <th className="px-4 py-3.5 text-right">{locale === "fr" ? "Dépenses" : "Expenses"}</th>
                    <th className="px-4 py-3.5 text-right">{locale === "fr" ? "Reversé" : "Paid out"}</th>
                    <th className="px-4 py-3.5 text-right">{locale === "fr" ? "Solde net" : "Net balance"}</th>
                    <th className="px-5 py-3.5 text-right">{locale === "fr" ? "Action" : "Action"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-gray-400">
                        {locale === "fr" ? "Chargement..." : "Loading..."}
                      </td>
                    </tr>
                  ) : balances.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-gray-400">
                        {locale === "fr"
                          ? "Aucun propriétaire / compte mandant enregistré."
                          : "No owner accounts found yet."}
                      </td>
                    </tr>
                  ) : (
                    balances.map((b) => (
                      <tr key={b.owner_id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                        <td className="px-5 py-4">
                          <p className="font-semibold text-gray-900 dark:text-white">{b.owner_name}</p>
                          <p className="text-xs text-gray-400">
                            {b.phone ?? b.email ?? `Taux : ${b.management_fee_bps / 100}%`}
                          </p>
                        </td>
                        <td className="px-4 py-4 text-right font-mono text-xs">
                          {formatXaf(b.gross_rent_collected_xaf, locale)}
                        </td>
                        <td className="px-4 py-4 text-right font-mono text-xs text-gray-500">
                          -{formatXaf(b.estimated_fee_xaf, locale)} ({b.management_fee_bps / 100}%)
                        </td>
                        <td className="px-4 py-4 text-right font-mono text-xs text-error-600">
                          -{formatXaf(b.expenses_xaf, locale)}
                        </td>
                        <td className="px-4 py-4 text-right font-mono text-xs text-gray-500">
                          -{formatXaf(b.payouts_xaf, locale)}
                        </td>
                        <td className="px-4 py-4 text-right font-mono text-xs font-bold text-gray-900 dark:text-white">
                          {formatXaf(b.net_balance_xaf, locale)}
                        </td>
                        <td className="px-5 py-4 text-right">
                          {canCreate && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openCreateForOwner(b)}
                            >
                              {locale === "fr" ? "Générer CRG" : "Generate CRG"}
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-100 bg-gray-50/70 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:border-gray-800 dark:bg-gray-950/50 dark:text-gray-400">
                  <tr>
                    <th className="px-5 py-3.5">{locale === "fr" ? "Référence" : "Reference"}</th>
                    <th className="px-4 py-3.5">{locale === "fr" ? "Propriétaire" : "Owner"}</th>
                    <th className="px-4 py-3.5">{locale === "fr" ? "Période" : "Period"}</th>
                    <th className="px-4 py-3.5 text-right">{locale === "fr" ? "Net à reverser" : "Net payable"}</th>
                    <th className="px-4 py-3.5">{locale === "fr" ? "Statut" : "Status"}</th>
                    <th className="px-5 py-3.5 text-right">{locale === "fr" ? "Actions" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {statements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-gray-400">
                        {locale === "fr" ? "Aucun CRG généré." : "No statements generated yet."}
                      </td>
                    </tr>
                  ) : (
                    statements.map((s) => (
                      <tr key={s.id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                        <td className="px-5 py-4 font-mono text-xs font-semibold text-gray-900 dark:text-white">
                          {s.reference}
                        </td>
                        <td className="px-4 py-4">{s.owner_name ?? "—"}</td>
                        <td className="px-4 py-4 text-xs text-gray-500">
                          {s.period_label} ({s.period_start} → {s.period_end})
                        </td>
                        <td className="px-4 py-4 text-right font-mono text-xs font-bold text-gray-900 dark:text-white">
                          {formatXaf(s.net_payable_xaf, locale)}
                        </td>
                        <td className="px-4 py-4">
                          <Badge
                            variant={
                              s.status === "paid"
                                ? "success"
                                : s.status === "validated"
                                  ? "brand"
                                  : "warning"
                            }
                          >
                            {s.status === "paid"
                              ? locale === "fr"
                                ? "Payé"
                                : "Paid"
                              : s.status === "validated"
                                ? locale === "fr"
                                  ? "Validé"
                                  : "Validated"
                                : locale === "fr"
                                  ? "Brouillon"
                                  : "Draft"}
                          </Badge>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {s.pdf_url && (
                              <a
                                href={s.pdf_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-medium text-brand-600 hover:bg-brand-50 dark:border-gray-700 dark:text-brand-300"
                              >
                                <FileDown className="h-3.5 w-3.5" />
                                PDF
                              </a>
                            )}
                            {s.status === "draft" && canValidate && (
                              <Button size="sm" onClick={() => void handleValidate(s)}>
                                {locale === "fr" ? "Valider DG" : "Validate"}
                              </Button>
                            )}
                            {s.status === "validated" && canValidate && (
                              <Button size="sm" onClick={() => void handlePay(s)}>
                                {locale === "fr" ? "Reverser" : "Pay out"}
                              </Button>
                            )}
                            {s.status === "draft" && canArchive && (
                              <button
                                type="button"
                                onClick={() => void handleArchive(s)}
                                className="rounded-lg border border-gray-200 p-1.5 text-error-600 hover:bg-error-50 dark:border-gray-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Generate CRG Modal */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-lg rounded-2xl border border-gray-100 bg-white p-6 shadow-xl dark:border-gray-800 dark:bg-gray-900">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                  {locale === "fr" ? "Générer un CRG" : "Generate owner statement"}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    {locale === "fr" ? "Propriétaire / Mandant *" : "Owner *"}
                  </label>
                  <select
                    required
                    value={ownerId}
                    onChange={(e) => {
                      setOwnerId(e.target.value);
                      setPreview(null);
                    }}
                    className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                  >
                    <option value="">—</option>
                    {balances.map((b) => (
                      <option key={b.owner_id} value={String(b.owner_id)}>
                        {b.owner_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Début période" : "Period start"}
                    </label>
                    <Input
                      required
                      type="date"
                      value={periodStart}
                      onChange={(e) => setPeriodStart(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Fin période" : "Period end"}
                    </label>
                    <Input
                      required
                      type="date"
                      value={periodEnd}
                      onChange={(e) => setPeriodEnd(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Libellé période" : "Label"}
                    </label>
                    <Input
                      value={periodLabel}
                      onChange={(e) => setPeriodLabel(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Honoraires (%)" : "Fee (%)"}
                    </label>
                    <Input
                      type="number"
                      step="0.25"
                      min="0"
                      max="50"
                      value={feePercent}
                      onChange={(e) => setFeePercent(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Retenues (FCFA)" : "Withholdings"}
                    </label>
                    <Input
                      type="number"
                      min="0"
                      value={withholdings}
                      onChange={(e) => setWithholdings(e.target.value)}
                    />
                  </div>
                </div>

                {preview && (
                  <div className="space-y-1.5 rounded-xl border border-brand-200 bg-brand-50/50 p-3 text-xs dark:border-brand-500/30 dark:bg-brand-500/10">
                    <div className="flex justify-between">
                      <span>{locale === "fr" ? "Loyers encaissés" : "Gross rent"}</span>
                      <span className="font-mono font-medium">
                        {formatXaf(preview.gross_rent_collected_xaf, locale)}
                      </span>
                    </div>
                    <div className="flex justify-between text-gray-600 dark:text-gray-300">
                      <span>{locale === "fr" ? "Honoraires" : "Fees"}</span>
                      <span className="font-mono">-{formatXaf(preview.management_fee_xaf, locale)}</span>
                    </div>
                    <div className="flex justify-between text-gray-600 dark:text-gray-300">
                      <span>{locale === "fr" ? "Dépenses imputées" : "Expenses"}</span>
                      <span className="font-mono">-{formatXaf(preview.expenses_deducted_xaf, locale)}</span>
                    </div>
                    <div className="flex justify-between text-gray-600 dark:text-gray-300">
                      <span>{locale === "fr" ? "Retenues" : "Withholdings"}</span>
                      <span className="font-mono">-{formatXaf(preview.withholdings_xaf, locale)}</span>
                    </div>
                    <div className="flex justify-between border-t border-brand-200 pt-1.5 text-sm font-bold text-brand-700 dark:border-brand-500/30 dark:text-brand-300">
                      <span>{locale === "fr" ? "Net à reverser" : "Net payable"}</span>
                      <span className="font-mono">{formatXaf(preview.net_payable_xaf, locale)}</span>
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    {locale === "fr" ? "Observations" : "Notes"}
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
                  />
                </div>

                <div className="flex flex-wrap justify-between gap-2 pt-2">
                  <Button type="button" variant="outline" isLoading={busy} onClick={() => void runPreview()}>
                    {locale === "fr" ? "Aperçu calcul" : "Preview calculation"}
                  </Button>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                      {locale === "fr" ? "Annuler" : "Cancel"}
                    </Button>
                    <Button type="submit" isLoading={busy}>
                      {locale === "fr" ? "Créer brouillon CRG" : "Create draft CRG"}
                    </Button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
