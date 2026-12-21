import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  ArrowRight,
  Building2,
  FileText,
  FolderKanban,
  LayoutDashboard,
  ShieldCheck,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ApiStatusBadge } from "@/components/api-status-badge";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Badge } from "@/components/ui/badge";
import { formatXaf } from "@/lib/utils";

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const safeLocale = locale === "en" ? "en" : "fr";

  const modules = [
    { icon: LayoutDashboard, label: t("nav.dashboard"), phase: "P1" },
    { icon: Building2, label: t("nav.properties"), phase: "P1" },
    { icon: Users, label: t("nav.clients"), phase: "P1" },
    { icon: FolderKanban, label: t("nav.projects"), phase: "P1" },
    { icon: FileText, label: t("nav.contracts"), phase: "P1" },
    { icon: Wallet, label: t("nav.finance"), phase: "P1" },
    { icon: Wrench, label: t("nav.maintenance"), phase: "P3" },
    { icon: ShieldCheck, label: t("nav.admin"), phase: "P1" },
  ];

  const highlights = [
    {
      icon: Building2,
      title: t("home.cards.propertiesTitle"),
      desc: t("home.cards.propertiesDesc"),
      tone: "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300",
    },
    {
      icon: Wallet,
      title: t("home.cards.financeTitle"),
      desc: t("home.cards.financeDesc"),
      tone: "bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-warning-500",
    },
    {
      icon: FileText,
      title: t("home.cards.contractsTitle"),
      desc: t("home.cards.contractsDesc"),
      tone: "bg-error-50 text-error-600 dark:bg-error-500/15 dark:text-error-500",
    },
    {
      icon: FolderKanban,
      title: t("home.cards.projectsTitle"),
      desc: t("home.cards.projectsDesc"),
      tone: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200",
    },
  ];

  return (
    <div className="min-h-screen bg-gray-100 dark:bg-gray-950">
      <header className="sticky top-0 z-20 border-b border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:h-[70px]">
          <BrandLogo href={`/${safeLocale}`} />

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden sm:block">
              <ApiStatusBadge />
            </div>
            <LocaleSwitcher />
            <Link
              href={`/${safeLocale}/login`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-600"
            >
              <span>{t("common.signIn")}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <section className="rounded-2xl border border-gray-100 bg-white p-6 sm:p-8 dark:border-gray-800 dark:bg-gray-900">
          <Badge variant="brand">{t("common.phase0Badge")}</Badge>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-gray-900 sm:text-3xl dark:text-white">
            {t("home.welcome")}
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-gray-500 sm:text-base dark:text-gray-400">
            {t("home.description")}
          </p>

          <div className="mt-6 flex flex-wrap gap-2.5 text-xs font-medium text-gray-600 dark:text-gray-300">
            <span className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 dark:border-gray-700 dark:bg-gray-800">
              {t("common.currency")} — ex. {formatXaf(500000, safeLocale)}
            </span>
            <span className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 dark:border-gray-700 dark:bg-gray-800">
              {t("common.timezone")}
            </span>
            <span className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 dark:border-gray-700 dark:bg-gray-800">
              FR / EN
            </span>
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {highlights.map(({ icon: Icon, title, desc, tone }) => (
            <div
              key={title}
              className="rounded-2xl border border-gray-100 bg-white p-5 transition-colors hover:border-brand-200 dark:border-gray-800 dark:bg-gray-900"
            >
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-lg ${tone}`}
              >
                <Icon className="h-5 w-5" aria-hidden />
              </div>
              <h2 className="mt-4 text-sm font-semibold text-gray-900 dark:text-white">
                {title}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
                {desc}
              </p>
            </div>
          ))}
        </section>

        <section className="rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
            {t("common.comingSoon")}
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {modules.map(({ icon: Icon, label, phase }) => (
              <div
                key={label}
                className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 px-4 py-3 text-sm dark:border-gray-800 dark:bg-gray-800/50"
              >
                <span className="flex items-center gap-2.5 font-medium text-gray-700 dark:text-gray-200">
                  <Icon className="h-4 w-4 text-brand-500" aria-hidden />
                  {label}
                </span>
                <Badge variant="neutral">{phase}</Badge>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
