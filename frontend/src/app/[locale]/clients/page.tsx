"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AlertTriangle,
  Building2,
  Download,
  Plus,
  Search,
  Trash2,
  UserRound,
  Users,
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
  ApiError,
  type ClientListResponse,
} from "@/lib/api";
import {
  CLIENT_CATEGORIES,
  ClientFormModal,
} from "@/components/clients/client-helpers";

export default function ClientsPage() {
  const t = useTranslations("clients");
  const locale = useLocale();
  const { hasPermission } = useAuth();
  const canCreate = hasPermission("clients.create");
  const canArchive = hasPermission("clients.archive");

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [list, setList] = useState<ClientListResponse | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const loadClients = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ per_page: "50" });
    if (search.trim()) params.set("search", search.trim());
    if (categoryFilter) params.set("category", categoryFilter);
    if (typeFilter === "company") params.set("is_company", "1");
    if (typeFilter === "individual") params.set("is_company", "0");

    try {
      const data = await apiFetch<ClientListResponse>(`/clients?${params.toString()}`);
      setList(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur de chargement.");
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, typeFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadClients();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadClients]);

  const items = list?.data ?? [];
  const stats = list?.stats ?? {
    total: 0,
    individuals: 0,
    companies: 0,
    expiring_docs: 0,
  };

  const exportUrl = `${API_EXPORT_BASE}/clients/export?${new URLSearchParams({
    ...(categoryFilter ? { category: categoryFilter } : {}),
    ...(typeFilter === "company" ? { is_company: "1" } : {}),
    ...(typeFilter === "individual" ? { is_company: "0" } : {}),
  }).toString()}`;

  async function handleArchiveClient(id: number, label: string) {
    const reason = window.prompt(
      locale === "fr"
        ? `Motif de suppression du tiers ${label} :`
        : `Reason for deleting party ${label}:`,
      locale === "fr" ? "Suppression par l'administrateur" : "Deleted by administrator",
    );
    if (!reason || reason.trim().length < 3) return;
    try {
      await apiFetch(`/clients/${id}/archive`, {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      void loadClients();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la suppression.");
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              {t("title")}
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {t("subtitle")}
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <a
              href={exportUrl}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
            >
              <Download className="h-4 w-4" />
              {t("exportCsv")}
            </a>
            {canCreate && (
              <Button onClick={() => setModalOpen(true)} className="gap-2">
                <Plus className="h-4 w-4" />
                {t("newClient")}
              </Button>
            )}
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: t("statsTotal"),
              value: stats.total,
              icon: Users,
              tone: "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300",
            },
            {
              label: t("statsIndividuals"),
              value: stats.individuals,
              icon: UserRound,
              tone: "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500",
            },
            {
              label: t("statsCompanies"),
              value: stats.companies,
              icon: Building2,
              tone: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200",
            },
            {
              label: t("statsExpiring"),
              value: stats.expiring_docs,
              icon: AlertTriangle,
              tone: "bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-warning-500",
            },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div
                key={kpi.label}
                className="flex items-center justify-between rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
              >
                <div>
                  <p className="text-sm text-gray-500 dark:text-gray-400">{kpi.label}</p>
                  <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">
                    {kpi.value}
                  </p>
                </div>
                <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${kpi.tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            );
          })}
        </div>

        {/* Filters */}
        <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
          <div className="grid gap-3 md:grid-cols-[1fr_200px_200px]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("searchPlaceholder")}
                className="pl-10"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-11 rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
            >
              <option value="">{t("allCategories")}</option>
              {CLIENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {t(`categories.${cat}`)}
                </option>
              ))}
            </select>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="h-11 rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
            >
              <option value="">{t("allTypes")}</option>
              <option value="individual">{t("individual")}</option>
              <option value="company">{t("company")}</option>
            </select>
          </div>
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        {/* Table */}
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-100 bg-gray-50/70 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:border-gray-800 dark:bg-gray-950/50">
                <tr>
                  <th className="px-5 py-3.5">{locale === "fr" ? "Référence" : "Ref"}</th>
                  <th className="px-5 py-3.5">{locale === "fr" ? "Nom / Raison sociale" : "Name"}</th>
                  <th className="px-5 py-3.5">{locale === "fr" ? "Type" : "Type"}</th>
                  <th className="px-5 py-3.5">{locale === "fr" ? "Catégories" : "Categories"}</th>
                  <th className="px-5 py-3.5">{locale === "fr" ? "Contact" : "Contact"}</th>
                  <th className="px-5 py-3.5">{locale === "fr" ? "Ville" : "City"}</th>
                  {canArchive && (
                    <th className="px-5 py-3.5 text-right">
                      {locale === "fr" ? "Actions" : "Actions"}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {loading ? (
                  <tr>
                    <td colSpan={canArchive ? 7 : 6} className="px-5 py-10 text-center text-gray-400">
                      {locale === "fr" ? "Chargement..." : "Loading..."}
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={canArchive ? 7 : 6} className="px-5 py-10 text-center text-gray-400">
                      {t("empty")}
                    </td>
                  </tr>
                ) : (
                  items.map((c) => (
                    <tr
                      key={c.id}
                      className="transition hover:bg-gray-50/70 dark:hover:bg-gray-800/40"
                    >
                      <td className="px-5 py-3.5 font-mono text-xs font-medium text-brand-700 dark:text-brand-300">
                        <Link href={`/${locale}/clients/${c.id}`} className="hover:underline">
                          {c.reference}
                        </Link>
                      </td>
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/${locale}/clients/${c.id}`}
                          className="font-semibold text-gray-900 hover:text-brand-600 dark:text-white dark:hover:text-brand-300"
                        >
                          {c.display_name}
                        </Link>
                        {c.is_company && c.rccm && (
                          <p className="text-xs text-gray-400">RCCM: {c.rccm}</p>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-gray-600 dark:text-gray-300">
                        {c.is_company ? t("company") : t("individual")}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap gap-1">
                          {c.categories.map((cat) => (
                            <Badge key={cat} variant="brand">
                              {t(`categories.${cat}`)}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-gray-600 dark:text-gray-300">
                        <p>{c.phone ?? "—"}</p>
                        <p className="text-gray-400">{c.email ?? ""}</p>
                      </td>
                      <td className="px-5 py-3.5 text-gray-600 dark:text-gray-300">
                        {c.city ?? "—"}
                      </td>
                      {canArchive && (
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => void handleArchiveClient(c.id, c.display_name)}
                            title={locale === "fr" ? "Supprimer" : "Delete"}
                            className="inline-flex items-center justify-center rounded-lg border border-gray-200 p-1.5 text-error-600 hover:bg-error-50 dark:border-gray-700 dark:hover:bg-error-500/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <ClientFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={() => void loadClients()}
        locale={locale}
      />
    </AppShell>
  );
}
