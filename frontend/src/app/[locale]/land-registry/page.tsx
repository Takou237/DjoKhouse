"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useLocale } from "next-intl";
import {
  Archive,
  CheckCircle2,
  Landmark,
  Map as MapIcon,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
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
  type LandDevelopmentStage,
  type LandDossierItem,
  type LandLegalStatus,
  type LandNotaryStep,
  type PropertyItem,
} from "@/lib/api";
import { formatXaf } from "@/lib/utils";

const LEGAL_STATUS_LABELS: Record<LandLegalStatus, { fr: string; en: string }> = {
  tf_established: { fr: "TF établi", en: "Title established" },
  subdivision_in_progress: { fr: "Morcellement en cours", en: "Subdivision in progress" },
  registration_in_progress: { fr: "Immatriculation en cours", en: "Registration in progress" },
  abandonment_cert: { fr: "Attestation d'abandon", en: "Abandonment cert." },
  sale_convention: { fr: "Convention de vente", en: "Sale convention" },
};

const STAGE_LABELS: Record<LandDevelopmentStage, { fr: string; en: string }> = {
  acquisition: { fr: "Acquisition", en: "Acquisition" },
  subdivision_study: { fr: "Études / Morcellement", en: "Studies / Subdivision" },
  demarcation_vrd: { fr: "Bornage & VRD", en: "Demarcation & VRD" },
  marketing: { fr: "Commercialisation", en: "Marketing" },
  notarial_closing: { fr: "Acte notarié", en: "Notarial closing" },
  delivered: { fr: "TF livré", en: "Title delivered" },
};

const NOTARY_STEP_LABELS: Record<LandNotaryStep, { fr: string; en: string }> = {
  technical_file: { fr: "Dossier technique", en: "Technical file" },
  urbanism_cert: { fr: "Certificat d'urbanisme", en: "Urbanism cert." },
  sale_deed: { fr: "Acte de vente", en: "Sale deed" },
  dgi_registration: { fr: "Enregistrement DGI", en: "DGI registration" },
  mutation_tf: { fr: "Mutation / Morcellement TF", en: "Title mutation" },
  title_withdrawn: { fr: "Titre définitif retiré", en: "Final title withdrawn" },
};

interface DossierFormState {
  property_id: string;
  title: string;
  land_title_number: string;
  lot_number: string;
  conservation_office: string;
  area_sqm: string;
  legal_status: LandLegalStatus;
  development_stage: LandDevelopmentStage;
  notary_name: string;
  notary_phone: string;
  notary_step: LandNotaryStep;
  encumbrances: string;
  acquisition_price_xaf: string;
  notes: string;
}

const EMPTY_FORM: DossierFormState = {
  property_id: "",
  title: "",
  land_title_number: "",
  lot_number: "",
  conservation_office: "",
  area_sqm: "",
  legal_status: "tf_established",
  development_stage: "acquisition",
  notary_name: "",
  notary_phone: "",
  notary_step: "technical_file",
  encumbrances: "",
  acquisition_price_xaf: "",
  notes: "",
};

export default function LandRegistryPage() {
  const locale = useLocale() === "en" ? "en" : "fr";
  const { hasPermission } = useAuth();
  const canCreate =
    hasPermission("land_registry.create") || hasPermission("properties.create");
  const canUpdate =
    hasPermission("land_registry.update") || hasPermission("properties.update");
  const canArchive = hasPermission("properties.archive");

  const [dossiers, setDossiers] = useState<LandDossierItem[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    tf_established: 0,
    in_development: 0,
    total_area_sqm: 0,
  });
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [legalFilter, setLegalFilter] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [withArchived, setWithArchived] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<LandDossierItem | null>(null);
  const [form, setForm] = useState<DossierFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  async function loadDossiers() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (legalFilter) qs.set("legal_status", legalFilter);
      if (stageFilter) qs.set("development_stage", stageFilter);
      if (withArchived) qs.set("with_archived", "1");

      const res = await apiFetch<{
        data: LandDossierItem[];
        summary: {
          total: number;
          tf_established: number;
          in_development: number;
          total_area_sqm: number;
        };
      }>(`/land-dossiers?${qs.toString()}`);

      setDossiers(res.data);
      setSummary(res.summary);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : locale === "fr"
            ? "Impossible de charger les dossiers fonciers."
            : "Failed to load land dossiers.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDossiers();
    }, 150);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, legalFilter, stageFilter, withArchived]);

  useEffect(() => {
    apiFetch<{ data?: PropertyItem[] } | PropertyItem[]>("/properties?per_page=100")
      .then((res) => {
        setProperties(Array.isArray(res) ? res : (res.data ?? []));
      })
      .catch(() => {
        // non-blocking
      });
  }, []);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setError(null);
    setModalOpen(true);
  }

  function openEdit(d: LandDossierItem) {
    setEditing(d);
    setForm({
      property_id: d.property_id ? String(d.property_id) : "",
      title: d.title,
      land_title_number: d.land_title_number ?? "",
      lot_number: d.lot_number ?? "",
      conservation_office: d.conservation_office ?? "",
      area_sqm: d.area_sqm !== null ? String(d.area_sqm) : "",
      legal_status: d.legal_status,
      development_stage: d.development_stage,
      notary_name: d.notary_name ?? "",
      notary_phone: d.notary_phone ?? "",
      notary_step: d.notary_step,
      encumbrances: d.encumbrances ?? "",
      acquisition_price_xaf: d.acquisition_price_xaf ? String(d.acquisition_price_xaf) : "",
      notes: d.notes ?? "",
    });
    setError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);

    const payload = {
      property_id: form.property_id ? Number(form.property_id) : null,
      title: form.title.trim(),
      land_title_number: form.land_title_number.trim() || null,
      lot_number: form.lot_number.trim() || null,
      conservation_office: form.conservation_office.trim() || null,
      area_sqm: form.area_sqm ? Number(form.area_sqm) : null,
      legal_status: form.legal_status,
      development_stage: form.development_stage,
      notary_name: form.notary_name.trim() || null,
      notary_phone: form.notary_phone.trim() || null,
      notary_step: form.notary_step,
      encumbrances: form.encumbrances.trim() || null,
      acquisition_price_xaf: form.acquisition_price_xaf ? Number(form.acquisition_price_xaf) : 0,
      notes: form.notes.trim() || null,
    };

    try {
      if (editing) {
        await apiFetch(`/land-dossiers/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setNotice(locale === "fr" ? "Dossier foncier mis à jour." : "Land dossier updated.");
      } else {
        await apiFetch("/land-dossiers", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setNotice(locale === "fr" ? "Dossier foncier créé." : "Land dossier created.");
      }
      setModalOpen(false);
      await loadDossiers();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Error");
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive(d: LandDossierItem) {
    const reason = window.prompt(
      locale === "fr"
        ? `Motif d'archivage du dossier ${d.reference} :`
        : `Reason for archiving dossier ${d.reference}:`,
      locale === "fr" ? "Clôture du dossier" : "Dossier closed",
    );
    if (!reason || reason.trim().length < 3) return;
    await apiFetch(`/land-dossiers/${d.id}/archive`, {
      method: "POST",
      body: JSON.stringify({ reason: reason.trim() }),
    });
    await loadDossiers();
  }

  async function handleRestore(d: LandDossierItem) {
    await apiFetch(`/land-dossiers/${d.id}/restore`, { method: "POST" });
    await loadDossiers();
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              {locale === "fr" ? "Foncier & Lotissements" : "Land Registry & Subdivisions"}
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {locale === "fr"
                ? "Titres fonciers, bornage, VRD, dossiers notariaux et mutations (modèle Odoo Real Estate)."
                : "Land titles, demarcation, VRD, notarial files and title mutations."}
            </p>
          </div>
          {canCreate && (
            <Button onClick={openCreate} className="gap-2">
              <Plus className="h-4 w-4" />
              {locale === "fr" ? "Nouveau dossier foncier" : "New land dossier"}
            </Button>
          )}
        </div>

        {/* KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: locale === "fr" ? "Dossiers actifs" : "Active dossiers",
              value: summary.total,
              icon: Landmark,
              tone: "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300",
            },
            {
              label: locale === "fr" ? "TF établis" : "Titles established",
              value: summary.tf_established,
              icon: CheckCircle2,
              tone: "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-300",
            },
            {
              label: locale === "fr" ? "Lotissement / VRD" : "Subdivision / VRD",
              value: summary.in_development,
              icon: MapIcon,
              tone: "bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-warning-300",
            },
            {
              label: locale === "fr" ? "Contenance totale" : "Total area",
              value: `${summary.total_area_sqm.toLocaleString("fr-FR")} m²`,
              icon: Archive,
              tone: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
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
                  <p className="mt-0.5 text-xl font-bold text-gray-900 dark:text-white">
                    {kpi.value}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Filters */}
        <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
          <div className="grid gap-3 md:grid-cols-[1fr_210px_210px_auto] md:items-end">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-600 dark:text-gray-400">
                {locale === "fr" ? "Recherche" : "Search"}
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    locale === "fr"
                      ? "Réf, titre, N° TF, lot, notaire..."
                      : "Ref, title, TF no., lot, notary..."
                  }
                  className="pl-10"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-600 dark:text-gray-400">
                {locale === "fr" ? "Statut juridique" : "Legal status"}
              </label>
              <select
                value={legalFilter}
                onChange={(e) => setLegalFilter(e.target.value)}
                className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
              >
                <option value="">{locale === "fr" ? "Tous" : "All"}</option>
                {(Object.keys(LEGAL_STATUS_LABELS) as LandLegalStatus[]).map((key) => (
                  <option key={key} value={key}>
                    {LEGAL_STATUS_LABELS[key][locale]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-600 dark:text-gray-400">
                {locale === "fr" ? "Étape cycle de vie" : "Lifecycle stage"}
              </label>
              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
              >
                <option value="">{locale === "fr" ? "Toutes" : "All"}</option>
                {(Object.keys(STAGE_LABELS) as LandDevelopmentStage[]).map((key) => (
                  <option key={key} value={key}>
                    {STAGE_LABELS[key][locale]}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-gray-200 px-3 text-xs font-medium text-gray-600 dark:border-gray-700 dark:text-gray-300">
              <input
                type="checkbox"
                checked={withArchived}
                onChange={(e) => setWithArchived(e.target.checked)}
                className="rounded border-gray-300 text-brand-600"
              />
              {locale === "fr" ? "Archivés" : "Archived"}
            </label>
          </div>
        </div>

        {error && <Alert variant="error">{error}</Alert>}
        {notice && <Alert variant="success">{notice}</Alert>}

        {/* Table */}
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-100 bg-gray-50/70 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:border-gray-800 dark:bg-gray-950/50 dark:text-gray-400">
                <tr>
                  <th className="px-5 py-3.5">{locale === "fr" ? "Dossier" : "Dossier"}</th>
                  <th className="px-4 py-3.5">{locale === "fr" ? "N° TF / Lot" : "TF / Lot"}</th>
                  <th className="px-4 py-3.5">{locale === "fr" ? "Statut juridique" : "Legal status"}</th>
                  <th className="px-4 py-3.5">{locale === "fr" ? "Cycle foncier" : "Stage"}</th>
                  <th className="px-4 py-3.5">{locale === "fr" ? "Notaire / Étape" : "Notary / Step"}</th>
                  <th className="px-4 py-3.5 text-right">{locale === "fr" ? "Surface" : "Area"}</th>
                  <th className="px-5 py-3.5 text-right">{locale === "fr" ? "Actions" : "Actions"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-gray-400">
                      {locale === "fr" ? "Chargement..." : "Loading..."}
                    </td>
                  </tr>
                ) : dossiers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-gray-400">
                      {locale === "fr"
                        ? "Aucun dossier foncier enregistré."
                        : "No land dossiers recorded yet."}
                    </td>
                  </tr>
                ) : (
                  dossiers.map((d) => (
                    <tr key={d.id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-900 dark:text-white">{d.title}</p>
                        <p className="mt-0.5 font-mono text-xs text-gray-400">
                          {d.reference}
                          {d.property ? ` • ${d.property.name}` : ""}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="font-mono text-xs font-medium text-gray-800 dark:text-gray-200">
                          {d.land_title_number ?? "—"}
                        </p>
                        <p className="text-xs text-gray-400">{d.lot_number ?? d.conservation_office ?? ""}</p>
                      </td>
                      <td className="px-4 py-4">
                        <Badge variant={d.legal_status === "tf_established" ? "success" : "warning"}>
                          {LEGAL_STATUS_LABELS[d.legal_status][locale]}
                        </Badge>
                      </td>
                      <td className="px-4 py-4">
                        <Badge variant={d.development_stage === "delivered" ? "success" : "brand"}>
                          {STAGE_LABELS[d.development_stage][locale]}
                        </Badge>
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-xs font-medium text-gray-800 dark:text-gray-200">
                          {NOTARY_STEP_LABELS[d.notary_step][locale]}
                        </p>
                        {d.notary_name && (
                          <p className="text-xs text-gray-400">{d.notary_name}</p>
                        )}
                      </td>
                      <td className="px-4 py-4 text-right">
                        <p className="font-mono text-xs font-medium text-gray-900 dark:text-white">
                          {d.area_sqm !== null ? `${d.area_sqm.toLocaleString("fr-FR")} m²` : "—"}
                        </p>
                        {d.acquisition_price_xaf > 0 && (
                          <p className="text-[11px] text-gray-400">
                            {formatXaf(d.acquisition_price_xaf)}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {!d.deleted_at && canUpdate && (
                            <button
                              type="button"
                              onClick={() => openEdit(d)}
                              title={locale === "fr" ? "Modifier" : "Edit"}
                              className="rounded-lg border border-gray-200 p-1.5 text-gray-600 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {!d.deleted_at && canArchive && (
                            <button
                              type="button"
                              onClick={() => void handleArchive(d)}
                              title={locale === "fr" ? "Archiver" : "Archive"}
                              className="rounded-lg border border-gray-200 p-1.5 text-error-600 hover:bg-error-50 dark:border-gray-700 dark:hover:bg-error-500/15"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {d.deleted_at && (
                            <button
                              type="button"
                              onClick={() => void handleRestore(d)}
                              title={locale === "fr" ? "Restaurer" : "Restore"}
                              className="rounded-lg border border-gray-200 p-1.5 text-brand-600 hover:bg-brand-50 dark:border-gray-700 dark:hover:bg-brand-500/15"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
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

        {/* Create / Edit modal */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/60 p-4 backdrop-blur-xs">
            <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-gray-100 bg-white p-6 shadow-xl dark:border-gray-800 dark:bg-gray-900">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                  {editing
                    ? locale === "fr"
                      ? `Modifier ${editing.reference}`
                      : `Edit ${editing.reference}`
                    : locale === "fr"
                      ? "Nouveau dossier foncier"
                      : "New land dossier"}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Intitulé du dossier *" : "Dossier title *"}
                    </label>
                    <Input
                      required
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Bien / Lotissement lié" : "Linked property"}
                    </label>
                    <select
                      value={form.property_id}
                      onChange={(e) => setForm({ ...form, property_id: e.target.value })}
                      className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                    >
                      <option value="">—</option>
                      {properties.map((p) => (
                        <option key={p.id} value={String(p.id)}>
                          {p.reference} — {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "N° Titre foncier (TF)" : "Land title no."}
                    </label>
                    <Input
                      value={form.land_title_number}
                      onChange={(e) => setForm({ ...form, land_title_number: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "N° Îlot / Lot" : "Block / Lot no."}
                    </label>
                    <Input
                      value={form.lot_number}
                      onChange={(e) => setForm({ ...form, lot_number: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Conservation foncière" : "Land registry office"}
                    </label>
                    <Input
                      value={form.conservation_office}
                      onChange={(e) => setForm({ ...form, conservation_office: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Contenance (m²)" : "Area (m²)"}
                    </label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.area_sqm}
                      onChange={(e) => setForm({ ...form, area_sqm: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Coût d'acquisition (FCFA)" : "Acquisition cost (XAF)"}
                    </label>
                    <Input
                      type="number"
                      min="0"
                      value={form.acquisition_price_xaf}
                      onChange={(e) => setForm({ ...form, acquisition_price_xaf: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Statut juridique" : "Legal status"}
                    </label>
                    <select
                      value={form.legal_status}
                      onChange={(e) =>
                        setForm({ ...form, legal_status: e.target.value as LandLegalStatus })
                      }
                      className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                    >
                      {(Object.keys(LEGAL_STATUS_LABELS) as LandLegalStatus[]).map((k) => (
                        <option key={k} value={k}>
                          {LEGAL_STATUS_LABELS[k][locale]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Étape cycle de vie" : "Lifecycle stage"}
                    </label>
                    <select
                      value={form.development_stage}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          development_stage: e.target.value as LandDevelopmentStage,
                        })
                      }
                      className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                    >
                      {(Object.keys(STAGE_LABELS) as LandDevelopmentStage[]).map((k) => (
                        <option key={k} value={k}>
                          {STAGE_LABELS[k][locale]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Notaire partenaire" : "Partner notary"}
                    </label>
                    <Input
                      value={form.notary_name}
                      onChange={(e) => setForm({ ...form, notary_name: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Téléphone notaire" : "Notary phone"}
                    </label>
                    <Input
                      value={form.notary_phone}
                      onChange={(e) => setForm({ ...form, notary_phone: e.target.value })}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Étape notariale & mutation" : "Notarial step"}
                    </label>
                    <select
                      value={form.notary_step}
                      onChange={(e) =>
                        setForm({ ...form, notary_step: e.target.value as LandNotaryStep })
                      }
                      className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                    >
                      {(Object.keys(NOTARY_STEP_LABELS) as LandNotaryStep[]).map((k) => (
                        <option key={k} value={k}>
                          {NOTARY_STEP_LABELS[k][locale]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Charges / Servitudes" : "Encumbrances"}
                    </label>
                    <textarea
                      rows={2}
                      value={form.encumbrances}
                      onChange={(e) => setForm({ ...form, encumbrances: e.target.value })}
                      className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                      {locale === "fr" ? "Observations" : "Notes"}
                    </label>
                    <textarea
                      rows={2}
                      value={form.notes}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                      className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                    {locale === "fr" ? "Annuler" : "Cancel"}
                  </Button>
                  <Button type="submit" isLoading={saving}>
                    {locale === "fr" ? "Enregistrer" : "Save"}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
