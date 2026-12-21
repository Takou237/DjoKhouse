"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowRight,
  Building2,
  Clock,
  FileClock,
  FolderKanban,
  Settings,
  Shield,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";

export default function DashboardPage() {
  const t = useTranslations();
  const locale = useLocale();
  const { user, hasPermission } = useAuth();

  const links = [
    {
      href: `/${locale}/properties`,
      label: t("properties.title"),
      desc: t("properties.subtitle"),
      icon: Building2,
      tone: "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500",
      show: hasPermission("properties.view") || hasPermission("properties.view_assigned"),
    },
    {
      href: `/${locale}/projects`,
      label: t("projects.title"),
      desc: t("projects.subtitle"),
      icon: FolderKanban,
      tone: "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300",
      show: hasPermission("projects.view") || hasPermission("projects.view_assigned"),
    },
    {
      href: `/${locale}/admin/users`,
      label: t("admin.usersTitle"),
      desc: t("admin.usersDesc"),
      icon: Users,
      tone: "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300",
      show: hasPermission("users.view"),
    },
    {
      href: `/${locale}/admin/roles`,
      label: t("admin.rolesTitle"),
      desc: t("admin.rolesDesc"),
      icon: Shield,
      tone: "bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-warning-500",
      show: hasPermission("roles.view"),
    },
    {
      href: `/${locale}/admin/audit-logs`,
      label: t("admin.auditTitle"),
      desc: t("admin.auditDesc"),
      icon: FileClock,
      tone: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200",
      show: hasPermission("audit.view"),
    },
    {
      href: `/${locale}/admin/settings`,
      label: t("settings.title"),
      desc: t("settings.subtitle"),
      icon: Settings,
      tone: "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300",
      show: hasPermission("settings.view") || hasPermission("settings.manage"),
    },
  ].filter((l) => l.show);

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">
            {t("dashboard.title")}
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {t("dashboard.subtitle")}
          </p>
        </div>

        {/* StatCards style PEKEGNO */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
                <UserRound className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  {t("dashboard.signedInAs")}
                </p>
                <p className="truncate text-lg font-bold text-gray-900 dark:text-white">
                  {user?.name}
                </p>
                <p className="truncate text-xs text-gray-400">{user?.email}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {user?.roles.map((r) => (
                <Badge key={r} variant="brand">
                  {r}
                </Badge>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  {t("dashboard.securityStatus")}
                </p>
                <p className="truncate text-lg font-bold text-gray-900 dark:text-white">
                  {user?.two_factor_enabled
                    ? t("auth.twoFactorEnabled")
                    : t("auth.twoFactorRequired")}
                </p>
                <p className="text-xs text-gray-400">2FA TOTP</p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 sm:col-span-2 lg:col-span-1 dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-warning-500">
                <Clock className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  {t("common.currency")}
                </p>
                <p className="truncate text-lg font-bold text-gray-900 dark:text-white">
                  FCFA (XAF)
                </p>
                <p className="truncate text-xs text-gray-400">
                  {t("common.timezone")}
                </p>
              </div>
            </div>
          </div>
        </div>

        {links.length > 0 && (
          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
              {t("dashboard.quickAccess")}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {links.map(({ href, label, desc, icon: Icon, tone }) => (
                <Link
                  key={href}
                  href={href}
                  className="group rounded-2xl border border-gray-100 bg-white p-5 transition-all hover:border-brand-200 hover:shadow-sm dark:border-gray-800 dark:bg-gray-900 dark:hover:border-brand-500/40"
                >
                  <div className="flex items-start justify-between">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-lg ${tone}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <ArrowRight className="h-4 w-4 text-gray-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-500" />
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-gray-900 dark:text-white">
                    {label}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
                    {desc}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
