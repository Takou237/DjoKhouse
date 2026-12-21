"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import {
  apiFetch,
  type ProjectDetailItem,
  type ProjectStatus,
  type ProjectType,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";

export const PROJECT_TYPES: ProjectType[] = [
  "promotion",
  "subdivision",
  "renovation",
  "managed_mandate",
  "custom",
];

export const PROJECT_STATUSES: ProjectStatus[] = [
  "draft",
  "studying",
  "approved",
  "in_progress",
  "on_hold",
  "completed",
  "cancelled",
];

export function formatXaf(amount: number): string {
  return `${Math.round(amount).toLocaleString("fr-FR")} FCFA`;
}

export function projectStatusVariant(
  status: ProjectStatus,
): "neutral" | "brand" | "success" | "warning" | "error" {
  switch (status) {
    case "completed":
    case "approved":
      return "success";
    case "in_progress":
    case "studying":
      return "brand";
    case "on_hold":
      return "warning";
    case "cancelled":
      return "error";
    default:
      return "neutral";
  }
}

export function ProjectStatusBadge({
  status,
  label,
}: {
  status: ProjectStatus;
  label: string;
}) {
  return <Badge variant={projectStatusVariant(status)}>{label}</Badge>;
}

export function ProjectFormModal({
  open,
  locale,
  project,
  managers,
  onClose,
  onSaved,
}: {
  open: boolean;
  locale: string;
  project?: ProjectDetailItem | null;
  managers: Array<{ id: number; name: string }>;
  onClose: () => void;
  onSaved: (saved: ProjectDetailItem) => void;
}) {
  const isEdit = Boolean(project);
  const [code, setCode] = useState(project?.code ?? "");
  const [title, setTitle] = useState(project?.title ?? "");
  const [type, setType] = useState<ProjectType>(project?.type ?? "promotion");
  const [city, setCity] = useState(project?.city ?? "Douala");
  const [district, setDistrict] = useState(project?.district ?? "");
  const [address, setAddress] = useState(project?.address ?? "");
  const [managerId, setManagerId] = useState<string>(
    project?.project_manager_id ? String(project.project_manager_id) : "",
  );
  const [startPlanned, setStartPlanned] = useState(
    project?.start_date_planned ?? "",
  );
  const [endPlanned, setEndPlanned] = useState(
    project?.end_date_planned ?? "",
  );
  const [budgetPlanned, setBudgetPlanned] = useState(
    String(project?.budget_planned_xaf ?? 0),
  );
  const [revenuePlanned, setRevenuePlanned] = useState(
    String(project?.revenue_planned_xaf ?? 0),
  );
  const [description, setDescription] = useState(project?.description ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        code: code.trim() || null,
        title: title.trim(),
        type,
        city: city.trim() || null,
        district: district.trim() || null,
        address: address.trim() || null,
        project_manager_id: managerId ? Number(managerId) : null,
        start_date_planned: startPlanned || null,
        end_date_planned: endPlanned || null,
        budget_planned_xaf: Math.max(0, Number(budgetPlanned) || 0),
        revenue_planned_xaf: Math.max(0, Number(revenuePlanned) || 0),
        description: description.trim() || null,
      };
      const saved = await apiFetch<ProjectDetailItem>(
        isEdit ? `/projects/${project!.id}` : "/projects",
        {
          method: isEdit ? "PUT" : "POST",
          body: JSON.stringify(payload),
        },
      );
      onSaved(saved);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : locale === "fr"
            ? "Erreur lors de l'enregistrement."
            : "Failed to save project.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-gray-100 bg-white p-6 shadow-xl dark:border-gray-800 dark:bg-gray-900">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            {isEdit
              ? locale === "fr"
                ? "Modifier le projet"
                : "Edit project"
              : locale === "fr"
                ? "Nouveau projet"
                : "New project"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <Alert variant="error" className="mb-4">
            {error}
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Intitulé du projet *" : "Project title *"}
              </label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder={
                  locale === "fr"
                    ? "Ex: Résidence Bonapriso"
                    : "Ex: Bonapriso Residence"
                }
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Code interne" : "Internal code"}
              </label>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="PRJ-BP-01"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Type de projet *" : "Project type *"}
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as ProjectType)}
                className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-900 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white"
              >
                <option value="promotion">
                  {locale === "fr"
                    ? "Promotion immobilière"
                    : "Property development"}
                </option>
                <option value="subdivision">
                  {locale === "fr" ? "Lotissement" : "Subdivision"}
                </option>
                <option value="renovation">
                  {locale === "fr" ? "Rénovation" : "Renovation"}
                </option>
                <option value="managed_mandate">
                  {locale === "fr" ? "Mandat structuré" : "Structured mandate"}
                </option>
                <option value="custom">
                  {locale === "fr" ? "Sur mesure" : "Custom"}
                </option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Chef de projet" : "Project manager"}
              </label>
              <select
                value={managerId}
                onChange={(e) => setManagerId(e.target.value)}
                className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-900 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white"
              >
                <option value="">
                  {locale === "fr" ? "— Non assigné —" : "— Unassigned —"}
                </option>
                {managers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Ville" : "City"}
              </label>
              <Input value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Quartier" : "District"}
              </label>
              <Input
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Repère / Adresse" : "Address"}
              </label>
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Début prévisionnel" : "Planned start"}
              </label>
              <Input
                type="date"
                value={startPlanned}
                onChange={(e) => setStartPlanned(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr" ? "Fin prévisionnelle" : "Planned end"}
              </label>
              <Input
                type="date"
                value={endPlanned}
                onChange={(e) => setEndPlanned(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr"
                  ? "Budget prévisionnel (FCFA)"
                  : "Planned budget (XAF)"}
              </label>
              <Input
                type="number"
                min={0}
                value={budgetPlanned}
                onChange={(e) => setBudgetPlanned(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
                {locale === "fr"
                  ? "Recettes prévues (FCFA)"
                  : "Planned revenue (XAF)"}
              </label>
              <Input
                type="number"
                min={0}
                value={revenuePlanned}
                onChange={(e) => setRevenuePlanned(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
              {locale === "fr" ? "Description" : "Description"}
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full rounded-lg border border-gray-300 bg-transparent p-3 text-sm text-gray-900 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {locale === "fr" ? "Annuler" : "Cancel"}
            </Button>
            <Button type="submit" isLoading={submitting}>
              {isEdit
                ? locale === "fr"
                  ? "Enregistrer"
                  : "Save"
                : locale === "fr"
                  ? "Créer le projet"
                  : "Create project"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
