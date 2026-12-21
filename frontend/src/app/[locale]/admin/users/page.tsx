"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Archive, KeyRound, Plus, RotateCcw, Search, X } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch, ApiError, type AuthUser, type RoleInfo } from "@/lib/api";

export default function AdminUsersPage() {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const { hasPermission, user: currentUser } = useAuth();

  const [search, setSearch] = useState("");
  const [withArchived, setWithArchived] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<AuthUser | null>(null);
  const [archiveReason, setArchiveReason] = useState("");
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

  const { data: rolesRes } = useQuery<{ roles: RoleInfo[] }>({
    queryKey: ["roles"],
    queryFn: () => apiFetch("/roles"),
    enabled: hasPermission("roles.view"),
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

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">
              {t("admin.usersTitle")}
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {t("admin.usersDesc")}
            </p>
          </div>
          {hasPermission("users.create") && (
            <Button type="button" onClick={() => setShowCreate(true)}>
              <Plus className="h-4 w-4" />
              {t("admin.newUser")}
            </Button>
          )}
        </div>

        {feedback && <Alert variant="error">{feedback}</Alert>}

        <div className="rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
          {/* Barre de filtres */}
          <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 p-4 dark:border-gray-800">
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("common.search")}
                className="w-full rounded-lg border border-gray-200 bg-gray-50 py-2 pl-9 pr-3 text-sm text-gray-800 placeholder:text-gray-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              />
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-gray-600 dark:text-gray-300">
              <input
                type="checkbox"
                checked={withArchived}
                onChange={(e) => setWithArchived(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-brand-500 focus:ring-brand-500"
              />
              {t("admin.includeArchived")}
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-gray-100 bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:bg-gray-800/60 dark:text-gray-400">
                <tr>
                  <th className="px-5 py-3.5">{t("admin.name")}</th>
                  <th className="px-5 py-3.5">{t("admin.email")}</th>
                  <th className="px-5 py-3.5">{t("admin.roles")}</th>
                  <th className="px-5 py-3.5">2FA</th>
                  <th className="px-5 py-3.5">{t("common.status")}</th>
                  <th className="px-5 py-3.5 text-right">
                    {t("common.actions")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {isLoading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-10 text-center text-gray-400"
                    >
                      {t("common.loading")}
                    </td>
                  </tr>
                ) : (usersRes?.data ?? []).length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-10 text-center text-gray-400"
                    >
                      {t("common.noData")}
                    </td>
                  </tr>
                ) : (
                  (usersRes?.data ?? []).map((u) => (
                    <tr
                      key={u.id}
                      className="transition-colors hover:bg-gray-50 dark:hover:bg-gray-800/50"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700 dark:bg-brand-500/20 dark:text-brand-300">
                            {u.name.charAt(0).toUpperCase()}
                          </span>
                          <span className="font-medium text-gray-900 dark:text-white">
                            {u.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-gray-500 dark:text-gray-400">
                        {u.email}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap gap-1">
                          {u.roles.map((r) => (
                            <Badge key={r} variant="neutral">
                              {r}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge
                          variant={u.two_factor_enabled ? "success" : "warning"}
                        >
                          {u.two_factor_enabled ? "ON" : "OFF"}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5">
                        {u.deleted_at ? (
                          <Badge variant="error">{t("common.archived")}</Badge>
                        ) : u.is_active ? (
                          <Badge variant="success">{t("common.active")}</Badge>
                        ) : (
                          <Badge variant="neutral">
                            {t("common.inactive")}
                          </Badge>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex gap-1.5">
                          {!u.deleted_at &&
                            u.two_factor_enabled &&
                            hasPermission("users.reset_2fa") && (
                              <button
                                type="button"
                                title={t("admin.reset2fa")}
                                onClick={() => reset2faMutation.mutate(u.id)}
                                className="rounded-lg border border-gray-200 p-1.5 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                              </button>
                            )}
                          {!u.deleted_at &&
                            u.id !== currentUser?.id &&
                            hasPermission("users.archive") && (
                              <button
                                type="button"
                                title={t("admin.archive")}
                                onClick={() => setArchiveTarget(u)}
                                className="rounded-lg border border-error-500/30 p-1.5 text-error-500 transition-colors hover:bg-error-50 dark:hover:bg-error-500/10"
                              >
                                <Archive className="h-3.5 w-3.5" />
                              </button>
                            )}
                          {u.deleted_at && hasPermission("users.restore") && (
                            <button
                              type="button"
                              title={t("admin.restore")}
                              onClick={() => restoreMutation.mutate(u.id)}
                              className="rounded-lg border border-success-500/30 p-1.5 text-success-600 transition-colors hover:bg-success-50 dark:hover:bg-success-500/10"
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

        {/* Create User Modal */}
        {showCreate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-[1px]">
            <form
              onSubmit={handleCreate}
              className="w-full max-w-md space-y-4 rounded-2xl border border-gray-100 bg-white p-6 shadow-xl dark:border-gray-800 dark:bg-gray-900"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                  {t("admin.newUser")}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <Input
                required
                label={t("admin.name")}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              <Input
                required
                type="email"
                label={t("admin.email")}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
              <Input
                label={t("admin.phone")}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
              <Input
                required
                type="password"
                label={`${t("admin.password")} (min. 10, Aa1!)`}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  {t("admin.roles")}
                </label>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                  className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm text-gray-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
                >
                  {(rolesRes?.roles ?? []).map((r) => (
                    <option key={r.name} value={r.name}>
                      {r.labels.fr}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCreate(false)}
                >
                  {t("common.cancel")}
                </Button>
                <Button type="submit" isLoading={createMutation.isPending}>
                  {t("common.save")}
                </Button>
              </div>
            </form>
          </div>
        )}

        {/* Archive Reason Modal (RG-04) */}
        {archiveTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-[1px]">
            <div className="w-full max-w-md space-y-4 rounded-2xl border border-gray-100 bg-white p-6 shadow-xl dark:border-gray-800 dark:bg-gray-900">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                  {t("admin.archiveReasonTitle")}
                </h2>
                <button
                  type="button"
                  onClick={() => setArchiveTarget(null)}
                  className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {archiveTarget.name}
              </p>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  {t("admin.archiveReasonLabel")}
                </label>
                <textarea
                  required
                  rows={3}
                  value={archiveReason}
                  onChange={(e) => setArchiveReason(e.target.value)}
                  placeholder={t("admin.archiveReasonPlaceholder")}
                  className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm text-gray-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setArchiveTarget(null)}
                >
                  {t("common.cancel")}
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  isLoading={archiveMutation.isPending}
                  disabled={archiveReason.trim().length < 3}
                  onClick={() =>
                    archiveMutation.mutate({
                      id: archiveTarget.id,
                      reason: archiveReason.trim(),
                    })
                  }
                >
                  {t("common.confirm")}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
