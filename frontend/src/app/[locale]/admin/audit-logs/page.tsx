"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/app-shell";
import { apiFetch, type AuditLogEntry } from "@/lib/api";
import { formatDoualaDate } from "@/lib/utils";

export default function AdminAuditLogsPage() {
  const t = useTranslations();
  const locale = useLocale() === "en" ? "en" : "fr";
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<AuditLogEntry | null>(null);

  const { data, isLoading } = useQuery<{ data: AuditLogEntry[] }>({
    queryKey: ["audit-logs", search],
    queryFn: () =>
      apiFetch(`/audit-logs?search=${encodeURIComponent(search)}&per_page=50`),
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-5">
        <div>
          <h1 className="text-2xl font-bold text-djk-black">
            {t("admin.auditTitle")}
          </h1>
          <p className="text-sm text-djk-gray">{t("admin.auditDesc")}</p>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("common.search")}
          className="w-full max-w-xs rounded-lg border border-djk-border bg-white px-3 py-2 text-sm outline-none focus:border-djk-green"
        />

        <div className="overflow-x-auto rounded-xl border border-djk-border bg-white">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-djk-gray-light text-xs font-semibold uppercase text-djk-gray">
              <tr>
                <th className="px-4 py-3">{t("admin.date")}</th>
                <th className="px-4 py-3">{t("admin.event")}</th>
                <th className="px-4 py-3">{t("admin.description")}</th>
                <th className="px-4 py-3">{t("admin.actor")}</th>
                <th className="px-4 py-3">{t("admin.ip")}</th>
                <th className="px-4 py-3 text-right">{t("admin.details")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-djk-border">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-djk-gray">
                    {t("common.loading")}
                  </td>
                </tr>
              ) : (data?.data ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-djk-gray">
                    {t("common.noData")}
                  </td>
                </tr>
              ) : (
                (data?.data ?? []).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-djk-gray">
                      {log.created_at
                        ? formatDoualaDate(log.created_at, locale, true)
                        : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-djk-green-light px-2 py-0.5 font-mono text-[11px] font-semibold text-djk-green">
                        {log.event ?? log.log_name}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-djk-black">
                      {log.description}
                    </td>
                    <td className="px-4 py-3 text-xs text-djk-gray">
                      {log.causer ? log.causer.name : "System"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-djk-gray">
                      {log.ip_address ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelected(log)}
                        className="rounded border border-djk-border px-2 py-1 text-xs font-medium hover:bg-djk-gray-light"
                      >
                        JSON
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {selected && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-lg">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold text-djk-black">
                  #{selected.id} — {selected.event}
                </h2>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded border border-djk-border px-2.5 py-1 text-xs"
                >
                  {t("common.cancel")}
                </button>
              </div>
              <pre className="max-h-96 overflow-auto rounded-lg bg-djk-black p-4 text-xs text-green-300">
                {JSON.stringify(selected.properties, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
