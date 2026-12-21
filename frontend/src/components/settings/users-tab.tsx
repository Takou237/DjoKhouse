"use client";

import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  KeyRound,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch, ApiError, type AuthUser, type RoleInfo } from "@/lib/api";

export function UsersTab() {
  const t = useTranslations();
  const locale = useLocale() === "en" ? "en" : "fr";
  const queryClient = useQueryClient();
  const { hasPermission, user: currentUser } = useAuth();

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [withArchived, setWithArchived] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<AuthUser | null>(null);
  const [archiveReason, setArchiveReason] = useState("");
  const [editTarget, setEditTarget] = useState<AuthUser | null>(null);
  const [editForm, setEditForm] = useState<{
    role: string;
    commercial_zone_id: string;
    service_location_id: string;
    project_id: string;
    direct_permissions: string[];
  }>({
    role: "assistant_admin",
    commercial_zone_id: "",
    service_location_id: "",
    project_id: "",
    direct_permissions: [],
  });
  const [feedback, setFeedback] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    job_title: "",
    password: "",
    role: "assistant_admin",
  });

  const { data: usersRes, isLoading } = useQuery<{ data: AuthUser[] }>({
    queryKey: ["users", search, withArchived],
    queryFn: () =>
      apiFetch(
        `/users?search=${encodeURIComponent(search)}&with_archived=${withArchived ? 1 : 0}`,
      ),
  });

  const { data: rolesRes } = useQuery<{ roles: RoleInfo[]; permissions: string[] }>({
    queryKey: ["roles"],
    queryFn: () => apiFetch("/roles"),
    enabled: hasPermission("roles.view"),
  });

  const { data: zonesRes } = useQuery<{ data?: Array<{ id: number; name: string }> } | Array<{ id: number; name: string }>>({
    queryKey: ["users-modal-zones"],
    queryFn: () => apiFetch("/commercial-zones"),
    enabled: Boolean(editTarget),
  });

  const { data: locationsRes } = useQuery<{ data?: Array<{ id: number; name: string }> } | Array<{ id: number; name: string }>>({
    queryKey: ["users-modal-locations"],
    queryFn: () => apiFetch("/map/service-locations"),
    enabled: Boolean(editTarget),
  });

  const { data: projectsRes } = useQuery<{ data?: Array<{ id: number; title?: string; name?: string }> } | Array<{ id: number; title?: string; name?: string }>>({
    queryKey: ["users-modal-projects"],
    queryFn: () => apiFetch("/projects?per_page=100"),
    enabled: Boolean(editTarget),
  });

  const updateAccessMutation = useMutation({
    mutationFn: () => {
      if (!editTarget) throw new Error("No user selected");
      return apiFetch(`/users/${editTarget.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          roles: [editForm.role],
          commercial_zone_id: editForm.commercial_zone_id
            ? Number(editForm.commercial_zone_id)
            : null,
          service_location_id: editForm.service_location_id
            ? Number(editForm.service_location_id)
            : null,
          project_id: editForm.project_id ? Number(editForm.project_id) : null,
          direct_permissions: editForm.direct_permissions,
        }),
      });
    },
    onSuccess: async () => {
      setEditTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (err) => {
      setFeedback(err instanceof ApiError ? err.message : t("common.offline"));
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch("/users", {
        method: "POST",
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          phone: form.phone || null,
          job_title: form.job_title || null,
          password: form.password,
          roles: [form.role],
        }),
      }),
    onSuccess: async () => {
      setShowCreate(false);
      setForm({
        name: "",
        email: "",
        phone: "",
        job_title: "",
        password: "",
        role: "assistant_admin",
      });
      await queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (err) => {
      setFeedback(err instanceof ApiError ? err.message : t("common.offline"));
    },
  });

  const archiveMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      apiFetch(`/users/${id}`, {
        method: "DELETE",
        body: JSON.stringify({ reason }),
      }),
    onSuccess: async () => {
      setArchiveTarget(null);
      setArchiveReason("");
      await queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (err) => {
      setFeedback(err instanceof ApiError ? err.message : t("common.offline"));
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/users/${id}/restore`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["users"] }),
  });

  const reset2faMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/users/${id}/reset-2fa`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["users"] }),
  });

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    createMutation.mutate();
  };

  const roles = rolesRes?.roles ?? [];
  const allPermissions = rolesRes?.permissions ?? [];
  const zones = Array.isArray(zonesRes) ? zonesRes : (zonesRes?.data ?? []);
  const locations = Array.isArray(locationsRes)
    ? locationsRes
    : (locationsRes?.data ?? []);
  const projects = Array.isArray(projectsRes)
    ? projectsRes
    : (projectsRes?.data ?? []);

  const openEditAccess = (u: AuthUser) => {
    setFeedback(null);
    setEditTarget(u);
    setEditForm({
      role: u.roles[0] ?? "assistant_admin",
      commercial_zone_id: u.commercial_zone_id ? String(u.commercial_zone_id) : "",
      service_location_id: u.service_location_id ? String(u.service_location_id) : "",
      project_id: u.project_id ? String(u.project_id) : "",
      direct_permissions: u.direct_permissions ?? [],
    });
  };

  const toggleDirectPerm = (perm: string) => {
    setEditForm((prev) => ({
      ...prev,
      direct_permissions: prev.direct_permissions.includes(perm)
        ? prev.direct_permissions.filter((p) => p !== perm)
        : [...prev.direct_permissions, perm],
    }));
  };

  const roleLabel = (name: string) =>
    roles.find((r) => r.name === name)?.labels[locale] ?? name;

  const users = (usersRes?.data ?? []).filter((u) =>
    roleFilter ? u.roles.includes(roleFilter) : true,
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
            {t("admin.usersTitle")}
          </h2>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
            {t("admin.usersDesc")}
          </p>
        </div>
      </div>

      {feedback && <Alert variant="error">{feedback}</Alert>}

      {/* Filter toolbar (PEKEGNO style) */}
      <div className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
        <div className="grid gap-3 md:grid-cols-[1fr_220px_auto_auto] md:items-end">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-gray-600 dark:text-gray-400">
              {locale === "fr" ? "Recherche" : "Search"}
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("admin.searchUsers")}
                className="pl-10"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-gray-600 dark:text-gray-400">
              {locale === "fr" ? "Rôle" : "Role"}
            </label>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-800 focus:border-brand-400 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
            >
              <option value="">{locale === "fr" ? "Tous les rôles" : "All roles"}</option>
              {roles.map((r) => (
                <option key={r.name} value={r.name}>
                  {r.labels[locale]}
                </option>
              ))}
            </select>
          </div>

          <label className="flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-gray-200 px-3 text-xs font-medium text-gray-600 dark:border-gray-700 dark:text-gray-300">
            <input
              type="checkbox"
              checked={withArchived}
              onChange={(e) => setWithArchived(e.target.checked)}
              className="rounded border-gray-300 text-brand-600 focus:ring-brand-500"
            />
            {t("admin.showArchived")}
          </label>

          {hasPermission("users.create") && (
            <Button onClick={() => setShowCreate(true)} className="h-11 gap-2">
              <Plus className="h-4 w-4" />
              {locale === "fr" ? "Créer" : "Create"}
            </Button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-100 bg-gray-50/70 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:border-gray-800 dark:bg-gray-950/50 dark:text-gray-400">
              <tr>
                <th className="px-5 py-3.5">{locale === "fr" ? "Nom" : "Name"}</th>
                <th className="px-5 py-3.5">Email</th>
                <th className="px-5 py-3.5">{locale === "fr" ? "Téléphone" : "Phone"}</th>
                <th className="px-5 py-3.5">{locale === "fr" ? "Rôle" : "Role"}</th>
                <th className="px-5 py-3.5">{locale === "fr" ? "Statut" : "Status"}</th>
                <th className="px-5 py-3.5 text-right">{locale === "fr" ? "Actions" : "Actions"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-gray-400">
                    {t("common.loading")}
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-gray-400">
                    {locale === "fr" ? "Aucun utilisateur trouvé." : "No users found."}
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr
                    key={u.id}
                    className="transition hover:bg-gray-50/70 dark:hover:bg-gray-800/40"
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-gray-900 dark:text-white">{u.name}</p>
                      {u.job_title && (
                        <p className="text-xs text-gray-400">{u.job_title}</p>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-gray-600 dark:text-gray-300">{u.email}</td>
                    <td className="px-5 py-3.5 text-gray-600 dark:text-gray-300">
                      {u.phone ?? "—"}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {u.roles.map((r) => (
                          <Badge key={r} variant="brand">
                            {roleLabel(r)}
                          </Badge>
                        ))}
                        {(u.direct_permissions?.length ?? 0) > 0 && (
                          <Badge variant="warning">
                            +{u.direct_permissions?.length} perm.
                          </Badge>
                        )}
                      </div>
                      {(u.commercial_zone_name || u.service_location_name || u.project_name) && (
                        <p className="mt-1 text-xs text-gray-400">
                          {[u.commercial_zone_name, u.service_location_name, u.project_name]
                            .filter(Boolean)
                            .join(" • ")}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      {u.deleted_at ? (
                        <Badge variant="error">{t("admin.archived")}</Badge>
                      ) : u.is_active ? (
                        <Badge variant="success">{t("admin.active")}</Badge>
                      ) : (
                        <Badge variant="neutral">{t("admin.inactive")}</Badge>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        {!u.deleted_at && hasPermission("users.update") && (
                          <button
                            type="button"
                            onClick={() => openEditAccess(u)}
                            title={
                              locale === "fr"
                                ? "Accès & rattachements"
                                : "Access & assignments"
                            }
                            className="rounded-lg p-1.5 text-gray-400 hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-brand-500/15 dark:hover:text-brand-300"
                          >
                            <SlidersHorizontal className="h-4 w-4" />
                          </button>
                        )}
                        {!u.deleted_at && hasPermission("users.reset_2fa") && (
                          <button
                            type="button"
                            onClick={() => reset2faMutation.mutate(u.id)}
                            title={t("admin.reset2fa")}
                            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
                          >
                            <KeyRound className="h-4 w-4" />
                          </button>
                        )}
                        {!u.deleted_at &&
                          hasPermission("users.archive") &&
                          u.id !== currentUser?.id && (
                            <button
                              type="button"
                              onClick={() => setArchiveTarget(u)}
                              title={t("admin.archive")}
                              className="rounded-lg p-1.5 text-gray-400 hover:bg-error-50 hover:text-error-600 dark:hover:bg-error-500/15"
                            >
                              <Archive className="h-4 w-4" />
                            </button>
                          )}
                        {u.deleted_at && hasPermission("users.restore") && (
                          <button
                            type="button"
                            onClick={() => restoreMutation.mutate(u.id)}
                            title={t("admin.restore")}
                            className="rounded-lg p-1.5 text-brand-600 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-500/15"
                          >
                            <RotateCcw className="h-4 w-4" />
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

      {/* Create user modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-gray-100 bg-white p-6 shadow-xl dark:border-gray-800 dark:bg-gray-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                {t("admin.createUser")}
              </h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {t("admin.fullName")} *
                </label>
                <Input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    Email *
                  </label>
                  <Input
                    required
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    {t("admin.phone")}
                  </label>
                  <Input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    {t("admin.jobTitle")}
                  </label>
                  <Input
                    value={form.job_title}
                    onChange={(e) => setForm({ ...form, job_title: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    {t("admin.role")} *
                  </label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                  >
                    {roles.map((r) => (
                      <option key={r.name} value={r.name}>
                        {r.labels[locale]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  {t("auth.password")} *
                </label>
                <Input
                  required
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Min 10 caractères (Maj/Min/Chiffre/Symbole)"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>
                  {locale === "fr" ? "Annuler" : "Cancel"}
                </Button>
                <Button type="submit" isLoading={createMutation.isPending}>
                  {t("admin.createUser")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit access & assignments modal (§ 11.5) */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-gray-100 bg-white p-6 shadow-xl dark:border-gray-800 dark:bg-gray-900">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  {locale === "fr"
                    ? `Accès & rattachements — ${editTarget.name}`
                    : `Access & assignments — ${editTarget.name}`}
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {editTarget.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    {t("admin.role")}
                  </label>
                  <select
                    value={editForm.role}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, role: e.target.value }))
                    }
                    className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                  >
                    {roles.map((r) => (
                      <option key={r.name} value={r.name}>
                        {r.labels[locale]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    {locale === "fr" ? "Zone commerciale" : "Commercial zone"}
                  </label>
                  <select
                    value={editForm.commercial_zone_id}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        commercial_zone_id: e.target.value,
                      }))
                    }
                    className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                  >
                    <option value="">—</option>
                    {zones.map((z) => (
                      <option key={z.id} value={String(z.id)}>
                        {z.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    {locale === "fr" ? "Agence / Site" : "Agency / Site"}
                  </label>
                  <select
                    value={editForm.service_location_id}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        service_location_id: e.target.value,
                      }))
                    }
                    className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                  >
                    <option value="">—</option>
                    {locations.map((loc) => (
                      <option key={loc.id} value={String(loc.id)}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                    {locale === "fr" ? "Projet rattaché" : "Assigned project"}
                  </label>
                  <select
                    value={editForm.project_id}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, project_id: e.target.value }))
                    }
                    className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                  >
                    <option value="">—</option>
                    {projects.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        {p.title ?? p.name ?? `#${p.id}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    {locale === "fr"
                      ? "Permissions directes additionnelles (hors rôle)"
                      : "Additional direct permissions (outside role)"}
                  </label>
                  <span className="text-xs text-gray-400">
                    {editForm.direct_permissions.length}
                  </span>
                </div>
                <div className="max-h-56 overflow-y-auto rounded-xl border border-gray-200 p-3 dark:border-gray-700">
                  <div className="grid gap-2 sm:grid-cols-2">
                    {allPermissions.map((perm) => (
                      <label
                        key={perm}
                        className="flex cursor-pointer items-center gap-2 text-xs text-gray-700 dark:text-gray-300"
                      >
                        <input
                          type="checkbox"
                          checked={editForm.direct_permissions.includes(perm)}
                          onChange={() => toggleDirectPerm(perm)}
                          className="h-3.5 w-3.5 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                        />
                        <span className="font-mono">{perm}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditTarget(null)}
                >
                  {locale === "fr" ? "Annuler" : "Cancel"}
                </Button>
                <Button
                  type="button"
                  isLoading={updateAccessMutation.isPending}
                  onClick={() => updateAccessMutation.mutate()}
                >
                  {locale === "fr" ? "Enregistrer" : "Save"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Archive modal */}
      {archiveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-gray-100 bg-white p-6 shadow-xl dark:border-gray-800 dark:bg-gray-900">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              {t("admin.archive")} — {archiveTarget.name}
            </h3>
            <Input
              required
              minLength={3}
              value={archiveReason}
              onChange={(e) => setArchiveReason(e.target.value)}
              placeholder={t("admin.archiveReason")}
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setArchiveTarget(null);
                  setArchiveReason("");
                }}
              >
                {locale === "fr" ? "Annuler" : "Cancel"}
              </Button>
              <Button
                type="button"
                isLoading={archiveMutation.isPending}
                onClick={() =>
                  archiveMutation.mutate({
                    id: archiveTarget.id,
                    reason: archiveReason,
                  })
                }
              >
                {t("admin.archive")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
