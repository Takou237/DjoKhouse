"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Archive, KeyRound, Plus, RotateCcw } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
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
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-djk-black">
              {t("admin.usersTitle")}
            </h1>
            <p className="text-sm text-djk-gray">{t("admin.usersDesc")}</p>
          </div>
          {hasPermission("users.create") && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-djk-green px-4 py-2 text-sm font-semibold text-white hover:bg-djk-green/90"
            >
              <Plus className="h-4 w-4" />
              {t("admin.newUser")}
            </button>
          )}
        </div>

        {feedback && (
          <div className="rounded-lg border border-djk-red/30 bg-djk-red-light px-4 py-2 text-sm text-djk-red">
            {feedback}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("common.search")}
            className="w-full max-w-xs rounded-lg border border-djk-border bg-white px-3 py-2 text-sm outline-none focus:border-djk-green"
          />
          <label className="inline-flex items-center gap-2 text-xs font-medium text-djk-gray">
            <input
              type="checkbox"
              checked={withArchived}
              onChange={(e) => setWithArchived(e.target.checked)}
            />
            {t("admin.includeArchived")}
          </label>
        </div>

        <div className="overflow-x-auto rounded-xl border border-djk-border bg-white">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="bg-djk-gray-light text-xs font-semibold uppercase text-djk-gray">
              <tr>
                <th className="px-4 py-3">{t("admin.name")}</th>
                <th className="px-4 py-3">{t("admin.email")}</th>
                <th className="px-4 py-3">{t("admin.roles")}</th>
                <th className="px-4 py-3">2FA</th>
                <th className="px-4 py-3">{t("common.status")}</th>
                <th className="px-4 py-3 text-right">{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-djk-border">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-djk-gray">
                    {t("common.loading")}
                  </td>
                </tr>
              ) : (usersRes?.data ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-djk-gray">
                    {t("common.noData")}
                  </td>
                </tr>
              ) : (
                (usersRes?.data ?? []).map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-medium text-djk-black">
                      {u.name}
                    </td>
                    <td className="px-4 py-3 text-djk-gray">{u.email}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {u.roles.map((r) => (
                          <span
                            key={r}
                            className="rounded bg-djk-gray-light px-2 py-0.5 text-xs font-semibold text-djk-black"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          u.two_factor_enabled
                            ? "bg-djk-green-light text-djk-green"
                            : "bg-djk-gold-light text-djk-black"
                        }`}
                      >
                        {u.two_factor_enabled ? "ON" : "OFF"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {u.deleted_at ? (
                        <span className="rounded-full bg-djk-red-light px-2 py-0.5 text-xs font-semibold text-djk-red">
                          {t("common.archived")}
                        </span>
                      ) : u.is_active ? (
                        <span className="rounded-full bg-djk-green-light px-2 py-0.5 text-xs font-semibold text-djk-green">
                          {t("common.active")}
                        </span>
                      ) : (
                        <span className="rounded-full bg-djk-gray-light px-2 py-0.5 text-xs font-semibold text-djk-gray">
                          {t("common.inactive")}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        {!u.deleted_at &&
                          u.two_factor_enabled &&
                          hasPermission("users.reset_2fa") && (
                            <button
                              type="button"
                              title={t("admin.reset2fa")}
                              onClick={() => reset2faMutation.mutate(u.id)}
                              className="rounded border border-djk-border p-1.5 text-djk-gray hover:text-djk-black"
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
                              className="rounded border border-djk-red/40 p-1.5 text-djk-red hover:bg-djk-red-light"
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                          )}
                        {u.deleted_at && hasPermission("users.restore") && (
                          <button
                            type="button"
                            title={t("admin.restore")}
                            onClick={() => restoreMutation.mutate(u.id)}
                            className="rounded border border-djk-green/40 p-1.5 text-djk-green hover:bg-djk-green-light"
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

        {/* Create User Modal */}
        {showCreate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <form
              onSubmit={handleCreate}
              className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-lg"
            >
              <h2 className="text-lg font-bold text-djk-black">
                {t("admin.newUser")}
              </h2>
              <input
                required
                placeholder={t("admin.name")}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-lg border border-djk-border px-3 py-2 text-sm"
              />
              <input
                required
                type="email"
                placeholder={t("admin.email")}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-lg border border-djk-border px-3 py-2 text-sm"
              />
              <input
                placeholder={t("admin.phone")}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-lg border border-djk-border px-3 py-2 text-sm"
              />
              <input
                required
                type="password"
                placeholder={`${t("admin.password")} (min. 10, Aa1!)`}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full rounded-lg border border-djk-border px-3 py-2 text-sm"
              />
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="w-full rounded-lg border border-djk-border px-3 py-2 text-sm"
              >
                {(rolesRes?.roles ?? []).map((r) => (
                  <option key={r.name} value={r.name}>
                    {r.labels.fr}
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-djk-border px-4 py-2 text-sm"
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-djk-green px-4 py-2 text-sm font-semibold text-white"
                >
                  {t("common.save")}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Archive Reason Modal (RG-04) */}
        {archiveTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-lg">
              <h2 className="text-lg font-bold text-djk-black">
                {t("admin.archiveReasonTitle")}
              </h2>
              <p className="text-sm text-djk-gray">{archiveTarget.name}</p>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  {t("admin.archiveReasonLabel")}
                </label>
                <textarea
                  required
                  rows={3}
                  value={archiveReason}
                  onChange={(e) => setArchiveReason(e.target.value)}
                  placeholder={t("admin.archiveReasonPlaceholder")}
                  className="w-full rounded-lg border border-djk-border px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setArchiveTarget(null)}
                  className="rounded-lg border border-djk-border px-4 py-2 text-sm"
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="button"
                  disabled={archiveReason.trim().length < 3}
                  onClick={() =>
                    archiveMutation.mutate({
                      id: archiveTarget.id,
                      reason: archiveReason.trim(),
                    })
                  }
                  className="rounded-lg bg-djk-red px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {t("common.confirm")}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
