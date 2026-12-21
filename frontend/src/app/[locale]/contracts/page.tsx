"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { FileDown, FileSignature, Plus, Search, ShieldCheck, Trash2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  apiFetch,
  type ContractItem,
  type ContractListResponse,
} from "@/lib/api";
import {
  CONTRACT_STATUSES,
  CONTRACT_TYPES,
  ContractCreateModal,
  ContractStatusBadge,
  formatXaf,
} from "@/components/contracts/contract-helpers";

export default function ContractsPage() {
  const t = useTranslations("contracts");
  const locale = useLocale();
  const router = useRouter();
  const { hasPermission } = useAuth();

  const canCreate =
    hasPermission("contracts.create") ||
    hasPermission("contracts.create_draft");
  const canArchive = hasPermission("contracts.archive");

  const [contracts, setContracts] = useState<ContractItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [archived, setArchived] = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  const loadContracts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (typeFilter) params.set("type", typeFilter);
      if (statusFilter) params.set("status", statusFilter);
      if (archived) params.set("archived", "1");
      const res = await apiFetch<ContractListResponse>(
        `/contracts?${params.toString()}`,
      );
      setContracts(res.data);
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, statusFilter, archived]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadContracts();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadContracts]);

  async function handleArchiveContract(c: ContractItem) {
    const reason = window.prompt(
      locale === "fr"
        ? `Motif de suppression du contrat ${c.reference} :`
        : `Reason for deleting contract ${c.reference}:`,
      locale === "fr" ? "Suppression par l'administrateur" : "Deleted by administrator",
    );
    if (!reason || reason.trim().length < 3) return;
    setNotice(null);
    const res = await apiFetch<{ message: string; commission_reversed_xaf?: number }>(
      `/contracts/${c.id}/archive`,
      {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      },
    );
    if (res.commission_reversed_xaf && res.commission_reversed_xaf > 0) {
      setNotice(
        locale === "fr"
          ? `Contrat supprimé et commission de ${formatXaf(res.commission_reversed_xaf)} retirée de la caisse.`
          : `Contract deleted and ${formatXaf(res.commission_reversed_xaf)} commission removed from cash.`,
      );
    }
    void loadContracts();
  }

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
          {canCreate && (
            <Button onClick={() => setShowCreate(true)} className="gap-2">
              <Plus className="h-4 w-4" />
              {t("newContract")}
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("searchPlaceholder")}
              className="pl-9"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-11 rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
          >
            <option value="">{t("allTypes")}</option>
            {CONTRACT_TYPES.map((tp) => (
              <option key={tp} value={tp}>
                {t(`types.${tp}`)}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-11 rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
          >
            <option value="">{t("allStatuses")}</option>
            {CONTRACT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {t(`statuses.${st}`)}
              </option>
            ))}
          </select>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
            <input
              type="checkbox"
              checked={archived}
              onChange={(e) => setArchived(e.target.checked)}
              className="rounded border-gray-300 text-brand-600"
            />
            {locale === "fr" ? "Archivés" : "Archived"}
          </label>
        </div>

        {notice && <Alert variant="success">{notice}</Alert>}

        {loading ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900">
            {locale === "fr" ? "Chargement..." : "Loading..."}
          </div>
        ) : contracts.length === 0 ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-12 text-center dark:border-gray-800 dark:bg-gray-900">
            <FileSignature className="mx-auto mb-3 h-10 w-10 text-gray-300 dark:text-gray-600" />
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {t("empty")}
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-100 bg-gray-50/70 text-xs font-medium uppercase tracking-wider text-gray-500 dark:border-gray-800 dark:bg-gray-800/40">
                  <tr>
                    <th className="px-5 py-3.5">
                      {locale === "fr" ? "Contrat" : "Contract"}
                    </th>
                    <th className="px-4 py-3.5">
                      {locale === "fr" ? "Client / Bien" : "Client / Property"}
                    </th>
                    <th className="px-4 py-3.5">
                      {locale === "fr" ? "Période" : "Term"}
                    </th>
                    <th className="px-4 py-3.5">
                      {locale === "fr" ? "Statut" : "Status"}
                    </th>
                    <th className="px-4 py-3.5 text-right">
                      {locale === "fr" ? "Montant" : "Amount"}
                    </th>
                    <th className="px-5 py-3.5 text-right">
                      {locale === "fr" ? "Actions" : "Actions"}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {contracts.map((c) => (
                    <tr
                      key={c.id}
                      className="transition-colors hover:bg-gray-50/60 dark:hover:bg-gray-800/40"
                    >
                      <td className="px-5 py-4">
                        <Link
                          href={`/${locale}/contracts/${c.id}`}
                          className="font-medium text-gray-900 hover:text-brand-600 dark:text-white dark:hover:text-brand-300"
                        >
                          {c.title}
                        </Link>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-gray-500">
                          <span className="font-mono">{c.reference}</span>
                          <span>• {c.locale.toUpperCase()}</span>
                          <span>• {t(`types.${c.type}`)}</span>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-xs text-gray-600 dark:text-gray-300">
                        <div>{c.client_name ?? "—"}</div>
                        <div className="text-gray-400">
                          {c.property_name ?? "—"}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-xs text-gray-600 dark:text-gray-300">
                        {c.start_date ?? "—"} → {c.end_date ?? "—"}
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-1.5">
                          <ContractStatusBadge
                            status={c.status}
                            label={t(`statuses.${c.status}`)}
                          />
                          {c.is_stamped && (
                            <span
                              title={
                                locale === "fr"
                                  ? "Cacheté DG"
                                  : "Stamped by GM"
                              }
                            >
                              <ShieldCheck className="h-4 w-4 text-success-600" />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-right font-mono text-xs font-medium text-gray-900 dark:text-white">
                        {formatXaf(
                          c.rent_amount_xaf > 0
                            ? c.rent_amount_xaf
                            : c.total_amount_xaf,
                        )}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {c.pdf_url && (
                            <a
                              href={c.pdf_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-medium text-brand-600 hover:bg-brand-50 dark:border-gray-700 dark:text-brand-300"
                            >
                              <FileDown className="h-3.5 w-3.5" />
                              PDF
                            </a>
                          )}
                          {canArchive && !c.deleted_at && (
                            <button
                              type="button"
                              onClick={() => void handleArchiveContract(c)}
                              title={locale === "fr" ? "Supprimer" : "Delete"}
                              className="inline-flex items-center justify-center rounded-lg border border-gray-200 p-1.5 text-error-600 hover:bg-error-50 dark:border-gray-700 dark:hover:bg-error-500/15"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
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
      </div>

      <ContractCreateModal
        open={showCreate}
        locale={locale}
        onClose={() => setShowCreate(false)}
        onCreated={(created) => {
          setShowCreate(false);
          router.push(`/${locale}/contracts/${created.id}`);
        }}
      />
    </AppShell>
  );
}
