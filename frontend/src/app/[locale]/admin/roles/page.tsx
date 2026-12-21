"use client";

import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Shield } from "lucide-react";
import { AppShell } from "@/components/app-shell";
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
      <div className="mx-auto max-w-6xl space-y-5">
        <div>
          <h1 className="text-2xl font-bold text-djk-black">
            {t("admin.rolesTitle")}
          </h1>
          <p className="text-sm text-djk-gray">{t("admin.rolesDesc")}</p>
        </div>

        {isLoading ? (
          <p className="py-8 text-center text-sm text-djk-gray">
            {t("common.loading")}
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {(data?.roles ?? []).map((role) => (
              <div
                key={role.id}
                className="rounded-xl border border-djk-border bg-white p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Shield className="h-4 w-4 text-djk-green" />
                    <h2 className="text-sm font-bold text-djk-black">
                      {role.labels[locale]}
                    </h2>
                  </div>
                  {role.two_factor_required && (
                    <span className="rounded-full bg-djk-gold-light px-2 py-0.5 text-[10px] font-bold text-djk-black">
                      2FA
                    </span>
                  )}
                </div>
                <p className="mt-1 font-mono text-[11px] text-djk-gray">
                  {role.name} • {role.permissions.length} permissions
                </p>
                <div className="mt-3 flex flex-wrap gap-1">
                  {role.permissions.slice(0, 12).map((p) => (
                    <span
                      key={p}
                      className="rounded bg-djk-gray-light px-1.5 py-0.5 font-mono text-[10px] text-djk-black"
                    >
                      {p}
                    </span>
                  ))}
                  {role.permissions.length > 12 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-semibold text-djk-gray">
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
