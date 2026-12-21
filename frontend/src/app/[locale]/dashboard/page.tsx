"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { FileClock, Shield, ShieldCheck, Users } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";

export default function DashboardPage() {
  const t = useTranslations();
  const locale = useLocale();
  const { user, hasPermission } = useAuth();

  const links = [
    {
      href: `/${locale}/admin/users`,
      label: t("admin.usersTitle"),
      desc: t("admin.usersDesc"),
      icon: Users,
      show: hasPermission("users.view"),
    },
    {
      href: `/${locale}/admin/roles`,
      label: t("admin.rolesTitle"),
      desc: t("admin.rolesDesc"),
      icon: Shield,
      show: hasPermission("roles.view"),
    },
    {
      href: `/${locale}/admin/audit-logs`,
      label: t("admin.auditTitle"),
      desc: t("admin.auditDesc"),
      icon: FileClock,
      show: hasPermission("audit.view"),
    },
  ].filter((l) => l.show);

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-djk-black">
            {t("dashboard.title")}
          </h1>
          <p className="text-sm text-djk-gray">{t("dashboard.subtitle")}</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-djk-border bg-white p-5">
            <p className="text-xs font-semibold uppercase text-djk-gray">
              {t("dashboard.signedInAs")}
            </p>
            <p className="mt-1 text-lg font-bold text-djk-black">
              {user?.name}
            </p>
            <p className="text-xs text-djk-gray">{user?.email}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {user?.roles.map((r) => (
                <span
                  key={r}
                  className="rounded-full bg-djk-green-light px-2.5 py-0.5 text-xs font-semibold text-djk-green"
                >
                  {r}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-djk-border bg-white p-5">
            <p className="text-xs font-semibold uppercase text-djk-gray">
              {t("dashboard.securityStatus")}
            </p>
            <div className="mt-2 flex items-center gap-2 text-sm font-semibold text-djk-green">
              <ShieldCheck className="h-5 w-5" />
              {user?.two_factor_enabled
                ? t("auth.twoFactorEnabled")
                : t("auth.twoFactorRequired")}
            </div>
            <p className="mt-2 text-xs text-djk-gray">
              {t("common.currency")} • {t("common.timezone")}
            </p>
          </div>
        </div>

        {links.length > 0 && (
          <div>
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-djk-gray">
              {t("dashboard.quickAccess")}
            </h2>
            <div className="grid gap-4 sm:grid-cols-3">
              {links.map(({ href, label, desc, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className="rounded-xl border border-djk-border bg-white p-5 transition hover:border-djk-green hover:shadow-sm"
                >
                  <Icon className="h-5 w-5 text-djk-green" />
                  <h3 className="mt-3 text-sm font-bold text-djk-black">
                    {label}
                  </h3>
                  <p className="mt-1 text-xs text-djk-gray">{desc}</p>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
