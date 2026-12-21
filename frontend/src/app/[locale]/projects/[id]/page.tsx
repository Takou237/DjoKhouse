"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  Archive,
  ArrowLeft,
  Building2,
  Camera,
  CheckCircle2,
  FileText,
  FolderOpen,
  Milestone,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  Users,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  apiFetch,
  apiUpload,
  type ProjectDetailItem,
  type ProjectDocCategory,
  type ProjectReportPhase,
  type ProjectStatus,
  type ProjectTaskPriority,
  type ProjectTaskStatus,
} from "@/lib/api";
import {
  formatXaf,
  ProjectFormModal,
  ProjectStatusBadge,
} from "@/components/projects/project-helpers";
import { cn } from "@/lib/utils";

type TabKey =
  | "summary"
  | "team"
  | "budget"
  | "tasks"
  | "reports"
  | "documents";

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const projectId = Number(params.id);
  const locale = useLocale();
  const t = useTranslations("projects");
  const { hasPermission } = useAuth();

  const canUpdate =
    hasPermission("projects.update") ||
    hasPermission("projects.update_assigned");
  const canArchive = hasPermission("projects.archive");
  const canRestore = hasPermission("projects.restore");

  const [project, setProject] = useState<ProjectDetailItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("summary");
  const [showEdit, setShowEdit] = useState(false);

  const [users, setUsers] = useState<Array<{ id: number; name: string }>>([]);
  const [clients, setClients] = useState<
    Array<{ id: number; display_name: string; reference: string }>
  >([]);
  const [properties, setProperties] = useState<
    Array<{ id: number; name: string; reference: string }>
  >([]);

  // Status transition form
  const [targetStatus, setTargetStatus] = useState<ProjectStatus | "">("");
  const [statusReason, setStatusReason] = useState("");
  const [statusBusy, setStatusBusy] = useState(false);

  // Team / links forms
  const [teamUserId, setTeamUserId] = useState("");
  const [teamRole, setTeamRole] = useState("member");
  const [linkClientId, setLinkClientId] = useState("");
  const [linkClientRole, setLinkClientRole] = useState("beneficiary");
  const [linkPropertyId, setLinkPropertyId] = useState("");

  // Budget form
  const [bType, setBType] = useState<"expense" | "income">("expense");
  const [bCategory, setBCategory] = useState("");
  const [bLabel, setBLabel] = useState("");
  const [bPlanned, setBPlanned] = useState("");
  const [bActual, setBActual] = useState("0");

  // Milestone & task forms
  const [mTitle, setMTitle] = useState("");
  const [mDue, setMDue] = useState("");
  const [tTitle, setTTitle] = useState("");
  const [tPriority, setTPriority] = useState<ProjectTaskPriority>("medium");
  const [tMilestone, setTMilestone] = useState("");
  const [tAssignee, setTAssignee] = useState("");
  const [tDue, setTDue] = useState("");

  // Report form
  const [rDate, setRDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [rTitle, setRTitle] = useState("");
  const [rPhase, setRPhase] = useState<ProjectReportPhase>("during");
  const [rSummary, setRSummary] = useState("");
  const [rPhoto, setRPhoto] = useState<File | null>(null);

  // Document form
  const [dTitle, setDTitle] = useState("");
  const [dCategory, setDCategory] = useState<ProjectDocCategory>("plan");
  const [dFile, setDFile] = useState<File | null>(null);

  const loadProject = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<ProjectDetailItem>(`/projects/${projectId}`);
      setProject(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : locale === "fr"
            ? "Impossible de charger le projet."
            : "Failed to load project.",
      );
    } finally {
      setLoading(false);
    }
  }, [projectId, locale]);

  useEffect(() => {
    if (!Number.isFinite(projectId)) return;
    const timer = setTimeout(() => {
      void loadProject();
    }, 0);
    return () => clearTimeout(timer);
  }, [projectId, loadProject]);

  useEffect(() => {
    if (!canUpdate) return;
    if (hasPermission("users.view")) {
      apiFetch<{ data: Array<{ id: number; name: string }> }>(
        "/users?per_page=100",
      )
        .then((r) => setUsers(r.data ?? []))
        .catch(() => {});
    }
    if (hasPermission("clients.view")) {
      apiFetch<{
        data: Array<{ id: number; display_name: string; reference: string }>;
      }>("/clients?per_page=100")
        .then((r) => setClients(r.data ?? []))
        .catch(() => {});
    }
    if (hasPermission("properties.view")) {
      apiFetch<{
        data: Array<{ id: number; name: string; reference: string }>;
      }>("/properties?per_page=100")
        .then((r) => setProperties(r.data ?? []))
        .catch(() => {});
    }
  }, [canUpdate, hasPermission]);

  async function handleStatusSubmit(e: FormEvent) {
    e.preventDefault();
    if (!targetStatus) return;
    setStatusBusy(true);
    setError(null);
    try {
      const updated = await apiFetch<ProjectDetailItem>(
        `/projects/${projectId}/status`,
        {
          method: "POST",
          body: JSON.stringify({
            status: targetStatus,
            reason: statusReason.trim() || null,
          }),
        },
      );
      setProject(updated);
      setTargetStatus("");
      setStatusReason("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setStatusBusy(false);
    }
  }

  async function handleArchive() {
    const reason = window.prompt(
      locale === "fr" ? "Motif d'archivage (obligatoire) :" : "Archive reason:",
    );
    if (!reason || reason.trim().length < 3) return;
    try {
      await apiFetch(`/projects/${projectId}/archive`, {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      void loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    }
  }

  async function handleRestore() {
    try {
      const restored = await apiFetch<ProjectDetailItem>(
        `/projects/${projectId}/restore`,
        { method: "POST" },
      );
      setProject(restored);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    }
  }

  async function handleAddTeam(e: FormEvent) {
    e.preventDefault();
    if (!teamUserId) return;
    const updated = await apiFetch<ProjectDetailItem>(
      `/projects/${projectId}/team`,
      {
        method: "POST",
        body: JSON.stringify({
          user_id: Number(teamUserId),
          role_in_project: teamRole,
        }),
      },
    );
    setProject(updated);
    setTeamUserId("");
  }

  async function handleAddClient(e: FormEvent) {
    e.preventDefault();
    if (!linkClientId) return;
    const updated = await apiFetch<ProjectDetailItem>(
      `/projects/${projectId}/clients`,
      {
        method: "POST",
        body: JSON.stringify({
          client_id: Number(linkClientId),
          role_in_project: linkClientRole,
        }),
      },
    );
    setProject(updated);
    setLinkClientId("");
  }

  async function handleAddProperty(e: FormEvent) {
    e.preventDefault();
    if (!linkPropertyId) return;
    const updated = await apiFetch<ProjectDetailItem>(
      `/projects/${projectId}/properties`,
      {
        method: "POST",
        body: JSON.stringify({ property_id: Number(linkPropertyId) }),
      },
    );
    setProject(updated);
    setLinkPropertyId("");
  }

  async function handleAddBudgetLine(e: FormEvent) {
    e.preventDefault();
    const updated = await apiFetch<ProjectDetailItem>(
      `/projects/${projectId}/budget-lines`,
      {
        method: "POST",
        body: JSON.stringify({
          type: bType,
          category: bCategory.trim(),
          label: bLabel.trim(),
          planned_amount_xaf: Math.max(0, Number(bPlanned) || 0),
          actual_amount_xaf: Math.max(0, Number(bActual) || 0),
        }),
      },
    );
    setProject(updated);
    setBCategory("");
    setBLabel("");
    setBPlanned("");
    setBActual("0");
  }

  async function handleAddMilestone(e: FormEvent) {
    e.preventDefault();
    const updated = await apiFetch<ProjectDetailItem>(
      `/projects/${projectId}/milestones`,
      {
        method: "POST",
        body: JSON.stringify({
          title: mTitle.trim(),
          due_date: mDue || null,
        }),
      },
    );
    setProject(updated);
    setMTitle("");
    setMDue("");
  }

  async function handleAddTask(e: FormEvent) {
    e.preventDefault();
    const updated = await apiFetch<ProjectDetailItem>(
      `/projects/${projectId}/tasks`,
      {
        method: "POST",
        body: JSON.stringify({
          title: tTitle.trim(),
          priority: tPriority,
          milestone_id: tMilestone ? Number(tMilestone) : null,
          assigned_to: tAssignee ? Number(tAssignee) : null,
          due_date: tDue || null,
        }),
      },
    );
    setProject(updated);
    setTTitle("");
    setTMilestone("");
    setTAssignee("");
    setTDue("");
  }

  async function handleTaskStatus(taskId: number, status: ProjectTaskStatus) {
    const updated = await apiFetch<ProjectDetailItem>(
      `/projects/${projectId}/tasks/${taskId}`,
      {
        method: "PATCH",
        body: JSON.stringify({ status }),
      },
    );
    setProject(updated);
  }

  async function handleAddReport(e: FormEvent) {
    e.preventDefault();
    const fd = new FormData();
    fd.append("report_date", rDate);
    fd.append("title", rTitle.trim());
    fd.append("phase", rPhase);
    if (rSummary.trim()) fd.append("summary", rSummary.trim());
    if (rPhoto) fd.append("photo", rPhoto);
    const updated = await apiUpload<ProjectDetailItem>(
      `/projects/${projectId}/reports`,
      fd,
    );
    setProject(updated);
    setRTitle("");
    setRSummary("");
    setRPhoto(null);
  }

  async function handleUploadDocument(e: FormEvent) {
    e.preventDefault();
    if (!dFile) return;
    const fd = new FormData();
    fd.append("title", dTitle.trim());
    fd.append("category", dCategory);
    fd.append("file", dFile);
    const updated = await apiUpload<ProjectDetailItem>(
      `/projects/${projectId}/documents`,
      fd,
    );
    setProject(updated);
    setDTitle("");
    setDFile(null);
  }

  const tabs: Array<{ key: TabKey; label: string; icon: typeof FileText }> = [
    {
      key: "summary",
      label: locale === "fr" ? "Résumé & statuts" : "Summary & status",
      icon: FileText,
    },
    {
      key: "team",
      label: locale === "fr" ? "Équipe & parties" : "Team & parties",
      icon: Users,
    },
    {
      key: "budget",
      label: locale === "fr" ? "Budget vs Réalisé" : "Budget vs Actual",
      icon: Wallet,
    },
    {
      key: "tasks",
      label: locale === "fr" ? "Jalons & tâches" : "Milestones & tasks",
      icon: Milestone,
    },
    {
      key: "reports",
      label: locale === "fr" ? "Photos & rapports" : "Photos & reports",
      icon: Camera,
    },
    {
      key: "documents",
      label: locale === "fr" ? "GED projet" : "Project DMS",
      icon: FolderOpen,
    },
  ];

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href={`/${locale}/projects`}
              className="rounded-xl border border-gray-200 bg-white p-2 text-gray-500 hover:bg-gray-50 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold text-gray-900 dark:text-white">
                  {project?.title ?? (locale === "fr" ? "Projet" : "Project")}
                </h1>
                {project && (
                  <ProjectStatusBadge
                    status={project.status}
                    label={t(`statuses.${project.status}`)}
                  />
                )}
              </div>
              {project && (
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  <span className="font-mono">{project.reference}</span>
                  {project.code ? ` • ${project.code}` : ""} •{" "}
                  {t(`types.${project.type}`)}
                  {project.city ? ` • ${project.city}` : ""}
                </p>
              )}
            </div>
          </div>
          {project && (
            <div className="flex items-center gap-2">
              {canUpdate && !project.deleted_at && (
                <Button
                  variant="outline"
                  onClick={() => setShowEdit(true)}
                  className="gap-1.5"
                >
                  <Pencil className="h-4 w-4" />
                  {locale === "fr" ? "Modifier" : "Edit"}
                </Button>
              )}
              {canArchive && !project.deleted_at && (
                <Button
                  variant="outline"
                  onClick={handleArchive}
                  className="gap-1.5 text-error-600"
                >
                  <Archive className="h-4 w-4" />
                  {locale === "fr" ? "Archiver" : "Archive"}
                </Button>
              )}
              {canRestore && project.deleted_at && (
                <Button
                  variant="outline"
                  onClick={handleRestore}
                  className="gap-1.5"
                >
                  <RotateCcw className="h-4 w-4" />
                  {locale === "fr" ? "Restaurer" : "Restore"}
                </Button>
              )}
            </div>
          )}
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        {loading || !project ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900">
            {loading
              ? locale === "fr"
                ? "Chargement..."
                : "Loading..."
              : error ?? ""}
          </div>
        ) : (
          <>
            {/* Segmented tab bar PEKEGNO style */}
            <div className="flex flex-wrap gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-800/70">
              {tabs.map((item) => {
                const Icon = item.icon;
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key)}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-all",
                      active
                        ? "bg-white text-gray-900 shadow-xs dark:bg-gray-900 dark:text-white"
                        : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white",
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>

            {tab === "summary" && (
              <div className="grid gap-6 lg:grid-cols-3">
                <div className="space-y-6 lg:col-span-2">
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {locale === "fr" ? "Budget prévu" : "Planned budget"}
                      </p>
                      <p className="mt-1 font-mono text-lg font-semibold text-gray-900 dark:text-white">
                        {formatXaf(project.budget_summary.planned_expenses_xaf)}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {locale === "fr" ? "Recettes prévues" : "Planned revenue"}
                      </p>
                      <p className="mt-1 font-mono text-lg font-semibold text-gray-900 dark:text-white">
                        {formatXaf(project.budget_summary.planned_income_xaf)}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {locale === "fr" ? "Marge prévisionnelle" : "Planned margin"}
                      </p>
                      <p className="mt-1 font-mono text-lg font-semibold text-success-600">
                        {formatXaf(project.budget_summary.planned_margin_xaf)}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
                    <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
                      {locale === "fr" ? "Informations générales" : "General info"}
                    </h2>
                    <dl className="grid gap-4 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-xs text-gray-500">
                          {locale === "fr" ? "Chef de projet" : "Project manager"}
                        </dt>
                        <dd className="font-medium text-gray-900 dark:text-white">
                          {project.manager?.name ?? "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-gray-500">
                          {locale === "fr" ? "Localisation" : "Location"}
                        </dt>
                        <dd className="font-medium text-gray-900 dark:text-white">
                          {[project.city, project.district, project.address]
                            .filter(Boolean)
                            .join(", ") || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-gray-500">
                          {locale === "fr" ? "Planning prévu" : "Planned schedule"}
                        </dt>
                        <dd className="font-medium text-gray-900 dark:text-white">
                          {project.start_date_planned ?? "—"} →{" "}
                          {project.end_date_planned ?? "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-gray-500">
                          {locale === "fr" ? "Avancement global" : "Progress"}
                        </dt>
                        <dd className="font-medium text-gray-900 dark:text-white">
                          {project.progress_percent}%
                        </dd>
                      </div>
                    </dl>
                    {project.description && (
                      <p className="mt-4 border-t border-gray-100 pt-4 text-sm text-gray-600 dark:border-gray-800 dark:text-gray-300">
                        {project.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-6">
                  {canUpdate && project.allowed_transitions.length > 0 && (
                    <form
                      onSubmit={handleStatusSubmit}
                      className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
                    >
                      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
                        {locale === "fr" ? "Changer le statut" : "Change status"}
                      </h2>
                      <select
                        value={targetStatus}
                        onChange={(e) =>
                          setTargetStatus(e.target.value as ProjectStatus)
                        }
                        required
                        className="mb-3 h-10 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                      >
                        <option value="">
                          {locale === "fr"
                            ? "— Choisir un statut —"
                            : "— Select status —"}
                        </option>
                        {project.allowed_transitions.map((st) => (
                          <option key={st} value={st}>
                            {t(`statuses.${st}`)}
                          </option>
                        ))}
                      </select>
                      <Input
                        value={statusReason}
                        onChange={(e) => setStatusReason(e.target.value)}
                        placeholder={
                          locale === "fr" ? "Motif (optionnel)" : "Reason (optional)"
                        }
                        className="mb-3"
                      />
                      <Button
                        type="submit"
                        isLoading={statusBusy}
                        className="w-full"
                      >
                        {locale === "fr" ? "Appliquer" : "Apply"}
                      </Button>
                    </form>
                  )}

                  <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                    <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
                      {locale === "fr"
                        ? "Historique des statuts"
                        : "Status history"}
                    </h2>
                    <ul className="space-y-3 text-xs">
                      {project.status_histories.map((h) => (
                        <li
                          key={h.id}
                          className="border-l-2 border-brand-500 pl-3"
                        >
                          <div className="font-medium text-gray-900 dark:text-white">
                            {h.from_status
                              ? `${t(`statuses.${h.from_status}`)} → `
                              : ""}
                            {t(`statuses.${h.to_status}`)}
                          </div>
                          {h.reason && (
                            <div className="text-gray-500">{h.reason}</div>
                          )}
                          <div className="text-[11px] text-gray-400">
                            {h.actor_name ?? "—"} •{" "}
                            {h.created_at?.slice(0, 16).replace("T", " ")}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {tab === "team" && (
              <div className="grid gap-6 lg:grid-cols-3">
                {/* Team */}
                <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                  <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
                    {locale === "fr" ? "Équipe interne" : "Internal team"}
                  </h2>
                  <ul className="mb-4 space-y-2 text-sm">
                    {project.team.map((m) => (
                      <li
                        key={m.id}
                        className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 dark:bg-gray-800/50"
                      >
                        <div>
                          <div className="font-medium text-gray-900 dark:text-white">
                            {m.name}
                          </div>
                          <div className="text-xs text-gray-500">
                            {m.role_in_project}
                          </div>
                        </div>
                        {canUpdate && (
                          <button
                            type="button"
                            onClick={async () => {
                              const u = await apiFetch<ProjectDetailItem>(
                                `/projects/${projectId}/team/${m.id}`,
                                { method: "DELETE" },
                              );
                              setProject(u);
                            }}
                            className="text-gray-400 hover:text-error-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                  {canUpdate && users.length > 0 && (
                    <form onSubmit={handleAddTeam} className="space-y-2">
                      <select
                        value={teamUserId}
                        onChange={(e) => setTeamUserId(e.target.value)}
                        className="h-10 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-xs dark:border-gray-700 dark:bg-gray-900"
                      >
                        <option value="">
                          {locale === "fr" ? "Ajouter un membre..." : "Add member..."}
                        </option>
                        {users.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name}
                          </option>
                        ))}
                      </select>
                      <div className="flex gap-2">
                        <Input
                          value={teamRole}
                          onChange={(e) => setTeamRole(e.target.value)}
                          placeholder="role"
                        />
                        <Button type="submit" size="sm">
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Clients */}
                <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                  <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
                    {locale === "fr" ? "Clients / Tiers liés" : "Linked clients"}
                  </h2>
                  <ul className="mb-4 space-y-2 text-sm">
                    {project.clients.map((c) => (
                      <li
                        key={c.id}
                        className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 dark:bg-gray-800/50"
                      >
                        <div>
                          <Link
                            href={`/${locale}/clients/${c.id}`}
                            className="font-medium text-brand-600 hover:underline dark:text-brand-300"
                          >
                            {c.display_name}
                          </Link>
                          <div className="text-xs text-gray-500">
                            {c.reference} • {c.role_in_project}
                          </div>
                        </div>
                        {canUpdate && (
                          <button
                            type="button"
                            onClick={async () => {
                              const u = await apiFetch<ProjectDetailItem>(
                                `/projects/${projectId}/clients/${c.id}`,
                                { method: "DELETE" },
                              );
                              setProject(u);
                            }}
                            className="text-gray-400 hover:text-error-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                  {canUpdate && clients.length > 0 && (
                    <form onSubmit={handleAddClient} className="space-y-2">
                      <select
                        value={linkClientId}
                        onChange={(e) => setLinkClientId(e.target.value)}
                        className="h-10 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-xs dark:border-gray-700 dark:bg-gray-900"
                      >
                        <option value="">
                          {locale === "fr" ? "Lier un tiers..." : "Link party..."}
                        </option>
                        {clients.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.display_name} ({c.reference})
                          </option>
                        ))}
                      </select>
                      <div className="flex gap-2">
                        <Input
                          value={linkClientRole}
                          onChange={(e) => setLinkClientRole(e.target.value)}
                        />
                        <Button type="submit" size="sm">
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Properties */}
                <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                  <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
                    {locale === "fr" ? "Biens liés" : "Linked properties"}
                  </h2>
                  <ul className="mb-4 space-y-2 text-sm">
                    {project.properties.map((p) => (
                      <li
                        key={p.id}
                        className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 dark:bg-gray-800/50"
                      >
                        <div className="flex items-center gap-2">
                          <Building2 className="h-4 w-4 text-gray-400" />
                          <div>
                            <Link
                              href={`/${locale}/properties/${p.id}`}
                              className="font-medium text-brand-600 hover:underline dark:text-brand-300"
                            >
                              {p.name}
                            </Link>
                            <div className="text-xs text-gray-500">
                              {p.reference}
                            </div>
                          </div>
                        </div>
                        {canUpdate && (
                          <button
                            type="button"
                            onClick={async () => {
                              const u = await apiFetch<ProjectDetailItem>(
                                `/projects/${projectId}/properties/${p.id}`,
                                { method: "DELETE" },
                              );
                              setProject(u);
                            }}
                            className="text-gray-400 hover:text-error-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                  {canUpdate && properties.length > 0 && (
                    <form onSubmit={handleAddProperty} className="flex gap-2">
                      <select
                        value={linkPropertyId}
                        onChange={(e) => setLinkPropertyId(e.target.value)}
                        className="h-10 flex-1 rounded-lg border border-gray-300 bg-transparent px-3 text-xs dark:border-gray-700 dark:bg-gray-900"
                      >
                        <option value="">
                          {locale === "fr" ? "Lier un bien..." : "Link property..."}
                        </option>
                        {properties.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.reference})
                          </option>
                        ))}
                      </select>
                      <Button type="submit" size="sm">
                        <Plus className="h-4 w-4" />
                      </Button>
                    </form>
                  )}
                </div>
              </div>
            )}

            {tab === "budget" && (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-4">
                  <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                    <p className="text-xs text-gray-500">
                      {locale === "fr" ? "Dépenses prévues" : "Planned expenses"}
                    </p>
                    <p className="mt-1 font-mono text-base font-semibold">
                      {formatXaf(project.budget_summary.planned_expenses_xaf)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                    <p className="text-xs text-gray-500">
                      {locale === "fr" ? "Dépenses réalisées" : "Actual expenses"}
                    </p>
                    <p className="mt-1 font-mono text-base font-semibold">
                      {formatXaf(project.budget_summary.actual_expenses_xaf)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                    <p className="text-xs text-gray-500">
                      {locale === "fr" ? "Recettes réalisées" : "Actual income"}
                    </p>
                    <p className="mt-1 font-mono text-base font-semibold">
                      {formatXaf(project.budget_summary.actual_income_xaf)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                    <p className="text-xs text-gray-500">
                      {locale === "fr" ? "Marge réalisée" : "Actual margin"}
                    </p>
                    <p
                      className={cn(
                        "mt-1 font-mono text-base font-semibold",
                        project.budget_summary.actual_margin_xaf >= 0
                          ? "text-success-600"
                          : "text-error-600",
                      )}
                    >
                      {formatXaf(project.budget_summary.actual_margin_xaf)}
                    </p>
                  </div>
                </div>

                {canUpdate && (
                  <form
                    onSubmit={handleAddBudgetLine}
                    className="grid gap-3 rounded-2xl border border-gray-100 bg-white p-4 sm:grid-cols-6 dark:border-gray-800 dark:bg-gray-900"
                  >
                    <select
                      value={bType}
                      onChange={(e) =>
                        setBType(e.target.value as "expense" | "income")
                      }
                      className="h-10 rounded-lg border border-gray-300 bg-transparent px-3 text-xs dark:border-gray-700 dark:bg-gray-900"
                    >
                      <option value="expense">
                        {locale === "fr" ? "Dépense" : "Expense"}
                      </option>
                      <option value="income">
                        {locale === "fr" ? "Recette" : "Income"}
                      </option>
                    </select>
                    <Input
                      value={bCategory}
                      onChange={(e) => setBCategory(e.target.value)}
                      required
                      placeholder={locale === "fr" ? "Catégorie" : "Category"}
                    />
                    <Input
                      value={bLabel}
                      onChange={(e) => setBLabel(e.target.value)}
                      required
                      placeholder={locale === "fr" ? "Poste / Libellé" : "Label"}
                    />
                    <Input
                      type="number"
                      min={0}
                      value={bPlanned}
                      onChange={(e) => setBPlanned(e.target.value)}
                      required
                      placeholder={locale === "fr" ? "Prévu XAF" : "Planned"}
                    />
                    <Input
                      type="number"
                      min={0}
                      value={bActual}
                      onChange={(e) => setBActual(e.target.value)}
                      placeholder={locale === "fr" ? "Réalisé XAF" : "Actual"}
                    />
                    <Button type="submit" className="gap-1">
                      <Plus className="h-4 w-4" />
                      {locale === "fr" ? "Ajouter" : "Add"}
                    </Button>
                  </form>
                )}

                <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="border-b border-gray-100 bg-gray-50/70 text-xs uppercase text-gray-500 dark:border-gray-800 dark:bg-gray-800/40">
                      <tr>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3">
                          {locale === "fr" ? "Catégorie / Poste" : "Category / Label"}
                        </th>
                        <th className="px-4 py-3 text-right">
                          {locale === "fr" ? "Prévu" : "Planned"}
                        </th>
                        <th className="px-4 py-3 text-right">
                          {locale === "fr" ? "Réalisé" : "Actual"}
                        </th>
                        <th className="px-4 py-3 text-right">
                          {locale === "fr" ? "Écart" : "Variance"}
                        </th>
                        <th className="px-4 py-3" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {project.budget_lines.map((line) => (
                        <tr key={line.id}>
                          <td className="px-4 py-3">
                            <Badge
                              variant={
                                line.type === "income" ? "success" : "warning"
                              }
                            >
                              {line.type === "income"
                                ? locale === "fr"
                                  ? "Recette"
                                  : "Income"
                                : locale === "fr"
                                  ? "Dépense"
                                  : "Expense"}
                            </Badge>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium">{line.label}</div>
                            <div className="text-xs text-gray-500">
                              {line.category}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs">
                            {formatXaf(line.planned_amount_xaf)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs">
                            {formatXaf(line.actual_amount_xaf)}
                          </td>
                          <td
                            className={cn(
                              "px-4 py-3 text-right font-mono text-xs font-medium",
                              line.variance_xaf >= 0
                                ? "text-success-600"
                                : "text-error-600",
                            )}
                          >
                            {formatXaf(line.variance_xaf)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {canUpdate && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const u = await apiFetch<ProjectDetailItem>(
                                    `/projects/${projectId}/budget-lines/${line.id}`,
                                    { method: "DELETE" },
                                  );
                                  setProject(u);
                                }}
                                className="text-gray-400 hover:text-error-600"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === "tasks" && (
              <div className="grid gap-6 lg:grid-cols-3">
                <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                  <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
                    {locale === "fr" ? "Jalons" : "Milestones"}
                  </h2>
                  <ul className="mb-4 space-y-2 text-sm">
                    {project.milestones.map((m) => (
                      <li
                        key={m.id}
                        className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 dark:bg-gray-800/50"
                      >
                        <div>
                          <div className="font-medium">{m.title}</div>
                          <div className="text-xs text-gray-500">
                            {m.due_date ?? "—"} • {m.status}
                          </div>
                        </div>
                        {canUpdate && (
                          <button
                            type="button"
                            onClick={async () => {
                              const u = await apiFetch<ProjectDetailItem>(
                                `/projects/${projectId}/milestones/${m.id}`,
                                { method: "DELETE" },
                              );
                              setProject(u);
                            }}
                            className="text-gray-400 hover:text-error-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                  {canUpdate && (
                    <form onSubmit={handleAddMilestone} className="space-y-2">
                      <Input
                        value={mTitle}
                        onChange={(e) => setMTitle(e.target.value)}
                        required
                        placeholder={
                          locale === "fr" ? "Nouveau jalon..." : "New milestone..."
                        }
                      />
                      <div className="flex gap-2">
                        <Input
                          type="date"
                          value={mDue}
                          onChange={(e) => setMDue(e.target.value)}
                        />
                        <Button type="submit" size="sm">
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                    </form>
                  )}
                </div>

                <div className="space-y-4 lg:col-span-2">
                  {canUpdate && (
                    <form
                      onSubmit={handleAddTask}
                      className="grid gap-2 rounded-2xl border border-gray-100 bg-white p-4 sm:grid-cols-5 dark:border-gray-800 dark:bg-gray-900"
                    >
                      <Input
                        value={tTitle}
                        onChange={(e) => setTTitle(e.target.value)}
                        required
                        placeholder={
                          locale === "fr" ? "Nouvelle tâche..." : "New task..."
                        }
                        className="sm:col-span-2"
                      />
                      <select
                        value={tPriority}
                        onChange={(e) =>
                          setTPriority(e.target.value as ProjectTaskPriority)
                        }
                        className="h-10 rounded-lg border border-gray-300 bg-transparent px-2 text-xs dark:border-gray-700 dark:bg-gray-900"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="urgent">Urgent</option>
                      </select>
                      <Input
                        type="date"
                        value={tDue}
                        onChange={(e) => setTDue(e.target.value)}
                      />
                      <Button type="submit" size="sm" className="gap-1">
                        <Plus className="h-4 w-4" />
                        {locale === "fr" ? "Ajouter" : "Add"}
                      </Button>
                    </form>
                  )}
                  <div className="rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
                    <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                      {project.tasks.map((task) => (
                        <li
                          key={task.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                        >
                          <div className="flex items-center gap-3">
                            <CheckCircle2
                              className={cn(
                                "h-4 w-4",
                                task.status === "done"
                                  ? "text-success-600"
                                  : "text-gray-300",
                              )}
                            />
                            <div>
                              <div className="font-medium text-gray-900 dark:text-white">
                                {task.title}
                              </div>
                              <div className="text-xs text-gray-500">
                                {task.priority} • {task.due_date ?? "—"} •{" "}
                                {task.progress_percent}%
                              </div>
                            </div>
                          </div>
                          {canUpdate && (
                            <div className="flex items-center gap-2">
                              <select
                                value={task.status}
                                onChange={(e) =>
                                  void handleTaskStatus(
                                    task.id,
                                    e.target.value as ProjectTaskStatus,
                                  )
                                }
                                className="h-8 rounded-lg border border-gray-200 bg-transparent px-2 text-xs dark:border-gray-700"
                              >
                                <option value="todo">todo</option>
                                <option value="in_progress">in_progress</option>
                                <option value="review">review</option>
                                <option value="done">done</option>
                                <option value="blocked">blocked</option>
                              </select>
                              <button
                                type="button"
                                onClick={async () => {
                                  const u = await apiFetch<ProjectDetailItem>(
                                    `/projects/${projectId}/tasks/${task.id}`,
                                    { method: "DELETE" },
                                  );
                                  setProject(u);
                                }}
                                className="text-gray-400 hover:text-error-600"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {tab === "reports" && (
              <div className="space-y-6">
                {canUpdate && (
                  <form
                    onSubmit={handleAddReport}
                    className="grid gap-3 rounded-2xl border border-gray-100 bg-white p-4 sm:grid-cols-4 dark:border-gray-800 dark:bg-gray-900"
                  >
                    <Input
                      type="date"
                      value={rDate}
                      onChange={(e) => setRDate(e.target.value)}
                      required
                    />
                    <Input
                      value={rTitle}
                      onChange={(e) => setRTitle(e.target.value)}
                      required
                      placeholder={
                        locale === "fr" ? "Titre du rapport" : "Report title"
                      }
                    />
                    <select
                      value={rPhase}
                      onChange={(e) =>
                        setRPhase(e.target.value as ProjectReportPhase)
                      }
                      className="h-10 rounded-lg border border-gray-300 bg-transparent px-3 text-xs dark:border-gray-700 dark:bg-gray-900"
                    >
                      <option value="before">
                        {locale === "fr" ? "Avant" : "Before"}
                      </option>
                      <option value="during">
                        {locale === "fr" ? "Pendant" : "During"}
                      </option>
                      <option value="after">
                        {locale === "fr" ? "Après" : "After"}
                      </option>
                      <option value="general">
                        {locale === "fr" ? "Général" : "General"}
                      </option>
                    </select>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setRPhoto(e.target.files?.[0] ?? null)}
                      className="text-xs"
                    />
                    <Input
                      value={rSummary}
                      onChange={(e) => setRSummary(e.target.value)}
                      placeholder={
                        locale === "fr" ? "Résumé terrain..." : "Site summary..."
                      }
                      className="sm:col-span-3"
                    />
                    <Button type="submit" className="gap-1">
                      <Upload className="h-4 w-4" />
                      {locale === "fr" ? "Publier" : "Publish"}
                    </Button>
                  </form>
                )}

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {project.reports.map((r) => (
                    <div
                      key={r.id}
                      className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900"
                    >
                      {r.photo_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={r.photo_url}
                          alt={r.title}
                          className="h-44 w-full object-cover"
                        />
                      )}
                      <div className="p-4">
                        <div className="flex items-center justify-between">
                          <Badge variant="brand">{r.phase}</Badge>
                          <span className="text-xs text-gray-400">
                            {r.report_date}
                          </span>
                        </div>
                        <h3 className="mt-2 font-medium text-gray-900 dark:text-white">
                          {r.title}
                        </h3>
                        {r.summary && (
                          <p className="mt-1 text-xs text-gray-500">
                            {r.summary}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === "documents" && (
              <div className="space-y-6">
                {canUpdate && (
                  <form
                    onSubmit={handleUploadDocument}
                    className="grid gap-3 rounded-2xl border border-gray-100 bg-white p-4 sm:grid-cols-4 dark:border-gray-800 dark:bg-gray-900"
                  >
                    <Input
                      value={dTitle}
                      onChange={(e) => setDTitle(e.target.value)}
                      required
                      placeholder={
                        locale === "fr" ? "Titre du document" : "Document title"
                      }
                    />
                    <select
                      value={dCategory}
                      onChange={(e) =>
                        setDCategory(e.target.value as ProjectDocCategory)
                      }
                      className="h-10 rounded-lg border border-gray-300 bg-transparent px-3 text-xs dark:border-gray-700 dark:bg-gray-900"
                    >
                      <option value="plan">Plan</option>
                      <option value="permit">Permis</option>
                      <option value="quote">Devis</option>
                      <option value="contract">Contrat</option>
                      <option value="report">Rapport</option>
                      <option value="photo">Photo</option>
                      <option value="other">Autre</option>
                    </select>
                    <input
                      type="file"
                      required
                      onChange={(e) => setDFile(e.target.files?.[0] ?? null)}
                      className="text-xs"
                    />
                    <Button type="submit" className="gap-1">
                      <Upload className="h-4 w-4" />
                      {locale === "fr" ? "Téléverser" : "Upload"}
                    </Button>
                  </form>
                )}

                <div className="rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
                  <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                    {project.documents.map((doc) => (
                      <li
                        key={doc.id}
                        className="flex items-center justify-between px-5 py-3.5 text-sm"
                      >
                        <div>
                          <a
                            href={doc.download_url}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-brand-600 hover:underline dark:text-brand-300"
                          >
                            {doc.title}
                          </a>
                          <div className="text-xs text-gray-500">
                            {doc.category} • {doc.original_name}
                          </div>
                        </div>
                        {canUpdate && (
                          <button
                            type="button"
                            onClick={async () => {
                              const u = await apiFetch<ProjectDetailItem>(
                                `/projects/${projectId}/documents/${doc.id}`,
                                { method: "DELETE" },
                              );
                              setProject(u);
                            }}
                            className="text-gray-400 hover:text-error-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {project && (
        <ProjectFormModal
          open={showEdit}
          locale={locale}
          project={project}
          managers={users}
          onClose={() => setShowEdit(false)}
          onSaved={(saved) => {
            setProject(saved);
            setShowEdit(false);
          }}
        />
      )}
    </AppShell>
  );
}
