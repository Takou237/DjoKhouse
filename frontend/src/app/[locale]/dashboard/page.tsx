"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Building2,
  CalendarClock,
  FileClock,
  FileSignature,
  FolderKanban,
  Landmark,
  Settings,
  Smartphone,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { apiFetch, type DashboardKpisResponse } from "@/lib/api";

const PIE_COLORS = ["#007a33", "#12b76a", "#f79009", "#2e90fa", "#f04438", "#667085"];

function formatXaf(amount: number, locale: string): string {
  return `${new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-US").format(
    Math.round(amount)
  )} FCFA`;
}

function formatCompactXaf(amount: number): string {
  if (Math.abs(amount) >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(1)}M`;
  }
  if (Math.abs(amount) >= 1_000) {
    return `${Math.round(amount / 1_000)}k`;
  }
  return `${amount}`;
}

export default function DashboardPage() {
  const t = useTranslations();
  const locale = useLocale();
  const { user, hasPermission } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ["dashboard-kpis"],
    queryFn: () => apiFetch<DashboardKpisResponse>("/api/v1/dashboard/kpis"),
  });

  const scope = data?.permissions_scope;
  const kpis = data?.kpis;
  const hasCashflowData =
    data?.monthly_cashflow.some((m) => m.income_xaf > 0 || m.expense_xaf > 0) ?? false;

  const pieData = (data?.category_breakdown ?? []).map((item) => ({
    name: locale === "fr" ? item.name_fr : item.name_en,
    value: item.total_xaf,
    type: item.type,
  }));

  const quickLinks = [
    {
      href: `/${locale}/properties`,
      label: t("properties.title"),
      desc: t("properties.subtitle"),
      icon: Building2,
      tone: "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500",
      show: hasPermission("properties.view") || hasPermission("properties.view_assigned"),
    },
    {
      href: `/${locale}/clients`,
      label: t("clients.title"),
      desc: t("clients.subtitle"),
      icon: Users,
      tone: "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300",
      show: hasPermission("clients.view") || hasPermission("clients.view_assigned"),
    },
    {
      href: `/${locale}/projects`,
      label: t("projects.title"),
      desc: t("projects.subtitle"),
      icon: FolderKanban,
      tone: "bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-warning-500",
      show: hasPermission("projects.view") || hasPermission("projects.view_assigned"),
    },
    {
      href: `/${locale}/contracts`,
      label: t("contracts.title"),
      desc: t("contracts.subtitle"),
      icon: FileSignature,
      tone: "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300",
      show: hasPermission("contracts.view") || hasPermission("contracts.view_assigned"),
    },
    {
      href: `/${locale}/treasury`,
      label: t("treasury.title"),
      desc: t("treasury.subtitle"),
      icon: Wallet,
      tone: "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500",
      show: hasPermission("transactions.view") || hasPermission("accounts.view"),
    },
    {
      href: `/${locale}/admin/settings`,
      label: t("settings.title"),
      desc: t("settings.subtitle"),
      icon: Settings,
      tone: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200",
      show:
        hasPermission("settings.view") ||
        hasPermission("settings.manage") ||
        hasPermission("users.view") ||
        hasPermission("roles.view"),
    },
    {
      href: `/${locale}/admin/audit-logs`,
      label: t("admin.auditTitle"),
      desc: t("admin.auditDesc"),
      icon: FileClock,
      tone: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200",
      show: hasPermission("audit.view"),
    },
  ].filter((l) => l.show);

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">
              {t("dashboard.title")}
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {t("dashboard.subtitle")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="brand">
              <UserRound className="mr-1 h-3 w-3" />
              {user?.name}
            </Badge>
            {user?.roles.map((r) => (
              <Badge key={r} variant="neutral">
                {r}
              </Badge>
            ))}
          </div>
        </div>

        {/* KPI StatCards */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {scope?.finance ? (
            <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500">
                  <Wallet className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    {t("dashboard.totalBalance")}
                  </p>
                  <p className="truncate text-lg font-bold text-gray-900 dark:text-white">
                    {isLoading ? "—" : formatXaf(kpis?.total_balance_xaf ?? 0, locale)}
                  </p>
                  <p className="truncate text-xs text-gray-400">
                    +{formatCompactXaf(kpis?.income_xaf ?? 0)} / -{formatCompactXaf(kpis?.expense_xaf ?? 0)}
                  </p>
                </div>
              </div>
            </div>
          ) : (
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
            </div>
          )}

          <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
                <Building2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  {t("dashboard.occupancyRate")}
                </p>
                <p className="truncate text-lg font-bold text-gray-900 dark:text-white">
                  {isLoading ? "—" : `${kpis?.occupancy_rate ?? 0}%`}
                </p>
                <p className="truncate text-xs text-gray-400">
                  {kpis?.rented_properties ?? 0}/{kpis?.total_properties ?? 0}{" "}
                  {t("dashboard.rented")}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-warning-500">
                <FolderKanban className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  {t("dashboard.activeProjects")}
                </p>
                <p className="truncate text-lg font-bold text-gray-900 dark:text-white">
                  {isLoading ? "—" : (kpis?.projects_in_progress ?? 0)}
                </p>
                <p className="truncate text-xs text-gray-400">
                  {kpis?.projects_completed ?? 0} {t("dashboard.completed")}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200">
                <Users className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  {t("dashboard.totalClients")}
                </p>
                <p className="truncate text-lg font-bold text-gray-900 dark:text-white">
                  {isLoading ? "—" : (kpis?.total_clients ?? 0)}
                </p>
                <p className="truncate text-xs text-gray-400">FCFA (XAF)</p>
              </div>
            </div>
          </div>
        </div>

        {/* Finance Charts (only for authorized roles) */}
        {scope?.finance && (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-gray-100 bg-white p-5 lg:col-span-2 dark:border-gray-800 dark:bg-gray-900">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                  {t("dashboard.cashflowTitle")}
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {t("dashboard.cashflowSubtitle")}
                </p>
              </div>
              {hasCashflowData ? (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data?.monthly_cashflow ?? []}
                      margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#6b7280" }} />
                      <YAxis
                        tickFormatter={formatCompactXaf}
                        tick={{ fontSize: 12, fill: "#6b7280" }}
                      />
                      <Tooltip
                        formatter={(value) => formatXaf(Number(value ?? 0), locale)}
                        contentStyle={{
                          borderRadius: "12px",
                          border: "1px solid #e5e7eb",
                          fontSize: "12px",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                      <Bar
                        dataKey="income_xaf"
                        name={t("dashboard.income")}
                        fill="#007a33"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="expense_xaf"
                        name={t("dashboard.expense")}
                        fill="#f04438"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-gray-200 text-sm text-gray-400 dark:border-gray-700">
                  {t("dashboard.noCashflow")}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
              <h2 className="mb-4 text-sm font-semibold text-gray-900 dark:text-white">
                {t("dashboard.categoriesTitle")}
              </h2>
              {pieData.length > 0 ? (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={84}
                        paddingAngle={3}
                      >
                        {pieData.map((_, idx) => (
                          <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value) => formatXaf(Number(value ?? 0), locale)}
                        contentStyle={{
                          borderRadius: "12px",
                          border: "1px solid #e5e7eb",
                          fontSize: "12px",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-gray-200 text-sm text-gray-400 dark:border-gray-700">
                  {t("dashboard.noCashflow")}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Accounts & Expiring Contracts */}
        <div className="grid gap-6 lg:grid-cols-2">
          {scope?.finance && (
            <div className="rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                  {t("dashboard.accountsTitle")}
                </h2>
                <Link
                  href={`/${locale}/treasury`}
                  className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400"
                >
                  {t("treasury.title")} →
                </Link>
              </div>
              <div className="space-y-2.5">
                {(data?.accounts_summary ?? []).map((acc) => {
                  const Icon =
                    acc.type === "bank"
                      ? Landmark
                      : acc.type === "mobile_money"
                        ? Smartphone
                        : Wallet;
                  return (
                    <div
                      key={acc.id}
                      className="flex items-center justify-between rounded-xl border border-gray-100 px-3.5 py-2.5 dark:border-gray-800"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                          <Icon className="h-4 w-4" />
                        </div>
                        <span className="truncate text-sm font-medium text-gray-800 dark:text-gray-100">
                          {acc.name}
                        </span>
                      </div>
                      <span className="shrink-0 text-sm font-semibold text-gray-900 dark:text-white">
                        {formatXaf(acc.balance_xaf, locale)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {scope?.contracts && (
            <div
              className={`rounded-2xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900 ${
                scope.finance ? "" : "lg:col-span-2"
              }`}
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-warning-500" />
                  <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                    {t("dashboard.expiringTitle")}
                  </h2>
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge variant="error">30j: {data?.expiring_counts.d30 ?? 0}</Badge>
                  <Badge variant="warning">60j: {data?.expiring_counts.d60 ?? 0}</Badge>
                  <Badge variant="neutral">90j: {data?.expiring_counts.d90 ?? 0}</Badge>
                </div>
              </div>
              {(data?.expiring_contracts.length ?? 0) === 0 ? (
                <p className="rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center text-sm text-gray-400 dark:border-gray-700">
                  {t("dashboard.noExpiring")}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {data?.expiring_contracts.map((c) => (
                    <Link
                      key={c.id}
                      href={`/${locale}/contracts/${c.id}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 px-3.5 py-2.5 transition-colors hover:border-brand-200 dark:border-gray-800 dark:hover:border-brand-500/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-gray-900 dark:text-white">
                          {c.title}
                        </p>
                        <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                          {c.reference}
                          {c.client_name ? ` • ${c.client_name}` : ""}
                          {c.property_name ? ` • ${c.property_name}` : ""}
                        </p>
                      </div>
                      <Badge variant="warning">{c.end_date ?? "—"}</Badge>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Quick Access */}
        {quickLinks.length > 0 && (
          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
              {t("dashboard.quickAccess")}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {quickLinks.map(({ href, label, desc, icon: Icon, tone }) => (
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
