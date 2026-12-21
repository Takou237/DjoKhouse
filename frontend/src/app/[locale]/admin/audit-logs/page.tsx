"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">
            {t("admin.auditTitle")}
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {t("admin.auditDesc")}
          </p>
        </div>

        <div className="rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
          <div className="border-b border-gray-100 p-4 dark:border-gray-800">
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
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-gray-100 bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:bg-gray-800/60 dark:text-gray-400">
                <tr>
                  <th className="px-5 py-3.5">{t("admin.date")}</th>
                  <th className="px-5 py-3.5">{t("admin.event")}</th>
                  <th className="px-5 py-3.5">{t("admin.description")}</th>
                  <th className="px-5 py-3.5">{t("admin.actor")}</th>
                  <th className="px-5 py-3.5">{t("admin.ip")}</th>
                  <th className="px-5 py-3.5 text-right">
                    {t("admin.details")}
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
                ) : (data?.data ?? []).length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-10 text-center text-gray-400"
                    >
                      {t("common.noData")}
                    </td>
                  </tr>
                ) : (
                  (data?.data ?? []).map((log) => (
                    <tr
                      key={log.id}
                      className="transition-colors hover:bg-gray-50 dark:hover:bg-gray-800/50"
                    >
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-gray-500 dark:text-gray-400">
                        {log.created_at
                          ? formatDoualaDate(log.created_at, locale, true)
                          : "—"}
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge variant="brand" className="font-mono text-[11px]">
                          {log.event ?? log.log_name}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-gray-800 dark:text-gray-200">
                        {log.description}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-gray-500 dark:text-gray-400">
                        {log.causer ? log.causer.name : "System"}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-gray-500 dark:text-gray-400">
                        {log.ip_address ?? "—"}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setSelected(log)}
                        >
                          JSON
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {selected && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-[1px]">
            <div className="w-full max-w-xl rounded-2xl border border-gray-100 bg-white p-6 shadow-xl dark:border-gray-800 dark:bg-gray-900">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                  #{selected.id} — {selected.event}
                </h2>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <pre className="max-h-96 overflow-auto rounded-xl bg-gray-950 p-4 text-xs text-brand-300">
                {JSON.stringify(selected.properties, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
