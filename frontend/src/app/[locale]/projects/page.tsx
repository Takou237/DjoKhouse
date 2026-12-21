"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  FolderKanban,
  LayoutGrid,
  List,
  MapPin,
  Plus,
  Search,
  Trash2,
  UserRound,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  apiFetch,
  type ProjectListResponse,
  type ProjectStatus,
  type ProjectSummaryItem,
  type ProjectType,
} from "@/lib/api";
import {
  formatXaf,
  PROJECT_STATUSES,
  PROJECT_TYPES,
  ProjectFormModal,
  ProjectStatusBadge,
} from "@/components/projects/project-helpers";
import { cn } from "@/lib/utils";

export default function ProjectsPage() {
  const t = useTranslations("projects");
  const locale = useLocale();
  const { hasPermission } = useAuth();

  const canCreate =
    hasPermission("projects.create") ||
    hasPermission("projects.create_assigned");
  const canArchive = hasPermission("projects.archive");

  const [projects, setProjects] = useState<ProjectSummaryItem[]>([]);
  const [counts, setCounts] = useState<Record<ProjectStatus, number>>({
    draft: 0,
    studying: 0,
    approved: 0,
    in_progress: 0,
    on_hold: 0,
    completed: 0,
    cancelled: 0,
  });
  const [managers, setManagers] = useState<Array<{ id: number; name: string }>>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [archived, setArchived] = useState(false);
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [showModal, setShowModal] = useState(false);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (typeFilter) params.set("type", typeFilter);
      if (statusFilter) params.set("status", statusFilter);
      if (archived) params.set("archived", "1");
      const res = await apiFetch<ProjectListResponse>(
        `/projects?${params.toString()}`,
      );
      setProjects(res.data);
      setCounts(res.counts_by_status);
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, statusFilter, archived]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadProjects();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadProjects]);

  useEffect(() => {
    if (!hasPermission("users.view")) return;
    apiFetch<{ data: Array<{ id: number; name: string }> }>(
      "/users?per_page=100",
    )
      .then((res) => setManagers(res.data ?? []))
      .catch(() => setManagers([]));
  }, [hasPermission]);

  const totalCount = Object.values(counts).reduce((a, b) => a + b, 0);

  async function handleArchiveProject(p: ProjectSummaryItem) {
    const reason = window.prompt(
      locale === "fr"
        ? `Motif de suppression du projet ${p.reference} :`
        : `Reason for deleting project ${p.reference}:`,
      locale === "fr" ? "Suppression par l'administrateur" : "Deleted by administrator",
    );
    if (!reason || reason.trim().length < 3) return;
    await apiFetch(`/projects/${p.id}/archive`, {
      method: "POST",
      body: JSON.stringify({ reason: reason.trim() }),
    });
    void loadProjects();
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
            <Button onClick={() => setShowModal(true)} className="gap-2">
              <Plus className="h-4 w-4" />
              {t("newProject")}
            </Button>
          )}
        </div>

        {/* Compteurs par statut (style PEKEGNO pill filter bar) */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setStatusFilter("")}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
              statusFilter === ""
                ? "border-brand-600 bg-brand-600 text-white"
                : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800",
            )}
          >
            {locale === "fr" ? "Tous" : "All"}
            <span className="rounded-full bg-black/10 px-1.5 py-0.5 text-[11px] dark:bg-white/10">
              {totalCount}
            </span>
          </button>
          {PROJECT_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(statusFilter === st ? "" : st)}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                statusFilter === st
                  ? "border-brand-600 bg-brand-600 text-white"
                  : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800",
              )}
            >
              {t(`statuses.${st}`)}
              <span className="rounded-full bg-black/10 px-1.5 py-0.5 text-[11px] dark:bg-white/10">
                {counts[st] ?? 0}
              </span>
            </button>
          ))}
        </div>

        {/* Barre de filtres */}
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
            className="h-11 rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
          >
            <option value="">{t("allTypes")}</option>
            {PROJECT_TYPES.map((tp: ProjectType) => (
              <option key={tp} value={tp}>
                {t(`types.${tp}`)}
              </option>
            ))}
          </select>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
            <input
              type="checkbox"
              checked={archived}
              onChange={(e) => setArchived(e.target.checked)}
              className="rounded border-gray-300 text-brand-600 focus:ring-brand-500"
            />
            {locale === "fr" ? "Archivés" : "Archived"}
          </label>
          <div className="ml-auto flex items-center gap-1 rounded-lg bg-gray-100 p-1 dark:bg-gray-800">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={cn(
                "rounded-md p-1.5",
                viewMode === "table"
                  ? "bg-white text-brand-600 shadow-xs dark:bg-gray-900 dark:text-brand-300"
                  : "text-gray-500",
              )}
              aria-label="Table view"
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={cn(
                "rounded-md p-1.5",
                viewMode === "grid"
                  ? "bg-white text-brand-600 shadow-xs dark:bg-gray-900 dark:text-brand-300"
                  : "text-gray-500",
              )}
              aria-label="Grid view"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Contenu */}
        {loading ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400">
            {locale === "fr" ? "Chargement..." : "Loading..."}
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-12 text-center dark:border-gray-800 dark:bg-gray-900">
            <FolderKanban className="mx-auto mb-3 h-10 w-10 text-gray-300 dark:text-gray-600" />
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {t("empty")}
            </p>
          </div>
        ) : viewMode === "table" ? (
          <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-100 bg-gray-50/70 text-xs font-medium uppercase tracking-wider text-gray-500 dark:border-gray-800 dark:bg-gray-800/40 dark:text-gray-400">
                  <tr>
                    <th className="px-5 py-3.5">
                      {locale === "fr" ? "Projet" : "Project"}
                    </th>
                    <th className="px-4 py-3.5">
                      {locale === "fr" ? "Type" : "Type"}
                    </th>
                    <th className="px-4 py-3.5">
                      {locale === "fr" ? "Chef de projet" : "Manager"}
                    </th>
                    <th className="px-4 py-3.5">
                      {locale === "fr" ? "Statut" : "Status"}
                    </th>
                    <th className="px-4 py-3.5">
                      {locale === "fr" ? "Avancement" : "Progress"}
                    </th>
                    <th className="px-5 py-3.5 text-right">
                      {locale === "fr" ? "Budget prévu" : "Planned budget"}
                    </th>
                    {canArchive && (
                      <th className="px-4 py-3.5 text-right">
                        {locale === "fr" ? "Actions" : "Actions"}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {projects.map((p) => (
                    <tr
                      key={p.id}
                      className="transition-colors hover:bg-gray-50/60 dark:hover:bg-gray-800/40"
                    >
                      <td className="px-5 py-4">
                        <Link
                          href={`/${locale}/projects/${p.id}`}
                          className="font-medium text-gray-900 hover:text-brand-600 dark:text-white dark:hover:text-brand-300"
                        >
                          {p.title}
                        </Link>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                          <span className="font-mono">{p.reference}</span>
                          {p.city && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {p.city}
                              {p.district ? `, ${p.district}` : ""}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-xs text-gray-600 dark:text-gray-300">
                        {t(`types.${p.type}`)}
                      </td>
                      <td className="px-4 py-4 text-xs text-gray-600 dark:text-gray-300">
                        {p.manager?.name ?? "—"}
                      </td>
                      <td className="px-4 py-4">
                        <ProjectStatusBadge
                          status={p.status}
                          label={t(`statuses.${p.status}`)}
                        />
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-20 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                            <div
                              className="h-full rounded-full bg-brand-600"
                              style={{ width: `${p.progress_percent}%` }}
                            />
                          </div>
                          <span className="text-xs font-medium text-gray-600 dark:text-gray-300">
                            {p.progress_percent}%
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-right font-mono text-xs font-medium text-gray-900 dark:text-white">
                        {formatXaf(p.budget_planned_xaf)}
                      </td>
                      {canArchive && (
                        <td className="px-4 py-4 text-right">
                          <button
                            type="button"
                            onClick={() => void handleArchiveProject(p)}
                            title={locale === "fr" ? "Supprimer" : "Delete"}
                            className="inline-flex items-center justify-center rounded-lg border border-gray-200 p-1.5 text-error-600 hover:bg-error-50 dark:border-gray-700 dark:hover:bg-error-500/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <Link
                key={p.id}
                href={`/${locale}/projects/${p.id}`}
                className="group rounded-2xl border border-gray-100 bg-white p-5 transition-all hover:border-brand-200 hover:shadow-sm dark:border-gray-800 dark:bg-gray-900 dark:hover:border-brand-700"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-xs text-gray-500 dark:text-gray-400">
                    {p.reference}
                  </span>
                  <ProjectStatusBadge
                    status={p.status}
                    label={t(`statuses.${p.status}`)}
                  />
                </div>
                <h3 className="mt-2 font-semibold text-gray-900 group-hover:text-brand-600 dark:text-white dark:group-hover:text-brand-300">
                  {p.title}
                </h3>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  {t(`types.${p.type}`)}
                </p>
                <div className="mt-4 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
                  <span className="inline-flex items-center gap-1">
                    <UserRound className="h-3.5 w-3.5" />
                    {p.manager?.name ?? "—"}
                  </span>
                  <span>{p.progress_percent}%</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                  <div
                    className="h-full rounded-full bg-brand-600"
                    style={{ width: `${p.progress_percent}%` }}
                  />
                </div>
                <div className="mt-4 border-t border-gray-100 pt-3 text-right font-mono text-xs font-semibold text-gray-900 dark:border-gray-800 dark:text-white">
                  {formatXaf(p.budget_planned_xaf)}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      <ProjectFormModal
        open={showModal}
        locale={locale}
        managers={managers}
        onClose={() => setShowModal(false)}
        onSaved={() => {
          setShowModal(false);
          void loadProjects();
        }}
      />
    </AppShell>
  );
}
