"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Archive,
  CheckCircle2,
  Download,
  FileBarChart2,
  FileSpreadsheet,
  Plus,
  Search,
  Upload,
  X,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  apiFetch,
  apiUpload,
  type ReportCategory,
  type ReportItem,
  type ReportListResponse,
  type ReportStatus,
} from "@/lib/api";
import { cn } from "@/lib/utils";

type Tab = "uploaded" | "auto";

const CATEGORY_LABELS: Record<ReportCategory, { fr: string; en: string }> = {
  field: { fr: "Terrain", en: "Field" },
  commercial: { fr: "Commercial", en: "Commercial" },
  event: { fr: "Événement", en: "Event" },
  construction: { fr: "Chantier", en: "Construction" },
  financial: { fr: "Financier", en: "Financial" },
  land: { fr: "Foncier", en: "Land" },
  weekly: { fr: "Hebdomadaire", en: "Weekly" },
  monthly: { fr: "Mensuel", en: "Monthly" },
  other: { fr: "Autre", en: "Other" },
};

const STATUS_META: Record<
  ReportStatus,
  { fr: string; en: string; variant: "neutral" | "brand" | "success" | "warning" }
> = {
  draft: { fr: "Brouillon", en: "Draft", variant: "neutral" },
  submitted: { fr: "Soumis", en: "Submitted", variant: "warning" },
  validated: { fr: "Validé", en: "Validated", variant: "success" },
  archived: { fr: "Archivé", en: "Archived", variant: "neutral" },
};

export default function ReportsPage() {
  const locale = useLocale();
  const t = useTranslations();

  const [tab, setTab] = useState<Tab>("uploaded");
  const [data, setData] = useState<ReportListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Upload modal
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ReportCategory>("field");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [summary, setSummary] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (categoryFilter) qs.set("category", categoryFilter);
      if (statusFilter) qs.set("status", statusFilter);
      const res = await apiFetch<ReportListResponse>(
        `/reports${qs.toString() ? `?${qs.toString()}` : ""}`,
      );
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadReports();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadReports]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("title", title.trim());
      fd.append("category", category);
      fd.append("status", "submitted");
      if (periodStart) fd.append("period_start", periodStart);
      if (periodEnd) fd.append("period_end", periodEnd);
      if (summary.trim()) fd.append("summary", summary.trim());
      if (file) fd.append("file", file);

      await apiUpload("/reports", fd);
      setModalOpen(false);
      setTitle("");
      setSummary("");
      setPeriodStart("");
      setPeriodEnd("");
      setFile(null);
      setNotice(locale === "fr" ? "Rapport déposé avec succès." : "Report uploaded successfully.");
      await loadReports();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setSaving(false);
    }
  }

  async function handleValidate(r: ReportItem) {
    setError(null);
    try {
      await apiFetch(`/reports/${r.id}/review`, {
        method: "POST",
        body: JSON.stringify({
          decision: "validated",
          review_comment: locale === "fr" ? "Validé par la Direction." : "Validated by Management.",
        }),
      });
      setNotice(locale === "fr" ? `Rapport ${r.reference} validé.` : `Report ${r.reference} validated.`);
      await loadReports();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    }
  }

  async function handleArchive(r: ReportItem) {
    if (!window.confirm(locale === "fr" ? "Archiver ce rapport ?" : "Archive this report?")) return;
    try {
      await apiFetch(`/reports/${r.id}/archive`, {
        method: "POST",
        body: JSON.stringify({ reason: "Archivé depuis l'interface" }),
      });
      await loadReports();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    }
  }

  async function handleAutoExport(type: "financial" | "occupancy" | "prospects") {
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080/api/v1";
      const token =
        typeof window !== "undefined" ? window.localStorage.getItem("djokhouse_token") : null;
      const res = await fetch(`${apiBase}/reports/auto-export/${type}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Export échoué");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `djokhouse-rapport-${type}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    }
  }

  const rows = data?.data ?? [];

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              {t("reports.title")}
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {t("reports.subtitle")}
            </p>
          </div>
          {tab === "uploaded" && (
            <Button onClick={() => setModalOpen(true)} className="gap-1.5">
              <Plus className="h-4 w-4" />
              {t("reports.newReport")}
            </Button>
          )}
        </div>

        {error && <Alert variant="error">{error}</Alert>}
        {notice && <Alert variant="success">{notice}</Alert>}

        {/* Segmented tabs */}
        <div className="inline-flex rounded-xl border border-gray-200 bg-gray-100 p-1 dark:border-gray-700 dark:bg-gray-800">
          <button
            type="button"
            onClick={() => setTab("uploaded")}
            className={cn(
              "rounded-lg px-4 py-2 text-xs font-semibold transition",
              tab === "uploaded"
                ? "bg-white text-gray-900 shadow-xs dark:bg-gray-900 dark:text-white"
                : "text-gray-600 hover:text-gray-900 dark:text-gray-300",
            )}
          >
            {t("reports.tabUploaded")}
          </button>
          <button
            type="button"
            onClick={() => setTab("auto")}
            className={cn(
              "rounded-lg px-4 py-2 text-xs font-semibold transition",
              tab === "auto"
                ? "bg-white text-gray-900 shadow-xs dark:bg-gray-900 dark:text-white"
                : "text-gray-600 hover:text-gray-900 dark:text-gray-300",
            )}
          >
            {t("reports.tabAuto")}
          </button>
        </div>

        {tab === "uploaded" ? (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                <p className="text-xs uppercase text-gray-500">{locale === "fr" ? "Total rapports" : "Total reports"}</p>
                <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">{data?.stats.total ?? 0}</p>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                <p className="text-xs uppercase text-gray-500">{locale === "fr" ? "En attente validation" : "Pending review"}</p>
                <p className="mt-1 text-2xl font-bold text-warning-600">{data?.stats.submitted ?? 0}</p>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                <p className="text-xs uppercase text-gray-500">{locale === "fr" ? "Validés" : "Validated"}</p>
                <p className="mt-1 text-2xl font-bold text-success-600">{data?.stats.validated ?? 0}</p>
              </div>
            </div>

            <div className="grid gap-3 rounded-2xl border border-gray-100 bg-white p-4 sm:grid-cols-3 dark:border-gray-800 dark:bg-gray-900">
              <div className="relative">
                <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-gray-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={locale === "fr" ? "Rechercher réf, titre..." : "Search ref, title..."}
                  className="pl-9"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              >
                <option value="">{locale === "fr" ? "Toutes catégories" : "All categories"}</option>
                {(Object.keys(CATEGORY_LABELS) as ReportCategory[]).map((c) => (
                  <option key={c} value={c}>
                    {locale === "fr" ? CATEGORY_LABELS[c].fr : CATEGORY_LABELS[c].en}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              >
                <option value="">{locale === "fr" ? "Tous statuts" : "All statuses"}</option>
                {(Object.keys(STATUS_META) as ReportStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {locale === "fr" ? STATUS_META[s].fr : STATUS_META[s].en}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead className="border-b border-gray-100 bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:bg-gray-800/50">
                    <tr>
                      <th className="px-4 py-3">{locale === "fr" ? "Rapport" : "Report"}</th>
                      <th className="px-4 py-3">{locale === "fr" ? "Catégorie" : "Category"}</th>
                      <th className="px-4 py-3">{locale === "fr" ? "Auteur" : "Author"}</th>
                      <th className="px-4 py-3">{locale === "fr" ? "Statut" : "Status"}</th>
                      <th className="px-4 py-3 text-right">{locale === "fr" ? "Actions" : "Actions"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {loading ? (
                      <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">{t("common.loading")}</td></tr>
                    ) : rows.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-gray-500">
                          <FileBarChart2 className="mx-auto mb-2 h-8 w-8 text-gray-300" />
                          {locale === "fr" ? "Aucun rapport déposé." : "No reports uploaded."}
                        </td>
                      </tr>
                    ) : (
                      rows.map((r) => (
                        <tr key={r.id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-gray-900 dark:text-white">{r.title}</div>
                            <div className="text-xs text-gray-500">
                              {r.reference}
                              {r.file_name ? ` · ${r.file_name}` : ""}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-gray-600 dark:text-gray-300">
                            {locale === "fr" ? CATEGORY_LABELS[r.category].fr : CATEGORY_LABELS[r.category].en}
                          </td>
                          <td className="px-4 py-3 text-xs text-gray-600 dark:text-gray-300">
                            {r.author?.name ?? "—"}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={STATUS_META[r.status].variant}>
                              {locale === "fr" ? STATUS_META[r.status].fr : STATUS_META[r.status].en}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {r.download_url && (
                                <a
                                  href={r.download_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  {locale === "fr" ? "Fichier" : "File"}
                                </a>
                              )}
                              {r.status !== "validated" && (
                                <Button size="sm" variant="outline" onClick={() => void handleValidate(r)} className="gap-1 text-success-700">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  {locale === "fr" ? "Valider" : "Validate"}
                                </Button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleArchive(r)}
                                className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-error-600 dark:hover:bg-gray-800"
                              >
                                <Archive className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : (
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              {
                key: "financial" as const,
                title: locale === "fr" ? "Bilan financier & trésorerie" : "Financial & treasury report",
                desc: locale === "fr" ? "Export CSV de toutes les écritures validées et en attente en FCFA." : "CSV export of all validated and pending transactions in XAF.",
              },
              {
                key: "occupancy" as const,
                title: locale === "fr" ? "Occupation du patrimoine" : "Portfolio occupancy",
                desc: locale === "fr" ? "Liste complète des biens, statuts, loyers, prix et titres fonciers." : "Full list of properties, statuses, rents, prices and land titles.",
              },
              {
                key: "prospects" as const,
                title: locale === "fr" ? "Pipeline prospects & ventes" : "Prospects & sales pipeline",
                desc: locale === "fr" ? "Origines, budgets estimés, statuts et conversions commerciales." : "Sources, estimated budgets, statuses and conversions.",
              },
            ].map((card) => (
              <div
                key={card.key}
                className="flex flex-col justify-between rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900"
              >
                <div>
                  <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                    <FileSpreadsheet className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-white">{card.title}</h3>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{card.desc}</p>
                </div>
                <Button onClick={() => void handleAutoExport(card.key)} variant="outline" className="mt-4 w-full gap-1.5">
                  <Download className="h-4 w-4" />
                  {locale === "fr" ? "Télécharger CSV" : "Download CSV"}
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Upload Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl dark:bg-gray-900">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">{t("reports.newReport")}</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium uppercase text-gray-500">{locale === "fr" ? "Titre *" : "Title *"}</label>
                <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">{locale === "fr" ? "Catégorie" : "Category"}</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value as ReportCategory)} className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white">
                    {(Object.keys(CATEGORY_LABELS) as ReportCategory[]).map((c) => (
                      <option key={c} value={c}>{locale === "fr" ? CATEGORY_LABELS[c].fr : CATEGORY_LABELS[c].en}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">{locale === "fr" ? "Fichier joint" : "Attachment"}</label>
                  <label className="flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-gray-300 px-3 text-xs text-gray-600 hover:border-brand-500 dark:border-gray-700 dark:text-gray-300">
                    <Upload className="h-4 w-4 shrink-0" />
                    <span className="truncate">{file ? file.name : locale === "fr" ? "PDF, DOCX, XLSX, image..." : "PDF, DOCX, XLSX, image..."}</span>
                    <input type="file" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                  </label>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">{locale === "fr" ? "Début période" : "Period start"}</label>
                  <Input type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase text-gray-500">{locale === "fr" ? "Fin période" : "Period end"}</label>
                  <Input type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium uppercase text-gray-500">{locale === "fr" ? "Synthèse" : "Summary"}</label>
                <textarea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} className="w-full rounded-lg border border-gray-300 bg-white p-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>{locale === "fr" ? "Annuler" : "Cancel"}</Button>
                <Button type="submit" isLoading={saving}>{locale === "fr" ? "Déposer" : "Upload"}</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
