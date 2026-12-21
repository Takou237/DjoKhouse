"use client";

import { useState, useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  FileClock,
  LayoutDashboard,
  LogOut,
  Menu,
  Shield,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { cn } from "@/lib/utils";

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const t = useTranslations();
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    isLoading,
    twoFactorSetupRequired,
    twoFactorRequired,
    hasPermission,
    logout,
  } = useAuth();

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
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-djk-gray">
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
      href: `/${locale}/admin/users`,
      label: t("nav.users"),
      icon: Users,
      show: hasPermission("users.view"),
    },
    {
      href: `/${locale}/admin/roles`,
      label: t("nav.roles"),
      icon: Shield,
      show: hasPermission("roles.view"),
    },
    {
      href: `/${locale}/admin/audit-logs`,
      label: t("nav.auditLogs"),
      icon: FileClock,
      show: hasPermission("audit.view"),
    },
  ].filter((item) => item.show);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-djk-black text-white">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <Link href={`/${locale}/dashboard`} className="text-lg font-extrabold">
          Djo<span className="text-djk-green">K</span>
          <span className="text-djk-red">hou</span>se
        </Link>
        <button
          type="button"
          className="lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 p-3">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition",
                active
                  ? "bg-djk-green text-white"
                  : "text-slate-300 hover:bg-white/10 hover:text-white",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4 text-xs">
        <p className="truncate font-semibold text-white">{user.name}</p>
        <p className="truncate text-slate-400">{user.email}</p>
        <button
          type="button"
          onClick={logout}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/20 px-3 py-2 font-medium text-slate-200 transition hover:bg-white/10"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden />
          {t("nav.logout")}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64">{sidebarContent}</div>
          <button
            type="button"
            className="flex-1 bg-black/50"
            onClick={() => setMobileOpen(false)}
            aria-label="Close overlay"
          />
        </div>
      )}

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-1 w-full">
          <div className="w-1/3 bg-djk-green" />
          <div className="w-1/3 bg-djk-red" />
          <div className="w-1/3 bg-djk-gold" />
        </div>
        <header className="flex h-16 items-center justify-between border-b border-djk-border bg-white px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg border border-djk-border p-2 text-djk-black lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="hidden text-xs font-medium text-djk-gray sm:block">
            {t("common.currency")} • {t("common.timezone")}
          </div>
          <div className="flex items-center gap-3">
            <LocaleSwitcher />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
