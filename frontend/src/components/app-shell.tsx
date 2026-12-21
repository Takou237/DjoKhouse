"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  Bell,
  Building2,
  CalendarRange,
  ChevronDown,
  Clock,
  FileBarChart2,
  FileClock,
  FileSignature,
  FolderKanban,
  Landmark,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Moon,
  ReceiptText,
  Settings,
  Sun,
  Target,
  UserRound,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { useTheme } from "@/components/theme-provider";
import { BrandLogo } from "@/components/ui/brand-logo";
import { UserMenu } from "@/components/user-menu";
import { cn } from "@/lib/utils";

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const quickRef = useRef<HTMLDivElement>(null);
  const t = useTranslations();
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const {
    user,
    isLoading,
    twoFactorSetupRequired,
    twoFactorRequired,
    hasPermission,
    logout,
  } = useAuth();

  useEffect(() => {
    if (!quickOpen) return;
    function handleOutside(e: MouseEvent) {
      if (quickRef.current && !quickRef.current.contains(e.target as Node)) {
        setQuickOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setQuickOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [quickOpen]);

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace(`/${locale}/login`);
    } else if (twoFactorSetupRequired) {
      router.replace(`/${locale}/2fa/setup`);
    } else if (twoFactorRequired) {
      router.replace(`/${locale}/2fa/challenge`);
    }
  }, [
    isLoading,
    locale,
    router,
    twoFactorRequired,
    twoFactorSetupRequired,
    user,
  ]);

  if (isLoading || !user || twoFactorSetupRequired || twoFactorRequired) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-100 text-sm text-gray-500 dark:bg-gray-950 dark:text-gray-400">
        {t("common.loading")}
      </div>
    );
  }

  const navItems = [
    {
      href: `/${locale}/dashboard`,
      label: t("nav.dashboard"),
      icon: LayoutDashboard,
      show: true,
    },
    {
      href: `/${locale}/properties`,
      label: t("nav.properties"),
      icon: Building2,
      show: hasPermission("properties.view") || hasPermission("properties.view_assigned"),
    },
    {
      href: `/${locale}/clients`,
      label: t("nav.clients"),
      icon: UserRound,
      show: hasPermission("clients.view") || hasPermission("clients.view_assigned"),
    },
    {
      href: `/${locale}/prospects`,
      label: t("nav.prospects"),
      icon: Target,
      show:
        hasPermission("clients.view") ||
        hasPermission("clients.view_assigned") ||
        hasPermission("clients.create"),
    },
    {
      href: `/${locale}/projects`,
      label: t("nav.projects"),
      icon: FolderKanban,
      show: hasPermission("projects.view") || hasPermission("projects.view_assigned"),
    },
    {
      href: `/${locale}/contracts`,
      label: t("nav.contracts"),
      icon: FileSignature,
      show: hasPermission("contracts.view") || hasPermission("contracts.view_assigned"),
    },
    {
      href: `/${locale}/billing`,
      label: t("nav.billing"),
      icon: ReceiptText,
      show:
        hasPermission("documents.view") ||
        hasPermission("documents.view_assigned") ||
        hasPermission("transactions.view") ||
        hasPermission("contracts.view"),
    },
    {
      href: `/${locale}/events`,
      label: t("nav.events"),
      icon: CalendarRange,
      show: true,
    },
    {
      href: `/${locale}/map`,
      label: t("nav.map"),
      icon: MapPin,
      show: true,
    },
    {
      href: `/${locale}/reports`,
      label: t("nav.reports"),
      icon: FileBarChart2,
      show: true,
    },
    {
      href: `/${locale}/attendance`,
      label: t("nav.attendance"),
      icon: Clock,
      show: true,
    },
    {
      href: `/${locale}/land-registry`,
      label: t("nav.landRegistry"),
      icon: Landmark,
      show:
        hasPermission("land_registry.view") ||
        hasPermission("properties.view") ||
        hasPermission("properties.view_assigned"),
    },
    {
      href: `/${locale}/treasury`,
      label: locale === "fr" ? "Trésorerie" : "Treasury",
      icon: Wallet,
      show:
        hasPermission("transactions.view") ||
        hasPermission("accounts.view") ||
        hasPermission("transactions.request_expense"),
    },
    {
      href: `/${locale}/admin/audit-logs`,
      label: t("nav.auditLogs"),
      icon: FileClock,
      show: hasPermission("audit.view"),
    },
    {
      href: `/${locale}/admin/settings`,
      label: t("nav.settings"),
      icon: Settings,
      show:
        hasPermission("settings.view") ||
        hasPermission("settings.manage") ||
        hasPermission("users.view") ||
        hasPermission("roles.view"),
    },
  ].filter((item) => item.show);

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-gray-100 bg-white px-4 py-6 dark:border-gray-800 dark:bg-gray-900">
      <div className="mb-8 flex items-center justify-between px-2">
        <BrandLogo href={`/${locale}/dashboard`} />
        <button
          type="button"
          className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 lg:hidden dark:hover:bg-gray-800"
          onClick={() => setMobileOpen(false)}
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
        Menu
      </p>

      <nav className="flex flex-1 flex-col gap-1">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                active
                  ? "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                  : "text-gray-600 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800",
              )}
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-gray-100 pt-4 dark:border-gray-800">
        <button
          type="button"
          onClick={() => void logout()}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 hover:text-error-600 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          <LogOut className="h-5 w-5 shrink-0" aria-hidden />
          <span>{t("nav.logout")}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-gray-100 dark:bg-gray-950">
      {/* Barre latérale desktop (fixe sticky façon PEKEGNO) */}
      <aside className="hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen lg:overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Tiroir mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 shadow-xl">{sidebarContent}</div>
          <button
            type="button"
            className="flex-1 bg-gray-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-label="Close overlay"
          />
        </div>
      )}

      {/* Contenu principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 shrink-0 border-b border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
          <div className="flex h-16 items-center gap-2 px-3 sm:px-6 lg:h-[70px]">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="-ml-1 shrink-0 rounded-lg p-2 text-gray-500 hover:bg-gray-100 lg:hidden dark:text-gray-400 dark:hover:bg-gray-800"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="lg:hidden">
              <BrandLogo size="sm" href={`/${locale}/dashboard`} />
            </div>

            <div className="relative" ref={quickRef}>
              <button
                type="button"
                onClick={() => setQuickOpen((v) => !v)}
                className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:border-brand-500/40 dark:hover:bg-brand-500/15 dark:hover:text-brand-300"
                aria-expanded={quickOpen}
                aria-haspopup="menu"
              >
                <Zap className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
                <span>{t("dashboard.quickAccess")}</span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 text-gray-400 transition-transform",
                    quickOpen && "rotate-180",
                  )}
                />
              </button>

              {quickOpen && (
                <div
                  role="menu"
                  className="absolute left-0 mt-2 w-64 rounded-xl border border-gray-100 bg-white p-1.5 shadow-lg dark:border-gray-800 dark:bg-gray-900"
                >
                  {navItems
                    .filter((item) => item.href !== `/${locale}/dashboard`)
                    .map(({ href, label, icon: Icon }) => (
                      <Link
                        key={href}
                        href={href}
                        role="menuitem"
                        onClick={() => setQuickOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-gray-700 transition-colors hover:bg-brand-50 hover:text-brand-700 dark:text-gray-200 dark:hover:bg-brand-500/15 dark:hover:text-brand-300"
                      >
                        <Icon className="h-4 w-4 shrink-0 text-gray-400" />
                        <span className="truncate">{label}</span>
                      </Link>
                    ))}
                </div>
              )}
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-200"
                aria-label={theme === "dark" ? "Mode clair" : "Mode sombre"}
              >
                {theme === "dark" ? (
                  <Sun className="h-4.5 w-4.5" />
                ) : (
                  <Moon className="h-4.5 w-4.5" />
                )}
              </button>

              <button
                type="button"
                className="relative rounded-lg p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-200"
                aria-label="Notifications"
              >
                <Bell className="h-4.5 w-4.5" />
              </button>

              <span className="mx-1 hidden h-6 w-px bg-gray-200 sm:block dark:bg-gray-700" />

              <UserMenu />
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
