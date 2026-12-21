"use client";

import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Shield } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { apiFetch, type RoleInfo } from "@/lib/api";

export default function AdminRolesPage() {
  const t = useTranslations();
  const locale = useLocale() === "en" ? "en" : "fr";

  const { data, isLoading } = useQuery<{
    roles: RoleInfo[];
    permissions: string[];
  }>({
    queryKey: ["roles"],
    queryFn: () => apiFetch("/roles"),
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">
            {t("admin.rolesTitle")}
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {t("admin.rolesDesc")}
          </p>
        </div>

        {isLoading ? (
          <div className="rounded-2xl border border-gray-100 bg-white py-12 text-center text-sm text-gray-400 dark:border-gray-800 dark:bg-gray-900">
            {t("common.loading")}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {(data?.roles ?? []).map((role) => (
              <div
                key={role.id}
                className="rounded-2xl border border-gray-100 bg-white p-5 transition-colors hover:border-brand-200 dark:border-gray-800 dark:bg-gray-900 dark:hover:border-brand-500/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
                      <Shield className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                        {role.labels[locale]}
                      </h2>
                      <p className="mt-0.5 font-mono text-[11px] text-gray-400">
                        {role.name} • {role.permissions.length} permissions
                      </p>
                    </div>
                  </div>
                  {role.two_factor_required && (
                    <Badge variant="warning">2FA</Badge>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {role.permissions.slice(0, 12).map((p) => (
                    <span
                      key={p}
                      className="rounded-md bg-gray-100 px-2 py-0.5 font-mono text-[11px] text-gray-600 dark:bg-gray-800 dark:text-gray-300"
                    >
                      {p}
                    </span>
                  ))}
                  {role.permissions.length > 12 && (
                    <span className="px-2 py-0.5 text-[11px] font-semibold text-gray-400">
                      +{role.permissions.length - 12}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
