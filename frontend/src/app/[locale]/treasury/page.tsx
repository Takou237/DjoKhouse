"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowLeftRight,
  Banknote,
  CheckCircle2,
  Download,
  Landmark,
  Plus,
  Smartphone,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  API_EXPORT_BASE,
  apiFetch,
  apiUpload,
  type FinancialAccountItem,
  type FinancialCategoryItem,
  type TransactionItem,
  type TreasuryReportRow,
} from "@/lib/api";
import { cn } from "@/lib/utils";

function fmtXaf(n: number): string {
  return `${Math.round(n).toLocaleString("fr-FR")} FCFA`;
}

export default function TreasuryPage() {
  const t = useTranslations("treasury");
  const locale = useLocale();
  const { hasPermission } = useAuth();
  const canCreate = hasPermission("transactions.create");
  const canValidate = hasPermission("transactions.validate");

  const [tab, setTab] = useState<"journal" | "transfer" | "report">("journal");
  const [accounts, setAccounts] = useState<FinancialAccountItem[]>([]);
  const [totalBalance, setTotalBalance] = useState(0);
  const [categories, setCategories] = useState<FinancialCategoryItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [totals, setTotals] = useState({
    income_xaf: 0,
    expense_xaf: 0,
    net_xaf: 0,
  });
  const [reportRows, setReportRows] = useState<TreasuryReportRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Filters
  const [filterType, setFilterType] = useState("");
  const [filterAccount, setFilterAccount] = useState("");

  // New transaction form
  const [txType, setTxType] = useState<"income" | "expense">("income");
  const [txAccount, setTxAccount] = useState("");
  const [txCategory, setTxCategory] = useState("");
  const [txMethod, setTxMethod] = useState("cash");
  const [txAmount, setTxAmount] = useState("");
  const [txDate, setTxDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [txLabel, setTxLabel] = useState("");
  const [txReceipt, setTxReceipt] = useState<File | null>(null);

  // Transfer form
  const [trFrom, setTrFrom] = useState("");
  const [trTo, setTrTo] = useState("");
  const [trAmount, setTrAmount] = useState("");
  const [trDate, setTrDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [trLabel, setTrLabel] = useState("Virement interne");

  const loadAll = useCallback(async () => {
    try {
      const [accRes, catRes, txRes, repRes] = await Promise.all([
        apiFetch<{ data: FinancialAccountItem[]; total_balance_xaf: number }>(
          "/treasury/accounts",
        ),
        apiFetch<{ data: FinancialCategoryItem[] }>("/treasury/categories"),
        apiFetch<{
          data: TransactionItem[];
          totals: { income_xaf: number; expense_xaf: number; net_xaf: number };
        }>(
          `/treasury/transactions?${new URLSearchParams({
            ...(filterType ? { type: filterType } : {}),
            ...(filterAccount ? { account_id: filterAccount } : {}),
          }).toString()}`,
        ),
        apiFetch<{ rows: TreasuryReportRow[] }>("/treasury/report"),
      ]);
      setAccounts(accRes.data);
      setTotalBalance(accRes.total_balance_xaf);
      setCategories(catRes.data);
      setTransactions(txRes.data);
      setTotals(txRes.totals);
      setReportRows(repRes.rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    }
  }, [filterType, filterAccount]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadAll();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadAll]);

  async function handleCreateTx(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      const fd = new FormData();
      fd.append("type", txType);
      fd.append("account_id", txAccount);
      fd.append("category_id", txCategory);
      fd.append("payment_method", txMethod);
      fd.append("amount_xaf", txAmount);
      fd.append("transaction_date", txDate);
      fd.append("label", txLabel.trim());
      if (txReceipt) fd.append("receipt", txReceipt);
      await apiUpload("/treasury/transactions", fd);
      setTxAmount("");
      setTxLabel("");
      setTxReceipt(null);
      setSuccess(
        locale === "fr" ? "Écriture enregistrée." : "Entry recorded.",
      );
      void loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    }
  }

  async function handleTransfer(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await apiFetch("/treasury/transfers", {
        method: "POST",
        body: JSON.stringify({
          from_account_id: Number(trFrom),
          to_account_id: Number(trTo),
          amount_xaf: Number(trAmount),
          transaction_date: trDate,
          label: trLabel.trim(),
        }),
      });
      setTrAmount("");
      setSuccess(
        locale === "fr"
          ? "Virement interne exécuté (exclu du CA et des charges)."
          : "Internal transfer completed (excluded from revenue/expenses).",
      );
      void loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    }
  }

  const filteredCats = categories.filter((c) => c.type === txType);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">
              {t("title")}
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {t("subtitle")}
            </p>
          </div>
          <a
            href={`${API_EXPORT_BASE}/treasury/report/export`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
          >
            <Download className="h-4 w-4" />
            {locale === "fr" ? "Export bilan CSV" : "Export CSV report"}
          </a>
        </div>

        {error && <Alert variant="error">{error}</Alert>}
        {success && <Alert variant="success">{success}</Alert>}

        {/* Cartes soldes en temps réel */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-2xl border border-brand-200 bg-brand-50/50 p-4 dark:border-brand-800 dark:bg-brand-950/30">
            <div className="flex items-center justify-between text-xs text-brand-700 dark:text-brand-300">
              <span>{locale === "fr" ? "Solde total" : "Total balance"}</span>
              <Wallet className="h-4 w-4" />
            </div>
            <p className="mt-2 font-mono text-lg font-bold text-gray-900 dark:text-white">
              {fmtXaf(totalBalance)}
            </p>
          </div>
          {accounts.map((acc) => {
            const Icon =
              acc.type === "cash"
                ? Banknote
                : acc.type === "bank"
                  ? Landmark
                  : Smartphone;
            return (
              <div
                key={acc.id}
                className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900"
              >
                <div className="flex items-center justify-between text-xs text-gray-500">
                  <span className="truncate">{acc.name}</span>
                  <Icon className="h-4 w-4 shrink-0 text-gray-400" />
                </div>
                <p className="mt-2 font-mono text-base font-semibold text-gray-900 dark:text-white">
                  {fmtXaf(acc.current_balance_xaf)}
                </p>
              </div>
            );
          })}
        </div>

        {/* Barre d'onglets PEKEGNO */}
        <div className="inline-flex rounded-xl bg-gray-100 p-1 dark:bg-gray-800/70">
          {(
            [
              ["journal", locale === "fr" ? "Journal des écritures" : "Ledger"],
              ["transfer", locale === "fr" ? "Virement interne" : "Internal transfer"],
              ["report", locale === "fr" ? "Bilan par catégorie" : "Category report"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={cn(
                "rounded-lg px-4 py-2 text-xs font-medium transition-all",
                tab === key
                  ? "bg-white text-gray-900 shadow-xs dark:bg-gray-900 dark:text-white"
                  : "text-gray-600 hover:text-gray-900 dark:text-gray-400",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "journal" && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                <p className="text-xs text-gray-500">
                  {locale === "fr" ? "Entrées (hors virements)" : "Income (excl. transfers)"}
                </p>
                <p className="mt-1 font-mono text-base font-semibold text-success-600">
                  {fmtXaf(totals.income_xaf)}
                </p>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                <p className="text-xs text-gray-500">
                  {locale === "fr" ? "Sorties (hors virements)" : "Expenses (excl. transfers)"}
                </p>
                <p className="mt-1 font-mono text-base font-semibold text-error-600">
                  {fmtXaf(totals.expense_xaf)}
                </p>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                <p className="text-xs text-gray-500">
                  {locale === "fr" ? "Solde net période" : "Net flow"}
                </p>
                <p className="mt-1 font-mono text-base font-semibold text-gray-900 dark:text-white">
                  {fmtXaf(totals.net_xaf)}
                </p>
              </div>
            </div>

            {canCreate && (
              <form
                onSubmit={handleCreateTx}
                className="grid gap-3 rounded-2xl border border-gray-100 bg-white p-4 sm:grid-cols-4 dark:border-gray-800 dark:bg-gray-900"
              >
                <select
                  value={txType}
                  onChange={(e) => {
                    setTxType(e.target.value as "income" | "expense");
                    setTxCategory("");
                  }}
                  className="h-10 rounded-lg border border-gray-300 bg-transparent px-3 text-xs dark:border-gray-700 dark:bg-gray-900"
                >
                  <option value="income">
                    {locale === "fr" ? "Entrée" : "Income"}
                  </option>
                  <option value="expense">
                    {locale === "fr" ? "Sortie" : "Expense"}
                  </option>
                </select>
                <select
                  value={txAccount}
                  onChange={(e) => setTxAccount(e.target.value)}
                  required
                  className="h-10 rounded-lg border border-gray-300 bg-transparent px-3 text-xs dark:border-gray-700 dark:bg-gray-900"
                >
                  <option value="">{locale === "fr" ? "Compte..." : "Account..."}</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <select
                  value={txCategory}
                  onChange={(e) => setTxCategory(e.target.value)}
                  required
                  className="h-10 rounded-lg border border-gray-300 bg-transparent px-3 text-xs dark:border-gray-700 dark:bg-gray-900"
                >
                  <option value="">
                    {locale === "fr" ? "Catégorie..." : "Category..."}
                  </option>
                  {filteredCats.map((c) => (
                    <option key={c.id} value={c.id}>
                      {locale === "fr" ? c.name_fr : c.name_en}
                      {c.requires_receipt ? " *" : ""}
                    </option>
                  ))}
                </select>
                <select
                  value={txMethod}
                  onChange={(e) => setTxMethod(e.target.value)}
                  className="h-10 rounded-lg border border-gray-300 bg-transparent px-3 text-xs dark:border-gray-700 dark:bg-gray-900"
                >
                  <option value="cash">Espèces</option>
                  <option value="bank_transfer">Virement bancaire</option>
                  <option value="mtn_momo">MTN MoMo</option>
                  <option value="orange_money">Orange Money</option>
                  <option value="check">Chèque</option>
                </select>
                <Input
                  type="number"
                  min={1}
                  required
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  placeholder="Montant (XAF)"
                />
                <Input
                  type="date"
                  required
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                />
                <Input
                  required
                  value={txLabel}
                  onChange={(e) => setTxLabel(e.target.value)}
                  placeholder={locale === "fr" ? "Libellé *" : "Description *"}
                />
                <input
                  type="file"
                  onChange={(e) => setTxReceipt(e.target.files?.[0] ?? null)}
                  className="text-xs"
                />
                <Button type="submit" className="gap-1.5 sm:col-span-4 sm:w-fit">
                  <Plus className="h-4 w-4" />
                  {locale === "fr" ? "Enregistrer l'écriture" : "Record entry"}
                </Button>
              </form>
            )}

            <div className="flex flex-wrap gap-3">
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="h-9 rounded-lg border border-gray-200 bg-white px-3 text-xs dark:border-gray-700 dark:bg-gray-900"
              >
                <option value="">{locale === "fr" ? "Tous les types" : "All types"}</option>
                <option value="income">Entrée</option>
                <option value="expense">Sortie</option>
                <option value="transfer_out">Virement sortant</option>
                <option value="transfer_in">Virement entrant</option>
              </select>
              <select
                value={filterAccount}
                onChange={(e) => setFilterAccount(e.target.value)}
                className="h-9 rounded-lg border border-gray-200 bg-white px-3 text-xs dark:border-gray-700 dark:bg-gray-900"
              >
                <option value="">{locale === "fr" ? "Tous les comptes" : "All accounts"}</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="border-b border-gray-100 bg-gray-50/70 text-xs uppercase text-gray-500 dark:border-gray-800 dark:bg-gray-800/40">
                  <tr>
                    <th className="px-4 py-3">{locale === "fr" ? "Date / Réf" : "Date / Ref"}</th>
                    <th className="px-4 py-3">{locale === "fr" ? "Libellé" : "Label"}</th>
                    <th className="px-4 py-3">{locale === "fr" ? "Compte" : "Account"}</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3 text-right">{locale === "fr" ? "Montant" : "Amount"}</th>
                    <th className="px-4 py-3">{locale === "fr" ? "Statut" : "Status"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-4 py-3 text-xs">
                        <div>{tx.transaction_date}</div>
                        <div className="font-mono text-gray-400">
                          {tx.reference}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-gray-900 dark:text-white">
                          {tx.label}
                        </div>
                        <div className="text-xs text-gray-500">
                          {locale === "fr"
                            ? tx.category_name_fr
                            : tx.category_name_en}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">{tx.account_name}</td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            tx.type === "income"
                              ? "success"
                              : tx.type === "expense"
                                ? "error"
                                : "brand"
                          }
                        >
                          {tx.type}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-medium">
                        {fmtXaf(tx.amount_xaf)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              tx.status === "validated" ? "success" : "warning"
                            }
                          >
                            {tx.status}
                          </Badge>
                          {canValidate && tx.status === "pending" && (
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(
                                  `/treasury/transactions/${tx.id}/validate`,
                                  { method: "POST" },
                                );
                                void loadAll();
                              }}
                              className="text-success-600 hover:opacity-80"
                              title="Validate"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "transfer" && (
          <form
            onSubmit={handleTransfer}
            className="max-w-xl space-y-4 rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900"
          >
            <h2 className="flex items-center gap-2 font-semibold text-gray-900 dark:text-white">
              <ArrowLeftRight className="h-4 w-4 text-brand-600" />
              {locale === "fr"
                ? "Virement interne atomique (RG-06)"
                : "Atomic internal transfer (RG-06)"}
            </h2>
            <p className="text-xs text-gray-500">
              {locale === "fr"
                ? "Crée simultanément une sortie et une entrée liées, exclues du CA et des charges (CA-05)."
                : "Atomically creates paired outflow and inflow, excluded from revenue and expenses (CA-05)."}
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <select
                value={trFrom}
                onChange={(e) => setTrFrom(e.target.value)}
                required
                className="h-11 rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
              >
                <option value="">{locale === "fr" ? "Compte source *" : "From *"}</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({fmtXaf(a.current_balance_xaf)})
                  </option>
                ))}
              </select>
              <select
                value={trTo}
                onChange={(e) => setTrTo(e.target.value)}
                required
                className="h-11 rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
              >
                <option value="">
                  {locale === "fr" ? "Compte destination *" : "To *"}
                </option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({fmtXaf(a.current_balance_xaf)})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                type="number"
                min={1}
                required
                value={trAmount}
                onChange={(e) => setTrAmount(e.target.value)}
                placeholder="Montant (XAF)"
              />
              <Input
                type="date"
                required
                value={trDate}
                onChange={(e) => setTrDate(e.target.value)}
              />
            </div>
            <Input
              required
              value={trLabel}
              onChange={(e) => setTrLabel(e.target.value)}
              placeholder="Libellé"
            />
            <Button type="submit" className="gap-2">
              <ArrowLeftRight className="h-4 w-4" />
              {locale === "fr" ? "Exécuter le virement" : "Execute transfer"}
            </Button>
          </form>
        )}

        {tab === "report" && (
          <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="border-b border-gray-100 bg-gray-50/70 text-xs uppercase text-gray-500 dark:border-gray-800 dark:bg-gray-800/40">
                <tr>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-4 py-3">{locale === "fr" ? "Catégorie" : "Category"}</th>
                  <th className="px-4 py-3 text-right">{locale === "fr" ? "Écritures" : "Entries"}</th>
                  <th className="px-5 py-3 text-right">Total (XAF)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {reportRows.map((row, idx) => (
                  <tr key={`${row.category_id}-${row.type}-${idx}`}>
                    <td className="px-5 py-3">
                      <Badge
                        variant={row.type === "income" ? "success" : "error"}
                      >
                        {row.type}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-medium">
                      {locale === "fr" ? row.name_fr : row.name_en}
                    </td>
                    <td className="px-4 py-3 text-right text-xs">
                      {row.count}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs font-semibold">
                      {fmtXaf(row.total_xaf)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
